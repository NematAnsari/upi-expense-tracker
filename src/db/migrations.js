// repairBrokenLinks is shared with restore (version 11 runs it): a change to it must
// keep doing what version 11 needs, emptying or deleting rows that point at a missing row.
import { BUSY_WAIT_MS, repairBrokenLinks } from './writeTransaction.js';

export const DATABASE_NAME = 'expenses.db';

// The steps below must do the same on every phone, whenever it upgrades, so they
// do not use app code that may change later: what they need is copied here.

// The categories version 1 creates (DEFAULT_CATEGORIES in constants/categories.js on 2026-12-29).
const V1_CATEGORIES = [
  'Food & Dining',
  'Groceries',
  'Petrol & Transport',
  'Shopping',
  'Bills & Utilities',
  'Rent',
  'Health',
  'Entertainment',
  'Travel',
  'Education',
  'Personal Care',
  'Transfers',
  'Other',
];

// The Source version 8 fills in for entries added from a bank payment, "SMS · Kotak
// Mahindra Bank" or "Google Pay" (paymentSourceText in utils/sourceApps.js on 2026-12-29).
const V8_SMS_APPS = [
  'com.google.android.apps.messaging',
  'com.android.mms',
  'com.oneplus.mms',
  'com.samsung.android.messaging',
];
const V8_UPI_APPS = {
  'com.google.android.apps.nbu.paisa.user': 'Google Pay',
  'com.phonepe.app': 'PhonePe',
  'net.one97.paytm': 'Paytm',
  'in.org.npci.upiapp': 'BHIM',
  'in.amazon.mShop.android.shopping': 'Amazon Pay',
};
function v8SourceText(packageName, bankName) {
  let app = 'Notification';
  if (packageName) {
    app = V8_SMS_APPS.includes(packageName) ? 'SMS' : (V8_UPI_APPS[packageName] ?? 'App notification');
  }
  return [app, bankName].filter(Boolean).join(' · ');
}

