// The Review screen's side of bank payments: listing what waits, adding,
// ignoring and undoing. Nothing is saved as an expense until you tap Add.
// How messages are read in is in detectedCapture.js.

import { INCOME, OTHER, UNCATEGORIZED } from '../constants/categories.js';
import { suggestCategoryName } from '../domain/categorize.js';
import { closestSamePayment, SAME_PAYMENT_WINDOW_MS } from '../domain/doubleEntry.js';
import { findCategory, pickableCategoryId } from '../domain/transactionForm.js';
import { findPossibleOriginal } from './detectedCapture.js';
import { listRememberedNames, rememberName } from './nameMemory.js';
import { markRepeatingAdded } from './repeating.js';
import { insertSplitPayment } from './splitPayments.js';
import { createTransaction } from './transactions.js';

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

/**
 * A waiting payment with what its Review card needs: the suggested category,
 * the remembered name and type, and for a possible duplicate the earlier
 * payment it looks like (`original`). `counterparty` is your spelling of the
 * name and `bankName` the bank's.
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
    ? await findPossibleOriginal(db, row, row.accountId, row.postedAt, row.id)
    : null;
  // One warning per card: a possible duplicate keeps its own note.
  const handMatch = row.possibleDuplicate || row.matchDismissed ? null : await findHandSavedMatch(db, row);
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

/** One captured message of any status, or null. */
export async function getDetected(db, id) {
  return db.getFirstAsync(`${SELECT_DETECTED} WHERE d.id = ?`, [id]);
}

/**
 * The saved entry a duplicate repeats: the one with the same UPI reference and
 * amount (for a split, its first part when the parts add up to the amount).
 * Returns its id, or null when there is none (the first copy may still be waiting).
 */
export async function findDuplicateEntryId(db, { reference, amountPaise }) {
  if (!reference) {
    return null;
  }
  const entry = await db.getFirstAsync(
    'SELECT id FROM transactions WHERE reference = ? AND amount_paise = ? ORDER BY occurred_at, id LIMIT 1',
    [reference, amountPaise],
  );
  if (entry) {
    return entry.id;
  }
  const split = await db.getFirstAsync(
    `SELECT MIN(id) AS id FROM transactions
     WHERE split_group IS NOT NULL AND reference = ?
     GROUP BY split_group HAVING SUM(amount_paise) = ? LIMIT 1`,
    [reference, amountPaise],
  );
  return split?.id ?? null;
}

/** Recent captures of every status, for the Payment detection screen. */
export async function listRecentDetected(db, limit = 50) {
  return db.getAllAsync(`${SELECT_DETECTED} ORDER BY d.posted_at DESC LIMIT ?`, [limit]);
}

/**
 * Saves values as an entry linked to a waiting bank payment (inside a
 * database transaction); what you chose is remembered for the bank's name.
 * Fails if the payment was already handled, so a double tap cannot add it
 * twice. Returns the new entry's id.
 */
async function saveLinkedEntry(txn, detectedId, values, split, repeating) {
  const row = await txn.getFirstAsync('SELECT status, counterparty FROM detected_payments WHERE id = ?', [detectedId]);
  if (row?.status !== 'pending') {
    throw new Error('This payment was already handled.');
  }
  const transactionId = split
    ? await insertSplitPayment(txn, values, split.parts, split.loansCategoryId)
    : await createTransaction(txn, values);
  await rememberName(txn, row.counterparty, values);
  await txn.runAsync("UPDATE detected_payments SET status = 'added', transaction_id = ? WHERE id = ?", [
    transactionId,
    detectedId,
  ]);
  if (repeating) {
    await markRepeatingAdded(txn, repeating.repeatingId, repeating.monthKey, transactionId);
  }
  return transactionId;
}

/**
 * Saves a bank payment as an entry and marks it added.
 * split: { parts, loansCategoryId } to save it as a split payment.
 * repeating: { repeatingId, monthKey } also marks that repeating entry added for the month.
 */
