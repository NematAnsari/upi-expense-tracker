// The Review screen's side of bank payments: listing what waits, adding,
// ignoring and undoing. Nothing is saved as an expense until you tap Add.
// How messages are read in is in detectedCapture.js.

import { INCOME, OTHER, UNCATEGORIZED } from '../constants/categories.js';
import { suggestCategoryName } from '../domain/categorize.js';
import { closestSamePayment, SAME_PAYMENT_WINDOW_MS } from '../domain/doubleEntry.js';
import { findCategory, pickableCategoryId } from '../domain/transactionForm.js';
import { findPossibleOriginal } from './detectedCapture.js';
import { listRememberedNames, rememberName, restoreRememberedName } from './nameMemory.js';
import { createTransaction } from './transactions.js';
import { withWriteTransaction } from './writeTransaction.js';

const SELECT_DETECTED = `
  SELECT
    d.id,
    d.title,
    d.raw_text AS rawText,
    d.source_package AS sourcePackage,
    d.posted_at AS postedAt,
    d.direction,
    d.amount_paise AS amountPaise,
    d.account_id AS accountId,
    a.nickname AS accountName,
    a.bank_name AS accountBank,
    d.counterparty,
    d.reference,
    d.status,
    d.possible_duplicate AS possibleDuplicate,
    d.match_dismissed AS matchDismissed,
    d.transaction_id AS transactionId
  FROM detected_payments d
  LEFT JOIN accounts a ON a.id = d.account_id
`;

export async function countPendingDetected(db) {
  const row = await db.getFirstAsync("SELECT COUNT(*) AS count FROM detected_payments WHERE status = 'pending'");
  return row?.count ?? 0;
}

/**
 * The category to suggest: the one last used for this name, else a keyword
 * match. Money given or taken is skipped: its Loans category must never be
 * suggested for an expense.
 */
async function suggestCategoryId(db, detected, categories) {
  if (detected.direction === 'debit' && detected.counterparty) {
    const previous = await db.getFirstAsync(
      `SELECT category_id AS categoryId FROM transactions
       WHERE lower(merchant) = lower(?) AND direction = 'debit' AND loan_type IS NULL
       ORDER BY created_at DESC LIMIT 1`,
      [detected.counterparty],
    );
    // A category hidden since then is not suggested; the keyword rules below decide instead.
    const pickable = previous ? pickableCategoryId(categories, previous.categoryId) : null;
    if (pickable != null) {
      return pickable;
    }
  }
  const name = suggestCategoryName(detected.counterparty, detected.direction);
  const fallback = detected.direction === 'credit' ? INCOME : UNCATEGORIZED;
  const category =
    findCategory(categories, name) ?? findCategory(categories, fallback) ?? findCategory(categories, OTHER);
  return category?.id ?? null;
}

/** A remembered type is used only when it fits: I gave is money out, I took is money in. */
function rememberedTypeFits(loanType, direction) {
  return (loanType === 'lent' && direction === 'debit') || (loanType === 'borrowed' && direction === 'credit');
}

// Money out of one of your accounts and the same amount into another of yours
// this close together is most likely a move between your own accounts.
const OWN_TRANSFER_WINDOW_MS = 30 * 60 * 1000;

/** The closest bank payment that could be the other half of a move (see findOwnTransfer), or null. */
async function closestOtherHalf(db, row) {
  return db.getFirstAsync(
    `SELECT d.id, a.nickname AS accountName, d.direction, d.amount_paise AS amountPaise,
            d.account_id AS accountId, d.posted_at AS postedAt
     FROM detected_payments d
     JOIN accounts a ON a.id = d.account_id
     WHERE d.id <> ? AND d.status IN ('pending', 'added', 'ignored')
       AND d.direction <> ? AND d.amount_paise = ? AND d.account_id <> ?
       AND abs(d.posted_at - ?) <= ?
     ORDER BY abs(d.posted_at - ?), d.id LIMIT 1`,
    [row.id, row.direction, row.amountPaise, row.accountId, row.postedAt, OWN_TRANSFER_WINDOW_MS, row.postedAt],
  );
}

/**
 * The other half of a move between your own accounts: a bank payment the other
 * way (waiting, added or ignored) of the same amount, in another of your
 * accounts, within OWN_TRANSFER_WINDOW_MS. Returns { id, accountName } or null.
 * Needs both accounts known, so a payment from an unknown account never matches.
 * Pairs are one to one: each must be the other's closest match, so three
 * payments of ₹500 do not all look like moves.
 */
