// Bank accounts, identified only by bank name and the last 4 digits shown in
// bank messages, or added by hand with just a name. Full account numbers are
// never stored.

import { MAX_ACCOUNT_NAME_LENGTH } from '../domain/validation.js';
import { cleanName, firstLetters } from '../utils/text.js';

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
 * Returns the account's id, creating it with a default nickname like "Kotak ••1234",
 * or "Kotak ••1234 (2)" when that name is already used (an account added by hand).
 */
export async function findOrCreateAccount(db, { bankName, bankShort, last4 }) {
  if (!last4) {
    return null;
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