export async function addDetectedAsTransaction(db, detectedId, values, split = null, repeating = null) {
  let transactionId = null;
  await db.withExclusiveTransactionAsync(async (txn) => {
    transactionId = await saveLinkedEntry(txn, detectedId, { ...values, source: 'notification' }, split, repeating);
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
 * from the bank payment. split and repeating as in addDetectedAsTransaction.
 */
export async function saveAsSamePayment(db, detectedId, values, split = null, repeating = null) {
  let transactionId = null;
  await db.withExclusiveTransactionAsync(async (txn) => {
    const bank = await txn.getFirstAsync(
      'SELECT reference, account_id AS accountId FROM detected_payments WHERE id = ?',
      [detectedId],
    );
    const filled = {
      ...values,
      reference: values.reference || bank?.reference || null,
      accountId: values.accountId ?? bank?.accountId ?? null,
    };
    transactionId = await saveLinkedEntry(txn, detectedId, filled, split, repeating);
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
 * within a day, the closest in time.
 * Returns { id, amountPaise, direction, merchant, purpose, reference, at }.
 */
export async function findHandSavedMatch(db, payment) {
  const rows = await db.getAllAsync(
    `SELECT id, amount_paise AS amountPaise, direction, merchant, purpose, reference, occurred_at AS at
     FROM transactions
     WHERE source = 'manual' AND split_group IS NULL AND amount_paise = ? AND direction = ?
       AND occurred_at BETWEEN ? AND ?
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
  await db.withExclusiveTransactionAsync(async (txn) => {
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
    await rememberName(txn, bank.counterparty, entry);
    await txn.runAsync("UPDATE detected_payments SET status = 'added', transaction_id = ? WHERE id = ?", [
      transactionId,
      detectedId,
    ]);
  });
  return filled;
}

/**
 * Undoes "Same" on Review: the bank payment goes back on Review and the entry
 * is kept; what the link filled in is cleared again (filled: what
 * linkDetectedToEntry returned).
 */
export async function undoLinkDetected(db, detectedId, filled) {
  await db.withExclusiveTransactionAsync(async (txn) => {
    const row = await txn.getFirstAsync(
      'SELECT status, transaction_id AS transactionId FROM detected_payments WHERE id = ?',
      [detectedId],
    );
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
    await txn.runAsync("UPDATE detected_payments SET status = 'pending', transaction_id = NULL WHERE id = ?", [
      detectedId,
    ]);
  });
}

/**
 * Adds payments one by one ([{ id, values, repeating }]; repeating is optional, see above). Stops at the first failure and
 * returns it instead of throwing, so what was added can still be undone.
 * Returns { addedIds, error }.
 */
export async function addDetectedBatch(db, entries) {
  const addedIds = [];
  for (const { id, values, repeating = null } of entries) {
    try {
      await addDetectedAsTransaction(db, id, values, null, repeating);
      addedIds.push(id);
    } catch (error) {
      return { addedIds, error };
    }
  }
  return { addedIds, error: null };
}

/**
 * Undoes an Add: deletes the entry (all parts of a split) and puts the payment
 * back on Review. An entry you changed after adding it is kept, so Undo never
 * throws away an edit.
 */
export async function undoAddDetected(db, detectedId) {
  await db.withExclusiveTransactionAsync(async (txn) => {
    const row = await txn.getFirstAsync(
      'SELECT status, transaction_id AS transactionId FROM detected_payments WHERE id = ?',
      [detectedId],
    );
    if (row?.status !== 'added') {
      throw new Error('This payment can no longer be undone.');
    }
    if (row.transactionId != null) {
      const edited = await txn.getFirstAsync(
        'SELECT id FROM transactions WHERE (id = ? OR split_group = ?) AND updated_at <> created_at LIMIT 1',
        [row.transactionId, row.transactionId],
      );
      if (edited) {
        throw new Error(
          'You changed this entry after adding it, so it was kept. Delete it from the list if you no longer want it.',
        );
      }
      await txn.runAsync("DELETE FROM transactions WHERE (id = ? OR split_group = ?) AND source = 'notification'", [
        row.transactionId,
        row.transactionId,
      ]);
    }
    await txn.runAsync("UPDATE detected_payments SET status = 'pending', transaction_id = NULL WHERE id = ?", [
      detectedId,
    ]);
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
