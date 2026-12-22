// Spending and income totals for the Expenses and Reports tabs. Money given
// or taken and shop payments are never counted (see IS_SPENDING in sql.js).

import {
  getDayKey,
  getDayRange,
  getMonthKey,
  getMonthRange,
  getWeeksOfMonth,
  makeMonthKey,
  shiftMonth,
} from '../utils/dates.js';
import { averagePaise, percentOf } from '../utils/money.js';
import { IS_INCOME, IS_SPENDING, NEEDS_PURPOSE } from './sql.js';
import { SELECT_TRANSACTION } from './transactions.js';

const IN_RANGE = 't.occurred_at >= ? AND t.occurred_at < ?';

/** { totalPaise, count } of spending in a time range. */
export async function getSpendingTotals(db, startMs, endMs) {
  const row = await db.getFirstAsync(
    `SELECT COALESCE(SUM(t.amount_paise), 0) AS totalPaise, COUNT(*) AS count
     FROM transactions t WHERE ${IS_SPENDING} AND ${IN_RANGE}`,
    [startMs, endMs],
  );
  return { totalPaise: row?.totalPaise ?? 0, count: row?.count ?? 0 };
}

/** Paise spent at shop accounts in a time range (already part of the spending total). */
async function getShopSpendingPaise(db, startMs, endMs) {
  const row = await db.getFirstAsync(
    `SELECT COALESCE(SUM(t.amount_paise), 0) AS totalPaise
     FROM transactions t WHERE ${IS_SPENDING} AND t.shop_entry = 'purchase' AND ${IN_RANGE}`,
    [startMs, endMs],
  );
  return row?.totalPaise ?? 0;
}

/** { totalPaise, count } of income in a time range. */
async function getIncomeTotals(db, startMs, endMs) {
  const row = await db.getFirstAsync(
    `SELECT COALESCE(SUM(t.amount_paise), 0) AS totalPaise, COUNT(*) AS count
     FROM transactions t WHERE ${IS_INCOME} AND ${IN_RANGE}`,
    [startMs, endMs],
  );
  return { totalPaise: row?.totalPaise ?? 0, count: row?.count ?? 0 };
}

/** Spending per category, largest first, each with its share of the total. */
async function getCategoryTotals(db, startMs, endMs) {
  const rows = await db.getAllAsync(
    `SELECT c.id AS categoryId, c.name AS categoryName, SUM(t.amount_paise) AS totalPaise, COUNT(*) AS count
     FROM transactions t
     JOIN categories c ON c.id = t.category_id
     WHERE ${IS_SPENDING} AND ${IN_RANGE}
     GROUP BY c.id, c.name
     ORDER BY totalPaise DESC, c.name`,
    [startMs, endMs],
  );
  const overall = rows.reduce((sum, row) => sum + row.totalPaise, 0);
  return rows.map((row) => ({ ...row, percent: percentOf(row.totalPaise, overall) }));
}

async function getHighestExpense(db, startMs, endMs) {
  return db.getFirstAsync(
    `${SELECT_TRANSACTION} WHERE ${IS_SPENDING} AND ${IN_RANGE}
     ORDER BY t.amount_paise DESC, t.occurred_at DESC LIMIT 1`,
    [startMs, endMs],
  );
}

/** Spending per week of the month: [{ label, totalPaise, count }]. */
async function getWeeklyTotals(db, monthKey) {
  const { startMs, endMs } = getMonthRange(monthKey);
  const rows = await db.getAllAsync(
    `SELECT t.amount_paise AS amountPaise, t.occurred_at AS occurredAt
     FROM transactions t WHERE ${IS_SPENDING} AND ${IN_RANGE}`,
    [startMs, endMs],
  );
  return getWeeksOfMonth(monthKey).map((week) => {
    const inWeek = rows.filter((row) => row.occurredAt >= week.startMs && row.occurredAt < week.endMs);
    return {
      label: week.label,
      totalPaise: inWeek.reduce((sum, row) => sum + row.amountPaise, 0),
      count: inWeek.length,
    };
  });
}

/** Which of the four day totals an entry adds to, or null (returns, shop payments). */
function dayKindOf(row) {
  if (row.loanType === 'lent') {
    return 'given';
  }
  if (row.loanType === 'borrowed') {
    return 'taken';
  }
  if (row.loanType != null || row.shopEntry === 'payment') {
    return null;
  }
  return row.direction === 'debit' ? 'spent' : 'received';
}

const EMPTY_TOTAL = { paise: 0, count: 0 };

/**
 * Every day of a month, first to last, with what was spent, received, given
 * and taken that day: [{ dayKey, day, startMs, spent, received, given, taken }],
 * each total { paise, count }. Money received back or returned is not counted.
 */
export async function getDailyTotals(db, monthKey) {
  const { startMs, endMs } = getMonthRange(monthKey);
  const rows = await db.getAllAsync(
    `SELECT t.amount_paise AS amountPaise, t.occurred_at AS occurredAt, t.direction,
            t.loan_type AS loanType, t.shop_entry AS shopEntry
     FROM transactions t WHERE ${IN_RANGE}`,
    [startMs, endMs],
  );
  const days = [];
  const byKey = new Map();
  for (let date = new Date(startMs); date.getTime() < endMs; date.setDate(date.getDate() + 1)) {
    const day = {
      dayKey: getDayKey(date.getTime()),
      day: date.getDate(),
      startMs: date.getTime(),
      spent: EMPTY_TOTAL,
      received: EMPTY_TOTAL,
      given: EMPTY_TOTAL,
      taken: EMPTY_TOTAL,
    };
    days.push(day);
    byKey.set(day.dayKey, day);
  }
  for (const row of rows) {
    const kind = dayKindOf(row);
    const day = byKey.get(getDayKey(row.occurredAt));
    if (kind && day) {
      day[kind] = { paise: day[kind].paise + row.amountPaise, count: day[kind].count + 1 };
    }
  }
  return days;
}

