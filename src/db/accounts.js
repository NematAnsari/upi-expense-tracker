// Bank accounts, identified only by bank name and the last 4 digits shown in
// bank messages, or added by hand with just a name. Full account numbers are
// never stored.

import { MAX_ACCOUNT_NAME_LENGTH } from '../domain/validation.js';
import { cleanName, firstLetters } from '../utils/text.js';
import { withWriteTransaction } from './writeTransaction.js';

/** The nickname tidied (see cleanName) and cut to the limit. Throws when it is empty. */
function cleanNickname(rawNickname) {
  const nickname = firstLetters(cleanName(rawNickname), MAX_ACCOUNT_NAME_LENGTH).trim();
  if (nickname === '') {
    throw new Error('Enter a name for this account.');
  }
  return nickname;
}

/** True when another account (not exceptId) already has this name, ignoring case. */
async function isNameTaken(db, nickname, exceptId = null) {
  const taken = await db.getFirstAsync('SELECT id FROM accounts WHERE lower(nickname) = lower(?) AND id IS NOT ?', [
    nickname,
    exceptId,
  ]);
  return Boolean(taken);
}

export async function listAccounts(db) {
  return db.getAllAsync(
    'SELECT id, bank_name AS bankName, last4, nickname FROM accounts ORDER BY nickname COLLATE NOCASE',
  );
}

/**
 * The accounts for More > Bank accounts, A to Z, with what uses each one:
 * entries (all kinds) and payments waiting on Review.
 */
export async function listAccountsToManage(db) {
  return db.getAllAsync(
    `SELECT a.id, a.bank_name AS bankName, a.last4, a.nickname,
       (SELECT COUNT(*) FROM transactions t WHERE t.account_id = a.id) AS entries,
       (SELECT COUNT(*) FROM detected_payments d WHERE d.account_id = a.id AND d.status = 'pending') AS waiting
     FROM accounts a
     ORDER BY a.nickname COLLATE NOCASE`,
  );
}

/**
 * Returns the account's id, creating it with a default nickname like "Kotak ••1234",
 * or "Kotak ••1234 (2)" when that name is already used (an account added by hand).
 */
export async function findOrCreateAccount(db, { bankName, bankShort, last4 }) {
  if (!last4) {
    return null;
  }
  // Digits of an account you merged go to the account it joined; of one you deleted, to none.
  const alias = await db.getFirstAsync(
    'SELECT account_id AS accountId FROM account_aliases WHERE bank_name IS ? AND last4 = ?',
    [bankName ?? null, last4],
  );
  if (alias) {
    return alias.accountId;
  }
  // "IS" (not "=") so a missing bank name matches another missing bank name.
  const existing = await db.getFirstAsync('SELECT id FROM accounts WHERE bank_name IS ? AND last4 = ?', [
    bankName ?? null,
    last4,
  ]);
  if (existing) {
    return existing.id;
  }
  const base = `${bankShort ?? 'Account'} ••${last4}`;
  let nickname = base;
  for (let copy = 2; await isNameTaken(db, nickname); copy += 1) {
    nickname = `${base} (${copy})`;
  }
  const result = await db.runAsync(
    'INSERT INTO accounts (bank_name, last4, nickname, created_at) VALUES (?, ?, ?, ?)',
    [bankName ?? null, last4, nickname, Date.now()],
  );
  return result.lastInsertRowId;
}

/**
 * Adds an account by hand (for a bank that sends no SMS, or a wallet).
 * Only a name is stored: no bank name or digits. Names must not be empty or
 * already used (ignoring case). Returns the new account.
 */
export async function createAccount(db, rawNickname) {
  const nickname = cleanNickname(rawNickname);
  if (await isNameTaken(db, nickname)) {
    throw new Error('You already have an account with this name.');
  }
  const result = await db.runAsync(
    'INSERT INTO accounts (bank_name, last4, nickname, created_at) VALUES (NULL, NULL, ?, ?)',
    [nickname, Date.now()],
  );
  return { id: result.lastInsertRowId, bankName: null, last4: null, nickname };
}

/** Gives an account a new name. Names must not be empty or another account's (ignoring case). */
export async function renameAccount(db, id, rawNickname) {
  const nickname = cleanNickname(rawNickname);
  if (await isNameTaken(db, nickname, id)) {
    throw new Error('You already have an account with this name.');
  }
  await db.runAsync('UPDATE accounts SET nickname = ? WHERE id = ?', [nickname, id]);
}

/** The accounts with these ids (those that still exist). */
async function accountsById(txn, ids) {
  return txn.getAllAsync(
    `SELECT id, bank_name AS bankName, last4, nickname FROM accounts WHERE id IN (${ids.map(() => '?').join(', ')})`,
    ids,
  );
}

/** Points everything that uses account fromId at intoId (null: no bank). */
async function moveUses(txn, fromId, intoId) {
  // repeating_entries belongs to a removed feature; old rows still point at accounts.
  for (const table of ['transactions', 'detected_payments', 'repeating_entries', 'account_aliases']) {
    await txn.runAsync(`UPDATE ${table} SET account_id = ? WHERE account_id = ?`, [intoId, fromId]);
  }
}

/**
 * Remembers where the bank name and digits of an account that goes away lead
 * now: the account it joined (intoId), or none (null) once deleted. So the next
 * bank SMS with those digits does not make it again. Accounts added by hand
 * have no digits, so nothing is remembered for them.
 */
async function rememberDigits(txn, account, intoId) {
  if (!account.last4) {
    return;
  }
  await txn.runAsync('DELETE FROM account_aliases WHERE bank_name IS ? AND last4 = ?', [
    account.bankName,
    account.last4,
  ]);
  await txn.runAsync('INSERT INTO account_aliases (bank_name, last4, account_id, created_at) VALUES (?, ?, ?, ?)', [
    account.bankName,
    account.last4,
    intoId,
    Date.now(),
  ]);
}

/**
 * Merges the accounts fromIds into intoId, all in one step: their entries and
 * bank payments (waiting or not) move to it, they are deleted, and later bank
 * SMS with their digits go to intoId too. Throws with a message to show.
 */
export async function mergeAccounts(db, fromIds, intoId) {
  const ids = [...new Set(fromIds)].filter((id) => id !== intoId);
  if (ids.length === 0) {
    throw new Error('Pick at least one other account to merge.');
  }
  await withWriteTransaction(db, async (txn) => {
    if (!(await txn.getFirstAsync('SELECT id FROM accounts WHERE id = ?', [intoId]))) {
      throw new Error('This account no longer exists.');
    }
    const accounts = await accountsById(txn, ids);
    if (accounts.length !== ids.length) {
      throw new Error('One of these accounts no longer exists.');
    }
    for (const account of accounts) {
      await moveUses(txn, account.id, intoId);
      await rememberDigits(txn, account, intoId);
      await txn.runAsync('DELETE FROM accounts WHERE id = ?', [account.id]);
    }
  });
}

/**
 * Deletes these accounts, all in one step. Their entries and bank payments stay,
 * with no bank, and later bank SMS with their digits show with no bank (the
 * owner's pick, 2026-12-29: a deleted account never comes back by itself).
 */
export async function deleteAccounts(db, ids) {
  const unique = [...new Set(ids)];
  if (unique.length === 0) {
    return;
  }
  await withWriteTransaction(db, async (txn) => {
    for (const account of await accountsById(txn, unique)) {
      await moveUses(txn, account.id, null);
      await rememberDigits(txn, account, null);
      await txn.runAsync('DELETE FROM accounts WHERE id = ?', [account.id]);
    }
  });
}
