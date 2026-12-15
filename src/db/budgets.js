// Monthly budgets: a limit per spending category and one for all spending
// (the row with no category). The same limits apply every month.

import { getMonthRange } from '../utils/dates.js';
import { IS_SPENDING } from './sql.js';

/** Every limit: [{ categoryId (null for all spending), limitPaise }]. */
export async function listBudgets(db) {
  return db.getAllAsync('SELECT category_id AS categoryId, limit_paise AS limitPaise FROM budgets');
}

/** Sets one limit, or clears it when limitPaise is null. categoryId null is the limit for all spending. */
export async function setBudget(db, categoryId, limitPaise) {
  await db.withExclusiveTransactionAsync(async (txn) => {
    // IS matches NULL too, so this also finds the all-spending row.
    await txn.runAsync('DELETE FROM budgets WHERE category_id IS ?', [categoryId]);
    if (limitPaise != null) {
      await txn.runAsync('INSERT INTO budgets (category_id, limit_paise, updated_at) VALUES (?, ?, ?)', [
        categoryId,
        limitPaise,
        Date.now(),
      ]);
    }
  });
}

/**
 * Each limit with what was spent in a month, counted like all spending (no
 * money given or taken, no shop payments).
 * Returns { overall: { limitPaise, spentPaise } | null, categories: [{ categoryId, name, limitPaise, spentPaise }] }.
 */
export async function getBudgetProgress(db, monthKey) {
  const { startMs, endMs } = getMonthRange(monthKey);
  const rows = await db.getAllAsync(
    `SELECT b.category_id AS categoryId, c.name, b.limit_paise AS limitPaise,
       (SELECT COALESCE(SUM(t.amount_paise), 0) FROM transactions t
        WHERE ${IS_SPENDING} AND t.occurred_at >= ? AND t.occurred_at < ?
          AND (b.category_id IS NULL OR t.category_id = b.category_id)) AS spentPaise
     FROM budgets b
     LEFT JOIN categories c ON c.id = b.category_id
     ORDER BY c.name COLLATE NOCASE`,
    [startMs, endMs],
  );
  const overall = rows.find((row) => row.categoryId == null);
  return {
    overall: overall ? { limitPaise: overall.limitPaise, spentPaise: overall.spentPaise } : null,
    categories: rows.filter((row) => row.categoryId != null),
  };
}