async function findOwnTransfer(db, row) {
  if (row.accountId == null) {
    return null;
  }
  const other = await closestOtherHalf(db, row);
  if (!other || (await closestOtherHalf(db, other))?.id !== row.id) {
    return null;
  }
  return { id: other.id, accountName: other.accountName };
}

/**
 * A waiting payment with what its Review card needs: the suggested category,
 * the remembered name and type, for a possible duplicate the earlier payment
 * it looks like (`original`), and for a move between your own accounts the
 * other half (`ownTransfer`). `counterparty` is your spelling of the name and
 * `bankName` the bank's.
 */
async function withSuggestions(db, row, categories, remembered) {
  const memory = remembered.get(
    String(row.counterparty ?? '')
      .trim()
      .toLowerCase(),
  );
  // A remembered Loans category is not used: you cannot pick it for an expense.
  const suggestedCategoryId =
    pickableCategoryId(categories, memory?.categoryId) ?? (await suggestCategoryId(db, row, categories));
  const original = row.possibleDuplicate
    ? await findPossibleOriginal(db, row, row.accountId, row.postedAt, row.id, row.sourcePackage)
    : null;
  // One warning per card: a possible duplicate keeps its own note.
  const handMatch = row.possibleDuplicate || row.matchDismissed ? null : await findHandSavedMatch(db, row);
  const ownTransfer = row.possibleDuplicate || handMatch ? null : await findOwnTransfer(db, row);
  return {
    ...row,
    bankName: row.counterparty,
    counterparty: memory?.merchant || row.counterparty,
    rememberedLoanType: rememberedTypeFits(memory?.loanType, row.direction) ? memory.loanType : null,
    rememberedShopAccountId: row.direction === 'debit' ? (memory?.shopAccountId ?? null) : null,
    suggestedCategoryId,
    suggestedCategoryName: categories.find((category) => category.id === suggestedCategoryId)?.name ?? null,
    original,
    handMatch,
    ownTransfer,
  };
}

/** Waiting payments, newest first, ready for the Review cards (see withSuggestions). */
export async function listPendingDetected(db, categories) {
  const [rows, remembered] = await Promise.all([
    db.getAllAsync(`${SELECT_DETECTED} WHERE d.status = 'pending' ORDER BY d.posted_at DESC`),
    listRememberedNames(db),
  ]);
  const items = [];
  for (const row of rows) {
    items.push(await withSuggestions(db, row, categories, remembered));
  }
  return items;
}

/** One waiting payment, ready for its card, or null when it was already added or ignored. */
export async function getPendingDetected(db, id, categories) {
  const row = await db.getFirstAsync(`${SELECT_DETECTED} WHERE d.status = 'pending' AND d.id = ?`, [id]);
  return row ? withSuggestions(db, row, categories, await listRememberedNames(db)) : null;
}

/** Recent captures of every status, newest first (Payment detection reads the newest). */
export async function listRecentDetected(db, limit = 50) {
  return db.getAllAsync(`${SELECT_DETECTED} ORDER BY d.posted_at DESC LIMIT ?`, [limit]);
}

/** Marks a bank payment added, linked to its entry, with what Undo needs to put the remembered name back. */
async function markAdded(txn, detectedId, transactionId, memory) {
  await txn.runAsync(
    "UPDATE detected_payments SET status = 'added', transaction_id = ?, memory_before = ? WHERE id = ?",
    [transactionId, memory ? JSON.stringify(memory) : null, detectedId],
  );
}

/**
 * Back on Review after an Undo: the payment waits again, and the remembered
 * name goes back to what it was before (row: its detected_payments row).
 */
async function markPendingAgain(txn, detectedId, row) {
  await txn.runAsync(
    "UPDATE detected_payments SET status = 'pending', transaction_id = NULL, memory_before = NULL WHERE id = ?",
    [detectedId],
  );
  let memory = null;
  try {
    memory = row.memoryBefore ? JSON.parse(row.memoryBefore) : null;
  } catch {
    memory = null;
  }
  await restoreRememberedName(txn, row.counterparty, memory);
}

/**
 * Saves values as an entry linked to a waiting bank payment (inside a
 * database transaction); what you chose is remembered for the bank's name.
 * Fails if the payment was already handled, so a double tap cannot add it
 * twice. Returns the new entry's id.
 */
