// Repeating entries (rent, recharge, subscriptions) and what happened to each
// one per month: added (with the saved entry) or skipped.

import { insertSplitPayment } from './splitPayments.js';
import { placeholders } from './sql.js';
import { createTransaction } from './transactions.js';

const SELECT_REPEATING = `
  SELECT
    r.id,
    r.name,
    r.amount_paise AS amountPaise,
    r.category_id AS categoryId,
    c.name AS categoryName,
    r.payment_method AS paymentMethod,
    r.account_id AS accountId,
    a.nickname AS accountName,
    r.day_of_month AS dayOfMonth
  FROM repeating_entries r
  JOIN categories c ON c.id = r.category_id
  LEFT JOIN accounts a ON a.id = r.account_id
`;

/** All repeating entries, by day of the month. */
export async function listRepeatingEntries(db) {
  return db.getAllAsync(`${SELECT_REPEATING} ORDER BY r.day_of_month, r.name COLLATE NOCASE`);
}

export async function getRepeatingEntry(db, id) {
  return db.getFirstAsync(`${SELECT_REPEATING} WHERE r.id = ?`, [id]);
}

/** values: { name, amountPaise, categoryId, paymentMethod, accountId, dayOfMonth }. Returns the new id. */
export async function createRepeatingEntry(db, values) {
  const result = await db.runAsync(
    `INSERT INTO repeating_entries (name, amount_paise, category_id, payment_method, account_id, day_of_month, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      values.name,
      values.amountPaise,
      values.categoryId,
      values.paymentMethod,
      values.accountId ?? null,
      values.dayOfMonth,
      Date.now(),
    ],
  );
  return result.lastInsertRowId;
}

export async function updateRepeatingEntry(db, id, values) {
  const result = await db.runAsync(
    `UPDATE repeating_entries SET name = ?, amount_paise = ?, category_id = ?, payment_method = ?, account_id = ?,
       day_of_month = ?
     WHERE id = ?`,
    [
      values.name,
      values.amountPaise,
      values.categoryId,
      values.paymentMethod,
      values.accountId ?? null,
      values.dayOfMonth,
      id,
    ],
  );
  if (result.changes === 0) {
    throw new Error('This repeating entry no longer exists.');
  }
}

/** Removes a repeating entry and its months. Entries already saved from it are kept. */
export async function deleteRepeatingEntry(db, id) {
  await db.runAsync('DELETE FROM repeating_entries WHERE id = ?', [id]);
}

/**
 * What happened in each month: [{ repeatingId, monthKey, status, transactionId, addedAt }].
 * addedAt is the date of the saved entry. monthKeys: only these months (all when left out).
 */
export async function listRepeatingMonths(db, monthKeys = null) {
  const where = monthKeys ? `WHERE m.month_key IN (${placeholders(monthKeys.length)})` : '';
  return db.getAllAsync(
    `SELECT m.repeating_id AS repeatingId, m.month_key AS monthKey, m.status, m.transaction_id AS transactionId,
       t.occurred_at AS addedAt
     FROM repeating_months m
     LEFT JOIN transactions t ON t.id = m.transaction_id
     ${where}`,
    monthKeys ?? [],
  );
}

/**
 * Marks a month as added with the saved entry. A month already added keeps
 * its first entry, so two payments cannot both claim it.
 */
export async function markRepeatingAdded(db, repeatingId, monthKey, transactionId) {
  await db.runAsync(
    `INSERT INTO repeating_months (repeating_id, month_key, status, transaction_id, created_at)
     VALUES (?, ?, 'added', ?, ?)
     ON CONFLICT (repeating_id, month_key) DO UPDATE SET
       status = 'added', transaction_id = excluded.transaction_id, created_at = excluded.created_at
     WHERE repeating_months.status <> 'added'`,
    [repeatingId, monthKey, transactionId, Date.now()],
  );
}

/** Skips a repeating entry for one month. */
export async function markRepeatingSkipped(db, repeatingId, monthKey) {
  await db.runAsync(
    `INSERT INTO repeating_months (repeating_id, month_key, status, transaction_id, created_at)
     VALUES (?, ?, 'skipped', NULL, ?)
     ON CONFLICT (repeating_id, month_key) DO NOTHING`,
    [repeatingId, monthKey, Date.now()],
  );
}

/** Takes back a Skip, so the month shows as due again. */
export async function unskipRepeating(db, repeatingId, monthKey) {
  await db.runAsync("DELETE FROM repeating_months WHERE repeating_id = ? AND month_key = ? AND status = 'skipped'", [
    repeatingId,
    monthKey,
  ]);
}

/**
 * Saves the entry opened from a repeating entry's Add (a split too) and marks
 * that month added, all or nothing. link: { repeatingId, monthKey }. Returns the entry id.
 */
export async function saveRepeatingTransaction(db, link, values, split = null) {
  let transactionId = null;
  await db.withExclusiveTransactionAsync(async (txn) => {
    transactionId = split
      ? await insertSplitPayment(txn, values, split.parts, split.loansCategoryId)
      : await createTransaction(txn, values);
    await markRepeatingAdded(txn, link.repeatingId, link.monthKey, transactionId);
  });
  return transactionId;
}
