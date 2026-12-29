// Reading captured bank messages into the database: saving each one, deciding
// what it is (payment, duplicate, not a payment), and finding possible repeats.
// Nothing here adds an expense; that happens on Review (see detected.js).

import { isOtpMessage, parsePaymentNotification, PARSER_VERSION } from '../domain/paymentParser.js';
import { isPaymentSourceApp } from '../utils/sourceApps.js';
import { findOrCreateAccount } from './accounts.js';
import { withWriteTransaction } from './writeTransaction.js';

// The same amount, direction and account within this time may be one payment
// reported twice. It is only flagged, never merged.
const DUPLICATE_WINDOW_MS = 15 * 60 * 1000;
// A UPI app's alert and the bank's SMS for the same payment can arrive much
// further apart (the SMS is often late), so between two different apps the
// time is longer.
const OTHER_APP_DUPLICATE_WINDOW_MS = 2 * 60 * 60 * 1000;

const DAY_MS = 24 * 60 * 60 * 1000;
// Bank messages that are not payments (unreadable, ignored, duplicates) are
// deleted after this long. Payments you added stay, and so does the newest
// message (the "No SMS for N days" check reads it).
const KEEP_NOT_PAYMENTS_MS = 90 * DAY_MS;
// When the reader learns new formats, unreadable messages are read again only
// this far back, so a months-old message does not suddenly appear on Review.
const READ_AGAIN_MS = 30 * DAY_MS;

// Remembers which reader version last read the unreadable messages.
const PARSER_VERSION_KEY = 'parser_version';

// The rows being checked against: the current item (selfId, null when new)
// and the transaction already made from it are left out.
const NOT_FROM_SELF =
  'NOT IN (SELECT transaction_id FROM detected_payments WHERE id = ? AND transaction_id IS NOT NULL)';

// Entries already linked to a bank payment. A single entry typed by hand and
// not linked is left to the double entry check (findHandSavedMatch in
// detected.js), so its card asks "Same" or "Not the same" instead of
// showing a second, competing warning.
const LINKED_ENTRIES = 'SELECT transaction_id FROM detected_payments WHERE transaction_id IS NOT NULL';

/**
 * True when a payment with this UPI reference and amount is already saved or
 * waiting. Only earlier rows count, so the first of a pair stays normal.
 */
async function isReferenceAlreadySaved(db, reference, amountPaise, selfId) {
  const saved = await db.getFirstAsync(
    `SELECT t.id FROM transactions t
     WHERE t.reference = ? AND t.amount_paise = ? AND t.id ${NOT_FROM_SELF}
     LIMIT 1`,
    [reference, amountPaise, selfId ?? -1],
  );
  if (saved) {
    return true;
  }
  const detected = await db.getFirstAsync(
    `SELECT id FROM detected_payments
     WHERE reference = ? AND amount_paise = ? AND id <> ?
       AND (status = 'added' OR (status = 'pending' AND id < ?)) LIMIT 1`,
    [reference, amountPaise, selfId ?? -1, selfId ?? Number.MAX_SAFE_INTEGER],
  );
  return Boolean(detected);
}

/**
 * An earlier payment this one may repeat, or null:
 * { kind: 'detected' | 'saved', direction, amountPaise, at, accountName, sourcePackage, status }.
 * Two different UPI references are always two payments, so a match needs at
 * least one side without a reference. An unknown account on either side still
 * matches, because UPI app notifications often have none. sourcePackage: the
 * app this payment came from; one from another app (a UPI app and the bank's
 * SMS) can be up to OTHER_APP_DUPLICATE_WINDOW_MS apart.
 */