async function countMissingPurpose(db, startMs, endMs) {
  const row = await db.getFirstAsync(
    `SELECT COUNT(*) AS count FROM transactions t WHERE ${NEEDS_PURPOSE} AND ${IN_RANGE}`,
    [startMs, endMs],
  );
  return row?.count ?? 0;
}

/** The Expenses tab's numbers: the month's and today's spending and income, and expenses missing a purpose. */
export async function getDashboardData(db, monthKey, now = new Date()) {
  const month = getMonthRange(monthKey);
  const today = getDayRange(now);
  const [monthTotals, todayTotals, receivedTotals, todayReceived, missingPurposeCount, shopSpentPaise] =
    await Promise.all([
      getSpendingTotals(db, month.startMs, month.endMs),
      getSpendingTotals(db, today.startMs, today.endMs),
      getIncomeTotals(db, month.startMs, month.endMs),
      getIncomeTotals(db, today.startMs, today.endMs),
      countMissingPurpose(db, month.startMs, month.endMs),
      getShopSpendingPaise(db, month.startMs, month.endMs),
    ]);
  return { monthTotals, todayTotals, receivedTotals, todayReceived, missingPurposeCount, shopSpentPaise };
}

/** Everything the Reports tab shows for one month, with last month for comparison. */
export async function getMonthlyReport(db, monthKey) {
  const month = getMonthRange(monthKey);
  const previousMonthKey = shiftMonth(monthKey, -1);
  const previous = getMonthRange(previousMonthKey);

  const [totals, previousTotals, received, categories, highest, weeks] = await Promise.all([
    getSpendingTotals(db, month.startMs, month.endMs),
    getSpendingTotals(db, previous.startMs, previous.endMs),
    getIncomeTotals(db, month.startMs, month.endMs),
    getCategoryTotals(db, month.startMs, month.endMs),
    getHighestExpense(db, month.startMs, month.endMs),
    getWeeklyTotals(db, monthKey),
  ]);
  const changePaise = totals.totalPaise - previousTotals.totalPaise;

  return {
    monthKey,
    totalPaise: totals.totalPaise,
    count: totals.count,
    receivedPaise: received.totalPaise,
    receivedCount: received.count,
    averagePaise: averagePaise(totals.totalPaise, totals.count),
    highest,
    categories,
    weeks,
    comparison: {
      previousMonthKey,
      previousTotalPaise: previousTotals.totalPaise,
      changePaise,
      // No percent when last month had no spending.
      changePercent: previousTotals.totalPaise > 0 ? percentOf(changePaise, previousTotals.totalPaise) : null,
    },
  };
}

/**
 * The 12 months of a year, January first, each with what was spent, received,
 * given and taken, and its top spending category:
 * [{ monthKey, spentPaise, receivedPaise, givenPaise, takenPaise, topCategoryName }].
 * Same rules as Day by day: returns and shop payments are not counted.
 */
export async function getYearTotals(db, year) {
  const months = [];
  for (let month = 1; month <= 12; month += 1) {
    months.push({
      monthKey: makeMonthKey(year, month),
      spentPaise: 0,
      receivedPaise: 0,
      givenPaise: 0,
      takenPaise: 0,
      topCategoryName: null,
    });
  }
  const startMs = getMonthRange(months[0].monthKey).startMs;
  const endMs = getMonthRange(months[11].monthKey).endMs;
  // One query for the whole year; months are worked out in JS so they follow
  // the phone's calendar, like getDailyTotals.
  const rows = await db.getAllAsync(
    `SELECT t.amount_paise AS amountPaise, t.occurred_at AS occurredAt, t.direction,
            t.loan_type AS loanType, t.shop_entry AS shopEntry, c.name AS categoryName
     FROM transactions t LEFT JOIN categories c ON c.id = t.category_id
     WHERE ${IN_RANGE}`,
    [startMs, endMs],
  );
  const byKey = new Map(months.map((month) => [month.monthKey, month]));
  // Spending per category for each month: monthKey -> Map(name -> paise).
  const categorySpend = new Map();
  for (const row of rows) {
    const kind = dayKindOf(row);
    const monthKey = getMonthKey(new Date(row.occurredAt));
    const month = byKey.get(monthKey);
    if (!kind || !month) {
      continue;
    }
    month[`${kind}Paise`] += row.amountPaise;
    if (kind === 'spent' && row.categoryName) {
      const spend = categorySpend.get(monthKey) ?? new Map();
      spend.set(row.categoryName, (spend.get(row.categoryName) ?? 0) + row.amountPaise);
      categorySpend.set(monthKey, spend);
    }
  }
  for (const [monthKey, spend] of categorySpend) {
    // Largest first; on a tie, the name that sorts first, like "Where it went".
    const [top] = [...spend].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    byKey.get(monthKey).topCategoryName = top[0];
  }
  return months;
}
