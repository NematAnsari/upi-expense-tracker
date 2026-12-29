// Saves that change several rows run in one database transaction, so they
// happen completely or not at all. expo-sqlite runs such a transaction on a
// second connection to the database, and SQLite turns foreign keys (the rules
// that keep every row pointing at a row that exists) on per connection, and
// never inside a transaction. So they were off there: withWriteTransaction
// turns them on for that connection.
// Only one connection can write at a time (the open app, a second screen, the
// nightly backup). expo-sqlite sets no wait, so a save that met another one
// failed at once with "database is locked". Now it waits up to BUSY_WAIT_MS.

import { UNCATEGORIZED } from '../constants/categories.js';

/** How long a save waits for another one to finish before it gives up (ms). */
export const BUSY_WAIT_MS = 5000;

/**
 * Runs task(txn) in one transaction with foreign keys on (or off, for a
 * restore that fixes broken links itself). Returns what task returns.
 */
export async function withWriteTransaction(db, task, { foreignKeys = true } = {}) {
  let result;
  await db.withExclusiveTransactionAsync(async (txn) => {
    // The transaction has just begun and done nothing: end it, set up this connection, begin
    // again. BEGIN IMMEDIATE takes the write lock now (waiting for it if needed), so the save
    // cannot fail halfway because another one started writing first.
    // withExclusiveTransactionAsync then commits (or rolls back) the new one.
    await txn.execAsync(
      `COMMIT; PRAGMA foreign_keys = ${foreignKeys ? 'ON' : 'OFF'}; PRAGMA busy_timeout = ${BUSY_WAIT_MS}; BEGIN IMMEDIATE;`,
    );
    result = await task(txn);
  });
  return result;
}

/**
 * Fixes rows that point at a row that no longer exists, the way each link's
 * delete rule would have: SET NULL empties the link, CASCADE deletes the row,
 * and anything whose category is gone moves to Uncategorized. Older versions
 * could leave such rows (foreign keys were off in transactions), and so can an
 * old backup file. Returns how many rows it could not fix.
 */
export async function repairBrokenLinks(txn) {
  const fallback = await txn.getFirstAsync('SELECT id FROM categories WHERE name = ?', [UNCATEGORIZED]);
  const linksOf = new Map();
  // Deleting a row can break rows that point at it, so look again until nothing is left.
  for (let round = 0; round < 10; round += 1) {
    const broken = await txn.getAllAsync('PRAGMA foreign_key_check');
    if (broken.length === 0) {
      return 0;
    }
    let fixed = 0;
    for (const { table, rowid, fkid } of broken) {
      if (!linksOf.has(table)) {
        linksOf.set(table, await txn.getAllAsync(`PRAGMA foreign_key_list("${table}")`));
      }
      const link = linksOf.get(table).find((one) => one.id === fkid);
      if (link?.on_delete === 'SET NULL') {
        await txn.runAsync(`UPDATE "${table}" SET "${link.from}" = NULL WHERE rowid = ?`, [rowid]);
      } else if (link?.on_delete === 'CASCADE') {
        await txn.runAsync(`DELETE FROM "${table}" WHERE rowid = ?`, [rowid]);
      } else if (link?.table === 'categories' && fallback) {
        await txn.runAsync(`UPDATE "${table}" SET "${link.from}" = ? WHERE rowid = ?`, [fallback.id, rowid]);
      } else {
        continue;
      }
      fixed += 1;
    }
    if (fixed === 0) {
      return broken.length;
    }
  }
  return (await txn.getAllAsync('PRAGMA foreign_key_check')).length;
}
