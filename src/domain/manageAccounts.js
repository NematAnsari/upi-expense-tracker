// Words for More > Bank accounts: what uses an account, and the questions
// asked before merging or deleting one. No words about loans: the app never
// shows loan, lend, borrow, owe or repay.

import { plural } from '../utils/text.js';

/**
 * What uses an account, in words: "6 entries", "6 entries and 1 waiting
 * payment", or '' when nothing does. uses: { entries, waiting }.
 */
export function accountUsesText({ entries = 0, waiting = 0 }) {
  const parts = [
    entries > 0 ? plural(entries, 'entry', 'entries') : null,
    waiting > 0 ? plural(waiting, 'waiting payment', 'waiting payments') : null,
  ].filter(Boolean);
  return parts.join(' and ');
}

/** The line under an account in a list: "••1234 · 6 entries", or "Added by you · Not used yet". */
export function accountDetail(account) {
  const where = account.last4 ? `••${account.last4}` : 'Added by you';
  const used = account.entries > 0 ? plural(account.entries, 'entry', 'entries') : 'Not used yet';
  return `${where} · ${used}`;
}

/**
 * The message before merging one account into another:
 * "HDFC ••5678 moves to HDFC ••1234 with its 6 entries. New SMS for ••5678 will go there too."
 */
export function mergeQuestion(from, into) {
  const uses = accountUsesText(from);
  const moves = `${from.nickname} moves to ${into.nickname}${uses ? ` with its ${uses}` : ''}.`;
  return from.last4 ? `${moves} New SMS for ••${from.last4} will go there too.` : moves;
}

/**
 * The message before deleting an account:
 * "Its 6 entries stay, with no bank. New SMS for ••5678 will show with no bank."
 */
export function deleteQuestion(account) {
  const uses = accountUsesText(account);
  const count = (account.entries ?? 0) + (account.waiting ?? 0);
  const stays = uses ? `Its ${uses} ${count === 1 ? 'stays' : 'stay'}, with no bank.` : 'Nothing uses it.';
  return account.last4 ? `${stays} New SMS for ••${account.last4} will show with no bank.` : stays;
}

/** What several accounts use together: { entries, waiting }. */
function totalUses(accounts) {
  return {
    entries: accounts.reduce((sum, account) => sum + (account.entries ?? 0), 0),
    waiting: accounts.reduce((sum, account) => sum + (account.waiting ?? 0), 0),
  };
}

/**
 * The message before merging the selected accounts into the one kept: one
 * account as mergeQuestion; several: "HDFC ••5678, SBI ••9999 move to HDFC ••1234,
 * with 9 entries. New SMS for them will go there too."
 */
export function mergeAllQuestion(froms, into) {
  if (froms.length === 1) {
    return mergeQuestion(froms[0], into);
  }
  const uses = accountUsesText(totalUses(froms));
  const names = froms.map((account) => account.nickname).join(', ');
  const moves = `${names} move to ${into.nickname}${uses ? `, with ${uses}` : ''}.`;
  return froms.some((account) => account.last4) ? `${moves} New SMS for them will go there too.` : moves;
}

/** The title before deleting the selected accounts: "Delete HDFC ••5678?" or "Delete 3 accounts?". */
export function deleteTitle(accounts) {
  return accounts.length === 1 ? `Delete ${accounts[0].nickname}?` : `Delete ${accounts.length} accounts?`;
}

/**
 * The message before deleting the selected accounts: one account as
 * deleteQuestion; several: "Their 9 entries stay, with no bank. New SMS for
 * them will show with no bank."
 */
export function deleteAllQuestion(accounts) {
  if (accounts.length === 1) {
    return deleteQuestion(accounts[0]);
  }
  const uses = totalUses(accounts);
  const usesText = accountUsesText(uses);
  const stays = usesText
    ? `Their ${usesText} ${uses.entries + uses.waiting === 1 ? 'stays' : 'stay'}, with no bank.`
    : 'Nothing uses them.';
  return accounts.some((account) => account.last4) ? `${stays} New SMS for them will show with no bank.` : stays;
}