async function saveLinkedEntry(txn, detectedId, values) {
  const row = await txn.getFirstAsync('SELECT status, counterparty FROM detected_payments WHERE id = ?', [detectedId]);
  if (row?.status !== 'pending') {
    throw new Error('This payment was already handled.');
  }
  const transactionId = await createTransaction(txn, values);
  const memory = await rememberName(txn, row.counterparty, values);
  await markAdded(txn, detectedId, transactionId, memory);
  return transactionId;
}

/** Saves a bank payment as an entry and marks it added. */
export async function addDetectedAsTransaction(db, detectedId, values) {
  let transactionId = null;
  await withWriteTransaction(db, async (txn) => {
    transactionId = await saveLinkedEntry(txn, detectedId, { ...values, source: 'notification' });
  });
  return transactionId;
}

/**
 * The waiting bank payment an entry typed by hand may repeat, or null: same
 * amount and direction within a day, closest in time, never one you already
 * said is not the same (match_dismissed). Copies flagged as possible
 * duplicates come last, so the first copy is the one linked.
 * entry: { amountPaise, direction, occurredAt, reference }.
 * Returns { id, amountPaise, direction, counterparty, reference, at }.
 */
export async function findWaitingMatch(db, entry) {
  const rows = await db.getAllAsync(
    `SELECT id, amount_paise AS amountPaise, direction, counterparty, reference, posted_at AS at,
            possible_duplicate AS possibleDuplicate
     FROM detected_payments
     WHERE status = 'pending' AND match_dismissed = 0 AND amount_paise = ? AND direction = ?
       AND posted_at BETWEEN ? AND ?`,
    [
      entry.amountPaise,
      entry.direction ?? 'debit',
      entry.occurredAt - SAME_PAYMENT_WINDOW_MS,
      entry.occurredAt + SAME_PAYMENT_WINDOW_MS,
    ],
  );
  const target = { ...entry, at: entry.occurredAt, reference: entry.reference || null };
  const firstCopies = rows.filter((row) => !row.possibleDuplicate);
  return closestSamePayment(target, firstCopies) ?? closestSamePayment(target, rows);
}

/**
 * "Yes, same" on Save: saves the typed entry linked to the bank payment, so
 * the payment leaves Review. An empty UPI reference or bank account is filled
 * from the bank payment.
 */
export async function saveAsSamePayment(db, detectedId, values) {
  let transactionId = null;
  await withWriteTransaction(db, async (txn) => {
    const bank = await txn.getFirstAsync(
      'SELECT reference, account_id AS accountId FROM detected_payments WHERE id = ?',
      [detectedId],
    );
    const filled = {
      ...values,
      reference: values.reference || bank?.reference || null,
      accountId: values.accountId ?? bank?.accountId ?? null,
    };
    transactionId = await saveLinkedEntry(txn, detectedId, filled);
  });
  return transactionId;
}

/** "No, keep both" or "Not the same": this bank payment is never matched with a typed entry again. */
export async function dismissSamePaymentMatch(db, detectedId) {
  await db.runAsync('UPDATE detected_payments SET match_dismissed = 1 WHERE id = ?', [detectedId]);
}

/**
 * An entry you saved by hand that a waiting bank payment may repeat, or null:
 * not a split, not already linked to a bank payment, same amount and direction
 * within a day, the closest in time. Items taken at a shop are never one: they
 * are paid later, so no bank payment is made for them.
 * Returns { id, amountPaise, direction, merchant, purpose, reference, at }.
 */
export async function findHandSavedMatch(db, payment) {
  const rows = await db.getAllAsync(
    `SELECT id, amount_paise AS amountPaise, direction, merchant, purpose, reference, occurred_at AS at
     FROM transactions
     WHERE source = 'manual' AND split_group IS NULL AND amount_paise = ? AND direction = ?
       AND shop_entry IS NOT 'purchase' AND occurred_at BETWEEN ? AND ?
       AND id NOT IN (SELECT transaction_id FROM detected_payments WHERE transaction_id IS NOT NULL)`,
    [
      payment.amountPaise,
      payment.direction,
      payment.postedAt - SAME_PAYMENT_WINDOW_MS,
      payment.postedAt + SAME_PAYMENT_WINDOW_MS,
    ],
  );
  return closestSamePayment({ ...payment, at: payment.postedAt }, rows);
}

/**
 * "Same" on Review: the bank payment is marked added and linked to the entry
 * you saved by hand; no new entry is made. The entry's empty UPI reference or
 * bank account is filled from the bank payment, and the bank's name is
 * remembered with your spelling. Returns what was filled, for Undo.
 */