export async function findPossibleOriginal(
  db,
  { direction, amountPaise, reference },
  accountId,
  postedAt,
  selfId,
  sourcePackage = null,
) {
  const from = postedAt - DUPLICATE_WINDOW_MS;
  const to = postedAt + DUPLICATE_WINDOW_MS;
  const ref = reference ?? null;
  const app = sourcePackage ?? null;
  const detected = await db.getFirstAsync(
    `SELECT 'detected' AS kind, d.direction, d.amount_paise AS amountPaise, d.posted_at AS at,
            a.nickname AS accountName, d.source_package AS sourcePackage, d.status
     FROM detected_payments d
     LEFT JOIN accounts a ON a.id = d.account_id
     WHERE d.direction = ? AND d.amount_paise = ? AND d.posted_at BETWEEN ? AND ?
       AND (abs(d.posted_at - ?) <= ? OR (? IS NOT NULL AND d.source_package IS NOT ?))
       AND (d.account_id IS NULL OR ? IS NULL OR d.account_id = ?)
       AND (d.reference IS NULL OR ? IS NULL)
       AND d.status IN ('pending', 'added') AND d.id <> ?
       AND (d.posted_at < ? OR (d.posted_at = ? AND d.id < ?))
     ORDER BY d.posted_at
     LIMIT 1`,
    [
      direction,
      amountPaise,
      postedAt - OTHER_APP_DUPLICATE_WINDOW_MS,
      postedAt + OTHER_APP_DUPLICATE_WINDOW_MS,
      postedAt,
      DUPLICATE_WINDOW_MS,
      app,
      app,
      accountId,
      accountId,
      ref,
      selfId ?? -1,
      postedAt,
      postedAt,
      selfId ?? Number.MAX_SAFE_INTEGER,
    ],
  );
  if (detected) {
    return detected;
  }
  const saved = await db.getFirstAsync(
    `SELECT 'saved' AS kind, t.direction, t.amount_paise AS amountPaise, t.occurred_at AS at,
            a.nickname AS accountName, NULL AS sourcePackage, 'added' AS status
     FROM transactions t
     LEFT JOIN accounts a ON a.id = t.account_id
     WHERE t.direction = ? AND t.amount_paise = ? AND t.occurred_at BETWEEN ? AND ?
       AND (t.account_id IS NULL OR ? IS NULL OR t.account_id = ?)
       AND (t.reference IS NULL OR ? IS NULL) AND t.id ${NOT_FROM_SELF}
       AND NOT (t.source = 'manual' AND t.id NOT IN (${LINKED_ENTRIES}))
     LIMIT 1`,
    [direction, amountPaise, from, to, accountId, accountId, ref, selfId ?? -1],
  );
  return saved ?? null;
}

/**
 * Decides what a captured message is: a waiting payment (maybe a possible
 * duplicate), a duplicate, a copy to ignore, or not a payment.
 * Returns { status, parsed, accountId, possibleDuplicate }.
 */
async function readCapturedItem(db, item, selfId) {
  // Only SMS and UPI apps are read. The phone skips the rest, but older versions
  // kept chats and copies of bank SMS (Truecaller, which would show every payment twice).
  if (!isPaymentSourceApp(item.packageName)) {
    return { status: 'ignored', parsed: null, accountId: null, possibleDuplicate: 0 };
  }
  const parsed = parsePaymentNotification(item);
  if (!parsed) {
    return { status: 'unrecognized', parsed: null, accountId: null, possibleDuplicate: 0 };
  }
  const accountId = await findOrCreateAccount(db, {
    bankName: parsed.bankName,
    bankShort: parsed.bankShort,
    last4: parsed.accountLast4,
  });
  if (parsed.reference && (await isReferenceAlreadySaved(db, parsed.reference, parsed.amountPaise, selfId))) {
    return { status: 'duplicate', parsed, accountId, possibleDuplicate: 0 };
  }
  const original = await findPossibleOriginal(db, parsed, accountId, item.postedAt, selfId, item.packageName);
  return { status: 'pending', parsed, accountId, possibleDuplicate: original ? 1 : 0 };
}

/** The columns a reading fills, in the order both the INSERT and the UPDATE use. */
function readingValues({ status, parsed, accountId, possibleDuplicate }) {
  return [
    status,
    parsed?.direction ?? null,
    parsed?.amountPaise ?? null,
    accountId,
    parsed?.counterparty ?? null,
    parsed?.reference ?? null,
    possibleDuplicate,
  ];
}

