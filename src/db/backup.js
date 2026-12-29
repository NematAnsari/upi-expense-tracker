// Backup and restore: all your data as one JSON object for a file.
// Captured bank messages (detected_payments) are left out: they hold raw SMS
// text, and what you added from them is already in transactions.

import { PHONE_PREFIX } from './phoneSettings.js';
import { LATEST_VERSION, MIGRATIONS } from './migrations.js';
import { INCOME, UNCATEGORIZED, LOANS_CATEGORY } from '../constants/categories.js';
import { placeholders } from './sql.js';
import { repairBrokenLinks, withWriteTransaction } from './writeTransaction.js';

const BACKUP_APP = 'upi-expense-tracker';
const BACKUP_FORMAT = 1;

// Parents before children, so foreign keys always find their row on restore.
const BACKUP_TABLES = [
  'categories',
  'accounts',
  'account_aliases',
  'shop_accounts',
  'templates',
  'transactions',
  'name_memory',
  'settings',
  'budgets',
  'repeating_entries',
  'repeating_months',
];

// Bank payments waiting on Review (with the bank message text) stay on this
// phone: only the safety copy made before a restore has them, so Undo can
// bring them back. A backup file you share never does.
const WAITING_TABLE = 'detected_payments';

const LAST_BACKUP_KEY = 'last_backup_at';

// Settings a backup leaves out and a restore leaves alone: the last backup
// time, and this phone's own settings (see phoneSettings.js).
function isPhoneOnlySetting(key) {
  return key === LAST_BACKUP_KEY || String(key ?? '').startsWith(PHONE_PREFIX);
}
// The same rule in SQL: every other setting. substr, not LIKE: in LIKE "_" stands
// for any letter and case is ignored, so "deviceX..." would be left out too.
const SHARED_SETTINGS = {
  sql: 'key <> ? AND substr(key, 1, ?) <> ?',
  params: [LAST_BACKUP_KEY, PHONE_PREFIX.length, PHONE_PREFIX],
};

/**
 * The whole database as a plain object, ready for JSON.stringify.
 * withWaiting: also the bank payments (only for the safety copy kept on the phone).
 * All tables are read in one transaction, so a save made meanwhile (an entry
 * added from Review while the nightly backup runs) is either all in the file
 * or not at all.
 */
export async function buildBackup(db, now = Date.now(), { withWaiting = false } = {}) {
  return withWriteTransaction(db, async (txn) => {
    const version = await txn.getFirstAsync('PRAGMA user_version');
    const tables = {};
    for (const table of BACKUP_TABLES) {
      tables[table] =
        table === 'settings'
          ? await txn.getAllAsync(`SELECT * FROM settings WHERE ${SHARED_SETTINGS.sql}`, SHARED_SETTINGS.params)
          : await txn.getAllAsync(`SELECT * FROM ${table}`);
    }
    if (withWaiting) {
      tables[WAITING_TABLE] = await txn.getAllAsync(`SELECT * FROM ${WAITING_TABLE}`);
    }
    return {
      app: BACKUP_APP,
      format: BACKUP_FORMAT,
      schemaVersion: version?.user_version ?? 0,
      createdAt: now,
      tables,
    };
  });
}

/** Remembers when a backup was last saved, for the Backup screen. */
export async function markBackupSaved(db, now = Date.now()) {
  await db.runAsync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', [LAST_BACKUP_KEY, String(now)]);
}

export async function getLastBackupAt(db) {
  const row = await db.getFirstAsync('SELECT value FROM settings WHERE key = ?', [LAST_BACKUP_KEY]);
  return row ? Number(row.value) : null;
}

/** How many entries are on this phone, to compare with a backup before replacing. */
export async function countTransactions(db) {
  const row = await db.getFirstAsync('SELECT COUNT(*) AS count FROM transactions');
  return row?.count ?? 0;
}

/**
 * True when every amount (columns ending in "_paise") and every time (ending
 * in "_at") is empty or a whole number, as the app always saves them. Text
 * like "abc" would otherwise be stored as it is and break totals and dates.
 */
function hasWholeNumbers(row) {
  return Object.entries(row).every(
    ([column, value]) => !/(?:_paise|_at)$/.test(column) || value == null || Number.isInteger(value),
  );
}

/**
 * Checks a parsed backup file. Returns { error } with a message to show, or
 * { summary: { entries, createdAt } } when it can be restored.
 */