export async function linkDetectedToEntry(db, detectedId, transactionId) {
  const filled = { reference: null, accountId: null };
  await withWriteTransaction(db, async (txn) => {
    const bank = await txn.getFirstAsync(
      'SELECT status, counterparty, reference, account_id AS accountId FROM detected_payments WHERE id = ?',
      [detectedId],
    );
    if (bank?.status !== 'pending') {
      throw new Error('This payment was already handled.');
    }
    const entry = await txn.getFirstAsync(
      `SELECT merchant, category_id AS categoryId, loan_type AS loanType, shop_entry AS shopEntry,
              shop_account_id AS shopAccountId, reference, account_id AS accountId
       FROM transactions WHERE id = ?`,
      [transactionId],
    );
    if (!entry) {
      throw new Error('This entry was deleted.');
    }
    if (!entry.reference && bank.reference) {
      filled.reference = bank.reference;
    }
    if (entry.accountId == null && bank.accountId != null) {
      filled.accountId = bank.accountId;
    }
    await txn.runAsync('UPDATE transactions SET reference = ?, account_id = ? WHERE id = ?', [
      filled.reference ?? entry.reference,
      filled.accountId ?? entry.accountId,
      transactionId,
    ]);
    const memory = await rememberName(txn, bank.counterparty, entry);
    await markAdded(txn, detectedId, transactionId, memory);
  });
  return filled;
}

// What an Undo reads about a bank payment.
const UNDO_ROW = `SELECT status, transaction_id AS transactionId, counterparty, memory_before AS memoryBefore
  FROM detected_payments WHERE id = ?`;

/**
 * Undoes "Same" on Review: the bank payment goes back on Review and the entry
 * is kept; what the link filled in is cleared again (filled: what
 * linkDetectedToEntry returned).
 */
export async function undoLinkDetected(db, detectedId, filled) {
  await withWriteTransaction(db, async (txn) => {
    const row = await txn.getFirstAsync(UNDO_ROW, [detectedId]);
    if (row?.status !== 'added') {
      throw new Error('This payment can no longer be undone.');
    }
    if (filled.reference != null) {
      await txn.runAsync('UPDATE transactions SET reference = NULL WHERE id = ? AND reference = ?', [
        row.transactionId,
        filled.reference,
      ]);
    }
    if (filled.accountId != null) {
      await txn.runAsync('UPDATE transactions SET account_id = NULL WHERE id = ? AND account_id = ?', [
        row.transactionId,
        filled.accountId,
      ]);
    }
    await markPendingAgain(txn, detectedId, row);
  });
}

/**
 * Adds payments one by one ([{ id, values }]). Stops at the first failure and
 * returns it instead of throwing, so what was added can still be undone.
 * Returns { addedIds, error }.
 */
export async function addDetectedBatch(db, entries) {
  const addedIds = [];
  for (const { id, values } of entries) {
    try {
      await addDetectedAsTransaction(db, id, values);
      addedIds.push(id);
    } catch (error) {
      return { addedIds, error };
    }
  }
  return { addedIds, error: null };
}

/**
 * Undoes an Add: deletes the entry and puts the payment
 * back on Review. An entry you changed after adding it is kept, so Undo never
 * throws away an edit.
 */
export async function undoAddDetected(db, detectedId) {
  await withWriteTransaction(db, async (txn) => {
    const row = await txn.getFirstAsync(UNDO_ROW, [detectedId]);
    if (row?.status !== 'added') {
      throw new Error('This payment can no longer be undone.');
    }
    if (row.transactionId != null) {
      const edited = await txn.getFirstAsync(
        'SELECT id FROM transactions WHERE id = ? AND updated_at <> created_at LIMIT 1',
        [row.transactionId],
      );
      if (edited) {
        throw new Error(
          'You changed this entry after adding it, so it was kept. Delete it from the list if you no longer want it.',
        );
      }
      await txn.runAsync("DELETE FROM transactions WHERE id = ? AND source = 'notification'", [row.transactionId]);
    }
    await markPendingAgain(txn, detectedId, row);
  });
}

export async function ignoreDetected(db, detectedId) {
  await db.runAsync("UPDATE detected_payments SET status = 'ignored' WHERE id = ? AND status = 'pending'", [
    detectedId,
  ]);
}

/** Undoes an Ignore: the payment goes back on Review. */
export async function unignoreDetected(db, detectedId) {
  await db.runAsync("UPDATE detected_payments SET status = 'pending' WHERE id = ? AND status = 'ignored'", [
    detectedId,
  ]);
}