async function saveCapturedItem(db, item) {
  // An OTP code is never kept (the phone skips them too; older app builds did not).
  if (isOtpMessage(item)) {
    return;
  }
  const exists = await db.getFirstAsync('SELECT id FROM detected_payments WHERE capture_id = ?', [item.id]);
  if (exists) {
    return;
  }
  const reading = await readCapturedItem(db, item, null);
  await db.runAsync(
    `INSERT INTO detected_payments
      (capture_id, source_package, title, raw_text, posted_at, created_at,
       status, direction, amount_paise, account_id, counterparty, reference, possible_duplicate)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      item.id,
      item.packageName ?? null,
      item.title ?? null,
      item.text ?? '',
      item.postedAt,
      Date.now(),
      ...readingValues(reading),
    ],
  );
}

/** True when the reader (PARSER_VERSION) is newer than the one that last read the messages. */
async function isReaderNew(db) {
  const stored = await db.getFirstAsync('SELECT value FROM settings WHERE key = ?', [PARSER_VERSION_KEY]);
  return Number(stored?.value) !== PARSER_VERSION;
}

/**
 * True when waiting payments need reading again: an entry or a bank payment
 * changed since the last re-check (counted by the database, version 12), or the
 * reader is new. Otherwise nothing around them changed, and the re-check (many
 * queries while the database is locked for writing) is skipped.
 */
async function isRecheckNeeded(db) {
  const state = await db.getFirstAsync('SELECT changes, checked FROM recheck_state');
  return !state || state.changes !== state.checked || (await isReaderNew(db));
}

/**
 * "Now" for keeping and reading again old messages: the newest message's time,
 * or the clock if that is earlier. A phone whose clock was wrong for a while
 * then cannot make every message look old.
 */
async function messagesNow(db) {
  const row = await db.getFirstAsync('SELECT MAX(posted_at) AS newest FROM detected_payments');
  return Math.min(Date.now(), row?.newest ?? Date.now());
}

/**
 * Messages kept by an older version that turn out to be OTP codes are
 * deleted. One already added as an entry keeps its link; only its text goes.
 */
async function forgetOtpMessages(db) {
  const rows = await db.getAllAsync('SELECT id, status, title, raw_text AS text FROM detected_payments');
  for (const row of rows.filter(isOtpMessage)) {
    if (row.status === 'added') {
      await db.runAsync("UPDATE detected_payments SET raw_text = '' WHERE id = ?", [row.id]);
    } else {
      await db.runAsync('DELETE FROM detected_payments WHERE id = ?', [row.id]);
    }
  }
}

/** Deletes bank messages that are not payments once they are older than KEEP_NOT_PAYMENTS_MS. */
async function deleteOldNotPayments(db) {
  await db.runAsync(
    `DELETE FROM detected_payments
     WHERE status IN ('unrecognized', 'ignored', 'duplicate') AND posted_at < ?
       AND id <> (SELECT id FROM detected_payments ORDER BY posted_at DESC, id DESC LIMIT 1)`,
    [(await messagesNow(db)) - KEEP_NOT_PAYMENTS_MS],
  );
}

/**
 * Reads waiting payments again, since what is around them may have changed
 * (an earlier copy added or ignored). Messages that could not be read are read
 * again only when the reader itself changed (PARSER_VERSION), because they
 * pile up and reading them all on every visit is slow, and only from the last
 * READ_AGAIN_MS. Only rows whose reading changed are written.
 * Added and ignored items are never changed.
 */
async function recheckWaitingItems(db) {
  const readerChanged = await isReaderNew(db);
  if (readerChanged) {
    await forgetOtpMessages(db);
  }
  const rows = await db.getAllAsync(
    `SELECT id, source_package AS packageName, title, raw_text AS text, posted_at AS postedAt,
            status, direction, amount_paise AS amountPaise, account_id AS accountId, counterparty,
            reference, possible_duplicate AS possibleDuplicate
     FROM detected_payments
     WHERE status = 'pending' OR (? AND status = 'unrecognized' AND posted_at >= ?)
     ORDER BY posted_at, id`,
    [readerChanged ? 1 : 0, (await messagesNow(db)) - READ_AGAIN_MS],
  );
  for (const row of rows) {
    const values = readingValues(await readCapturedItem(db, row, row.id));
    const stored = [
      row.status,
      row.direction,
      row.amountPaise,
      row.accountId,
      row.counterparty,
      row.reference,
      row.possibleDuplicate,
    ];
    if (values.every((value, index) => value === stored[index])) {
      continue;
    }
    await db.runAsync(
      `UPDATE detected_payments SET
         status = ?, direction = ?, amount_paise = ?, account_id = ?, counterparty = ?, reference = ?,
         possible_duplicate = ?
       WHERE id = ?`,
      [...values, row.id],
    );
  }
  // Everything up to here (this re-check's own writes too) has been looked at.
  await db.runAsync('UPDATE recheck_state SET checked = changes');
  if (readerChanged) {
    await db.runAsync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', [
      PARSER_VERSION_KEY,
      String(PARSER_VERSION),
    ]);
  }
}

/**
 * Moves captured messages from the native queue into the database. `source`
 * is the native module (or a stand-in in tests). An item leaves the queue
 * only once it is saved, so nothing is lost if the app closes halfway.
 * Returns how many were saved.
 */
// The sync running now, if any. Two screens can ask at the same moment (one
// opens over another, a pull to refresh); a second run would only redo the work.
let runningSync = null;

export function syncCapturedNotifications(db, source) {
  if (!runningSync) {
    runningSync = syncNow(db, source).finally(() => {
      runningSync = null;
    });
  }
  return runningSync;
}

async function syncNow(db, source) {
  const captured = await source.getCapturedNotifications();
  const saved = [];
  for (const item of captured) {
    try {
      await withWriteTransaction(db, async (txn) => {
        await saveCapturedItem(txn, item);
      });
      saved.push(item.id);
    } catch (error) {
      // Left in the queue to try again next time.
      console.error('Could not save a captured notification', error);
    }
  }
  await source.removeCapturedNotifications(saved);
  try {
    await deleteOldNotPayments(db);
  } catch (error) {
    console.error('Could not delete old bank messages', error);
  }
  try {
    if (await isRecheckNeeded(db)) {
      await withWriteTransaction(db, async (txn) => {
        await recheckWaitingItems(txn);
      });
    }
  } catch (error) {
    console.error('Could not re-check waiting payments', error);
  }
  return saved.length;
}

/** When the newest bank message was captured (ms), or null if none ever was. */
export async function getLastDetectedAt(db) {
  const row = await db.getFirstAsync('SELECT MAX(posted_at) AS lastAt FROM detected_payments');
  return row?.lastAt ?? null;
}