export function checkBackup(backup) {
  if (!backup || backup.app !== BACKUP_APP || typeof backup.tables !== 'object' || backup.tables === null) {
    return { error: 'This file is not a backup from this app.' };
  }
  if (backup.format !== BACKUP_FORMAT) {
    return { error: 'This backup was made by a different version of the app.' };
  }
  if (!Number.isInteger(backup.schemaVersion) || backup.schemaVersion > LATEST_VERSION) {
    return { error: 'This backup is from a newer version of the app. Update the app first, then restore.' };
  }
  for (const table of [...BACKUP_TABLES, WAITING_TABLE]) {
    const rows = backup.tables[table] ?? [];
    if (!Array.isArray(rows) || rows.some((row) => typeof row !== 'object' || row === null || !hasWholeNumbers(row))) {
      return { error: 'This backup file is damaged.' };
    }
  }
  // Every real backup has categories. Without them nothing could be saved after restoring.
  if ((backup.tables.categories ?? []).length === 0) {
    return { error: 'This backup file is damaged.' };
  }
  return { summary: { entries: (backup.tables.transactions ?? []).length, createdAt: backup.createdAt ?? null } };
}

/** Inserts a table's rows from a backup. Only columns this app version knows: names come from the database, never the file. */
async function insertRows(txn, table, rows) {
  const known = (await txn.getAllAsync(`PRAGMA table_info(${table})`)).map((column) => column.name);
  for (const row of rows) {
    if (table === 'settings' && isPhoneOnlySetting(row.key)) {
      continue;
    }
    const columns = known.filter((name) => name in row);
    if (columns.length === 0) {
      continue;
    }
    await txn.runAsync(
      `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${placeholders(columns.length)})`,
      columns.map((name) => row[name]),
    );
  }
}

/**
 * Replaces everything on this phone with the backup. All or nothing: if any
 * row fails, nothing changes. A backup from an older version still works:
 * columns it does not have get their defaults, and the built-in categories
 * it lacks (Income, Uncategorized, Loans) are added. Waiting bank payments
 * are cleared, unless the backup is the safety copy that has them.
 * Rows pointing at a row the file does not have are fixed the way the app
 * would have (see repairBrokenLinks).
 */
export async function restoreBackup(db, backup) {
  const checked = checkBackup(backup);
  if (checked.error) {
    throw new Error(checked.error);
  }
  // Foreign keys stay off here, so a row pointing at a missing row does not
  // stop the restore. repairBrokenLinks fixes it at the end.
  await withWriteTransaction(
    db,
    async (txn) => {
      // Children before parents, so nothing is left pointing at a deleted row.
      await txn.runAsync(`DELETE FROM ${WAITING_TABLE}`);
      for (const table of [...BACKUP_TABLES].reverse()) {
        await txn.runAsync(
          table === 'settings' ? `DELETE FROM settings WHERE ${SHARED_SETTINGS.sql}` : `DELETE FROM ${table}`,
          table === 'settings' ? SHARED_SETTINGS.params : [],
        );
      }
      for (const table of BACKUP_TABLES) {
        await insertRows(txn, table, backup.tables[table] ?? []);
      }
      // Only the safety copy has these (after the entries they point at).
      await insertRows(txn, WAITING_TABLE, backup.tables[WAITING_TABLE] ?? []);
      // A backup from before version 7 may have names with two spaces inside ("Rahul  Kumar"):
      // the version 7 step (only updates) tidies them, so one person does not show as two.
      if (backup.schemaVersion < 7) {
        await MIGRATIONS[7 - 1](txn);
      }
      // Built-in categories added in versions 3 and 4 may be missing from an older backup.
      for (const name of [INCOME, UNCATEGORIZED, LOANS_CATEGORY]) {
        await txn.runAsync(
          `INSERT OR IGNORE INTO categories (name, is_default, sort_order, created_at)
         VALUES (?, 1, (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM categories), ?)`,
          [name, Date.now()],
        );
      }
      if ((await repairBrokenLinks(txn)) > 0) {
        throw new Error('This backup file is damaged.');
      }
      // A shop entry whose shop is missing from the file (its link was just emptied)
      // would be hidden everywhere, since shop entries show only on their shop's
      // page: it becomes a normal entry instead.
      await txn.runAsync(
        'UPDATE transactions SET shop_entry = NULL WHERE shop_entry IS NOT NULL AND shop_account_id IS NULL',
      );
    },
    { foreignKeys: false },
  );
  return checked.summary;
}