// Each entry upgrades the schema by one version. SQLite remembers the current
// version in `PRAGMA user_version`, so existing data is kept on upgrade.
// Never edit a migration that has already shipped. Append a new one instead.
export const MIGRATIONS = [
  // Version 1: initial schema.
  async (db) => {
    await db.execAsync(`
      CREATE TABLE categories (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL UNIQUE COLLATE NOCASE,
        is_default INTEGER NOT NULL DEFAULT 0,
        sort_order INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL
      );

      CREATE TABLE transactions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        amount_paise INTEGER NOT NULL CHECK (amount_paise > 0),
        direction TEXT NOT NULL DEFAULT 'debit' CHECK (direction IN ('debit', 'credit')),
        purpose TEXT,
        category_id INTEGER NOT NULL REFERENCES categories (id) ON DELETE RESTRICT,
        occurred_at INTEGER NOT NULL,
        payment_method TEXT NOT NULL CHECK (payment_method IN ('UPI', 'Cash', 'Card', 'Other')),
        merchant TEXT,
        reference TEXT,
        notes TEXT,
        source TEXT NOT NULL DEFAULT 'manual',
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE INDEX idx_transactions_occurred_at ON transactions (occurred_at);
      CREATE INDEX idx_transactions_category_id ON transactions (category_id);

      CREATE TABLE settings (
        key TEXT PRIMARY KEY NOT NULL,
        value TEXT
      );
    `);

    const now = Date.now();
    for (const [index, name] of V1_CATEGORIES.entries()) {
      await db.runAsync('INSERT INTO categories (name, is_default, sort_order, created_at) VALUES (?, 1, ?, ?)', [
        name,
        index,
        now,
      ]);
    }
  },

  // Version 2: reusable expense templates. Amount is optional (e.g. petrol varies).
  async (db) => {
    await db.execAsync(`
      CREATE TABLE templates (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL UNIQUE COLLATE NOCASE,
        amount_paise INTEGER CHECK (amount_paise IS NULL OR amount_paise > 0),
        category_id INTEGER NOT NULL REFERENCES categories (id) ON DELETE CASCADE,
        purpose TEXT,
        merchant TEXT,
        payment_method TEXT NOT NULL CHECK (payment_method IN ('UPI', 'Cash', 'Card', 'Other')),
        use_count INTEGER NOT NULL DEFAULT 0,
        last_used_at INTEGER,
        created_at INTEGER NOT NULL
      );

      CREATE INDEX idx_transactions_created_at ON transactions (created_at);
    `);
  },

  // Version 3: bank accounts and payments detected from notifications.
  async (db) => {
    await db.execAsync(`
      CREATE TABLE accounts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        bank_name TEXT,
        last4 TEXT,
        nickname TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        UNIQUE (bank_name, last4)
      );

      ALTER TABLE transactions ADD COLUMN account_id INTEGER REFERENCES accounts (id) ON DELETE SET NULL;
      CREATE INDEX idx_transactions_reference ON transactions (reference);

      -- One row per captured notification. The raw text stays on the phone so
      -- you can check what was read. status: pending (waiting for you), added,
      -- ignored, duplicate (same UPI reference already saved) or unrecognized.
      CREATE TABLE detected_payments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        capture_id TEXT NOT NULL UNIQUE,
        source_package TEXT,
        title TEXT,
        raw_text TEXT NOT NULL,
        posted_at INTEGER NOT NULL,
        direction TEXT CHECK (direction IS NULL OR direction IN ('debit', 'credit')),
        amount_paise INTEGER,
        account_id INTEGER REFERENCES accounts (id) ON DELETE SET NULL,
        counterparty TEXT,
        reference TEXT,
        status TEXT NOT NULL CHECK (status IN ('pending', 'added', 'ignored', 'duplicate', 'unrecognized')),
        possible_duplicate INTEGER NOT NULL DEFAULT 0,
        transaction_id INTEGER REFERENCES transactions (id) ON DELETE SET NULL,
        created_at INTEGER NOT NULL
      );

      CREATE INDEX idx_detected_status ON detected_payments (status);
      CREATE INDEX idx_detected_reference ON detected_payments (reference);
    `);

    // OR IGNORE: you may already have created a category with one of these names.
    for (const name of ['Income', 'Uncategorized']) {
      await db.runAsync(
        `INSERT OR IGNORE INTO categories (name, is_default, sort_order, created_at)
         VALUES (?, 1, (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM categories), ?)`,
        [name, Date.now()],
      );
    }
  },

  // Version 4: money lent and borrowed. A loan is not spending or income, so
  // loan rows are left out of those totals and tracked per person instead.
  async (db) => {
    await db.execAsync(`
      ALTER TABLE transactions ADD COLUMN loan_type TEXT
        CHECK (loan_type IS NULL OR loan_type IN ('lent', 'borrowed', 'lent_repaid', 'borrowed_repaid'));
      CREATE INDEX idx_transactions_loan_type ON transactions (loan_type);
    `);
    await db.runAsync(
      `INSERT OR IGNORE INTO categories (name, is_default, sort_order, created_at)
       VALUES ('Loans', 1, (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM categories), ?)`,
      [Date.now()],
    );
  },

  // Version 5: a "return by" date on money given or taken, split payments, and
  // names remembered from bank SMS.
  async (db) => {
    await db.execAsync(`
      ALTER TABLE transactions ADD COLUMN due_at INTEGER;
      -- Parts of one split payment share the id of the first part.
      ALTER TABLE transactions ADD COLUMN split_group INTEGER;
      CREATE INDEX idx_transactions_split_group ON transactions (split_group);

      -- What you saved for a name as the bank writes it ("RAHUL KUMAR S"):
      -- your spelling, the category, and whether it was money given or taken.
      CREATE TABLE name_memory (
        bank_name TEXT PRIMARY KEY NOT NULL COLLATE NOCASE,
        merchant TEXT,
        category_id INTEGER REFERENCES categories (id) ON DELETE SET NULL,
        loan_type TEXT CHECK (loan_type IS NULL OR loan_type IN ('lent', 'borrowed')),
        updated_at INTEGER NOT NULL
      );
    `);
  },

  // Version 6: shop accounts, like a diary kept with a tea shop. You take tea
  // now and pay later: each tea is spending on its day (shop_entry 'purchase'),
  // and paying the shop only lowers what is due (shop_entry 'payment', never
  // counted as spending, or it would count twice).
  async (db) => {
    await db.execAsync(`
      CREATE TABLE shop_accounts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL UNIQUE COLLATE NOCASE,
        category_id INTEGER NOT NULL REFERENCES categories (id) ON DELETE RESTRICT,
        -- The amount filled in for the next tea: the last one you added.
        usual_amount_paise INTEGER CHECK (usual_amount_paise IS NULL OR usual_amount_paise > 0),
        -- Already due when you started using the app (from your diary).
        opening_due_paise INTEGER NOT NULL DEFAULT 0 CHECK (opening_due_paise >= 0),
        created_at INTEGER NOT NULL
      );

      ALTER TABLE transactions ADD COLUMN shop_account_id INTEGER REFERENCES shop_accounts (id) ON DELETE SET NULL;
      ALTER TABLE transactions ADD COLUMN shop_entry TEXT
        CHECK (shop_entry IS NULL OR shop_entry IN ('purchase', 'payment'));
      CREATE INDEX idx_transactions_shop_account ON transactions (shop_account_id);

      -- A bank name you paid a shop account from, so the next SMS is suggested as that payment.
      ALTER TABLE name_memory ADD COLUMN shop_account_id INTEGER REFERENCES shop_accounts (id) ON DELETE SET NULL;
    `);
  },

  // Version 7: names saved with extra spaces inside ("Rahul  Kumar") become
  // single-spaced, so one person no longer shows as two. New names are
  // cleaned when saved (see validation.js); this fixes the old ones.
  // SQLite has no pattern replace, so two spaces become one a few times over.
  async (db) => {
    const collapse = (column) =>
      `trim(replace(replace(replace(replace(${column}, '  ', ' '), '  ', ' '), '  ', ' '), '  ', ' '))`;
    await db.execAsync(`
      UPDATE transactions SET merchant = ${collapse('merchant')} WHERE merchant LIKE '%  %';
      UPDATE name_memory SET merchant = ${collapse('merchant')} WHERE merchant LIKE '%  %';
    `);
  },

  // Version 8: a Source you can type on any entry. Entries already added from
  // a detected payment get theirs filled in: the app and the bank.
  async (db) => {
    await db.execAsync('ALTER TABLE transactions ADD COLUMN source_text TEXT;');
    const rows = await db.getAllAsync(
      `SELECT d.transaction_id AS id, d.source_package AS packageName, a.bank_name AS bankName
       FROM detected_payments d
       LEFT JOIN accounts a ON a.id = d.account_id
       WHERE d.status = 'added' AND d.transaction_id IS NOT NULL`,
    );
    for (const row of rows) {
      await db.runAsync('UPDATE transactions SET source_text = ? WHERE id = ?', [
        v8SourceText(row.packageName, row.bankName),
        row.id,
      ]);
    }
  },

  // Version 9: monthly budgets and repeating entries (rent, recharge, subscriptions).
  async (db) => {
    await db.execAsync(`
      -- A monthly limit per category. The row with no category is the limit for all spending.
      CREATE TABLE budgets (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        category_id INTEGER UNIQUE REFERENCES categories (id) ON DELETE CASCADE,
        limit_paise INTEGER NOT NULL CHECK (limit_paise > 0),
        updated_at INTEGER NOT NULL
      );

      -- A fixed expense that comes back every month on the same day.
      CREATE TABLE repeating_entries (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        amount_paise INTEGER NOT NULL CHECK (amount_paise > 0),
        category_id INTEGER NOT NULL REFERENCES categories (id) ON DELETE RESTRICT,
        payment_method TEXT NOT NULL CHECK (payment_method IN ('UPI', 'Cash', 'Card', 'Other')),
        account_id INTEGER REFERENCES accounts (id) ON DELETE SET NULL,
        day_of_month INTEGER NOT NULL CHECK (day_of_month BETWEEN 1 AND 31),
        created_at INTEGER NOT NULL
      );

      -- What happened to a repeating entry in one month ('YYYY-MM'): added or skipped.
      -- Deleting the added entry removes the row, so the month shows as due again.
      CREATE TABLE repeating_months (
        repeating_id INTEGER NOT NULL REFERENCES repeating_entries (id) ON DELETE CASCADE,
        month_key TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('added', 'skipped')),
        transaction_id INTEGER REFERENCES transactions (id) ON DELETE CASCADE,
        created_at INTEGER NOT NULL,
        PRIMARY KEY (repeating_id, month_key)
      );
      CREATE INDEX idx_repeating_months_transaction ON repeating_months (transaction_id);
    `);
  },

  // Version 10: categories can be hidden from the pickers (their entries keep
  // them), and a bank payment you said is "Not the same" as an entry you saved
  // stops asking.
  async (db) => {
    await db.execAsync(`
      ALTER TABLE categories ADD COLUMN is_hidden INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE detected_payments ADD COLUMN match_dismissed INTEGER NOT NULL DEFAULT 0;
    `);
  },

  // Version 11: Undo of an added bank payment also puts back the remembered
  // name it changed (memory_before), and rows older versions left pointing at
  // a deleted row are fixed (foreign keys were off in transactions).
  async (db) => {
    await db.execAsync('ALTER TABLE detected_payments ADD COLUMN memory_before TEXT;');
    await repairBrokenLinks(db);
  },

  // Version 12: the database counts every change to entries and bank payments
  // (changes, raised by triggers, whichever screen made it), so the re-check of
  // waiting payments runs only when something changed since the last one (checked).
  async (db) => {
    await db.execAsync(`
      CREATE TABLE recheck_state (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        changes INTEGER NOT NULL,
        checked INTEGER NOT NULL
      );
      INSERT INTO recheck_state (id, changes, checked) VALUES (1, 1, 0);
      CREATE TRIGGER transactions_added AFTER INSERT ON transactions
        BEGIN UPDATE recheck_state SET changes = changes + 1; END;
      CREATE TRIGGER transactions_changed AFTER UPDATE ON transactions
        BEGIN UPDATE recheck_state SET changes = changes + 1; END;
      CREATE TRIGGER transactions_removed AFTER DELETE ON transactions
        BEGIN UPDATE recheck_state SET changes = changes + 1; END;
      CREATE TRIGGER detected_payments_added AFTER INSERT ON detected_payments
        BEGIN UPDATE recheck_state SET changes = changes + 1; END;
      CREATE TRIGGER detected_payments_changed AFTER UPDATE ON detected_payments
        BEGIN UPDATE recheck_state SET changes = changes + 1; END;
      CREATE TRIGGER detected_payments_removed AFTER DELETE ON detected_payments
        BEGIN UPDATE recheck_state SET changes = changes + 1; END;
    `);
  },

  // Version 13: bank accounts can be merged and deleted. The bank name and
  // digits of one that was merged point at the account it joined (account_id),
  // or at none once deleted (NULL), so the next bank SMS with those digits does
  // not make the account again.
  async (db) => {
    await db.execAsync(`
      CREATE TABLE account_aliases (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        bank_name TEXT,
        last4 TEXT NOT NULL,
        account_id INTEGER REFERENCES accounts (id) ON DELETE SET NULL,
        created_at INTEGER NOT NULL
      );
      CREATE UNIQUE INDEX account_aliases_digits ON account_aliases (ifnull(bank_name, ''), last4);
    `);
  },
];

export const LATEST_VERSION = MIGRATIONS.length;

/**
 * The error code when the database was saved by a newer version of the app
 * (an update that was rolled back, or an older build installed over a newer
 * one). This code does not know its tables, so it does not open it.
 */
export const NEWER_DATABASE = 'DATABASE_FROM_NEWER_APP';

/** Runs once when the app opens the database (see SQLiteProvider onInit). */
export async function migrateDbIfNeeded(db) {
  // Foreign key checks are off by default in SQLite and apply per connection.
  // The busy wait too: without it, a write that meets another one fails at once.
  await db.execAsync(`PRAGMA foreign_keys = ON; PRAGMA busy_timeout = ${BUSY_WAIT_MS};`);

  const row = await db.getFirstAsync('PRAGMA user_version');
  let version = row?.user_version ?? 0;
  if (version > LATEST_VERSION) {
    const error = new Error(`The database is version ${version}; this app knows up to ${LATEST_VERSION}.`);
    error.code = NEWER_DATABASE;
    throw error;
  }

  if (version === 0) {
    // Write-ahead logging: faster writes and safer against crashes. Must run outside a transaction.
    await db.execAsync("PRAGMA journal_mode = 'wal';");
  }

  // Each step runs in a transaction: if it fails, nothing from that step is applied.
  while (version < MIGRATIONS.length) {
    const migrate = MIGRATIONS[version];
    const nextVersion = version + 1;
    await db.withExclusiveTransactionAsync(async (txn) => {
      await migrate(txn);
      await txn.execAsync(`PRAGMA user_version = ${nextVersion}`);
    });
    version = nextVersion;
  }
}
