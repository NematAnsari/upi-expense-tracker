// More payments read, and read better (2026-12-28): card spends with the shop
// and card digits, AutoPay, ATM withdrawals, IMPS names, the payment mode from
// the message, and a move between your own accounts. All sample messages are
// made up; they copy the FORMAT of common bank messages, not anyone's data.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createAccount } from '../src/db/accounts.js';
import { listCategories } from '../src/db/categories.js';
import { listPendingDetected } from '../src/db/detected.js';
import { ATM_NAME, findPaymentMethod, parsePaymentNotification } from '../src/domain/paymentParser.js';
import { canAddInBatch, detectedToTransaction, ownTransferNote } from '../src/domain/reviewChoices.js';
import { createTestDatabase } from './helpers/testDatabase.js';

const FORMATS = [
  {
    name: 'HDFC card spend "At SHOP On date"',
    title: 'VM-HDFCBK-S',
    text: 'Spent Rs.1,200.00 On HDFC Bank Card 1234 At TEST STORE On 2026-12-25:10:30:00 Bal Rs.5000 Not You? Call 18000000000',
    want: { direction: 'debit', amountPaise: 120000, accountLast4: '1234', counterparty: 'TEST STORE' },
    mode: 'Card',
  },
  {
    name: 'ICICI card spend "on date on SHOP."',
    title: 'VM-ICICIT-S',
    text: 'INR 1,200.00 spent using ICICI Bank Card XX1234 on 25-Dec-26 on TEST STORE. Avl Limit: INR 50,000.00. If not you, call 18000000000',
    want: { direction: 'debit', amountPaise: 120000, accountLast4: '1234', counterparty: 'TEST STORE' },
    mode: 'Card',
  },
  {
    name: 'Axis card spend "IST SHOP Avl Limit"',
    title: 'AX-AXISBK-S',
    text: 'Spent INR 1200 Axis Bank Card no. XX1234 25-12-26 10:30:00 IST TEST STORE Avl Limit: INR 50000 Not you? SMS BLOCK 1234 to 910000000000',
    want: { direction: 'debit', amountPaise: 120000, accountLast4: '1234', counterparty: 'TEST STORE' },
    mode: 'Card',
  },
  {
    name: 'ATM withdrawal',
    title: 'VM-TESTBK-S',
    text: 'Rs.2000.00 withdrawn at ATM TEST LOCATION from A/c XX1234 on 25-12-26. Avl Bal Rs 5000',
    want: { direction: 'debit', amountPaise: 200000, accountLast4: '1234', counterparty: ATM_NAME },
    mode: 'Cash',
  },
  {
    name: 'AutoPay that ran',
    title: 'VM-TESTBK-S',
    text: 'Your AutoPay of Rs.199.00 for TEST STREAMING has been successfully executed from A/c XX1234 on 25-12-26',
    want: { direction: 'debit', amountPaise: 19900, accountLast4: '1234', counterparty: 'TEST STREAMING' },
    mode: 'UPI',
  },
  {
    name: 'IMPS credit "linked to mobile ...-NAME"',
    title: 'VM-TESTBK-S',
    text: 'Your a/c no. XXXXXXXX1234 is credited by Rs.500.00 on 25-12-2026 by a/c linked to mobile 9XXXXXX123-TEST PERSON (IMPS Ref no 600000000301).',
    want: { direction: 'credit', amountPaise: 50000, accountLast4: '1234', counterparty: 'TEST PERSON' },
    mode: 'Other',
  },
  {
    name: 'SBI credit "by Rs500" has no name',
    title: 'VM-SBIUPI-S',
    text: 'Dear SBI UPI User, ur A/cX1234 credited by Rs500 on 25Dec26 by (Ref no 600000000302)',
    want: { direction: 'credit', amountPaise: 50000, accountLast4: '1234', counterparty: null },
    mode: 'UPI',
  },
  {
    name: 'a loan account is passed over for your own',
    title: 'VM-TESTBK-S',
    text: 'EMI of Rs.5,000 for Loan A/c XX9876 debited from A/c XX1234 on 05-12-26',
    want: { direction: 'debit', amountPaise: 500000, accountLast4: '1234', counterparty: null },
    mode: 'UPI',
  },
  {
    name: 'a time after "at" is not a shop',
    title: 'VM-TESTBK-S',
    text: 'Rs.500 debited from A/c XX1234 at 10:30 on 25-12-26',
    want: { direction: 'debit', amountPaise: 50000, accountLast4: '1234', counterparty: null },
    mode: 'UPI',
  },
  {
    name: 'NEFT salary',
    title: 'VM-TESTBK-S',
    text: 'INR 50,000.00 credited to A/c XX1234 on 25-12-26 by NEFT from TEST COMPANY PVT LTD. Avl Bal INR 60,000.00',
    want: { direction: 'credit', amountPaise: 5000000, accountLast4: '1234', counterparty: 'TEST COMPANY PVT LTD' },
    mode: 'Other',
  },
  {
    name: 'cash deposit',
    title: 'VM-TESTBK-S',
    text: 'Rs.5000 deposited in cash to A/c XX1234 on 25-12-26',
    want: { direction: 'credit', amountPaise: 500000, accountLast4: '1234', counterparty: null },
    mode: 'Cash',
  },
  {
    name: 'a UPI payment with an "ATM PIN" footer stays UPI',
    title: 'VM-TESTBK-S',
    text: 'Rs.250 debited from A/c XX1234 to TEST SHOP via UPI Ref 600000000303. Never share your ATM PIN or cash card details',
    want: { direction: 'debit', amountPaise: 25000, accountLast4: '1234', counterparty: 'TEST SHOP' },
    mode: 'UPI',
  },
];

test('card spends, AutoPay, ATM, IMPS and the right account are read', () => {
  for (const format of FORMATS) {
    const result = parsePaymentNotification(format);
    assert.ok(result, format.name);
    const picked = Object.fromEntries(Object.keys(format.want).map((key) => [key, result[key]]));
    assert.deepEqual(picked, format.want, format.name);
  }
});

test('the payment mode comes from the message: Card, Cash, Other, else UPI', () => {
  for (const format of FORMATS) {
    assert.equal(findPaymentMethod(format), format.mode, format.name);
  }
  assert.equal(findPaymentMethod({ title: 'Google Pay', text: 'You paid ₹250.00 to TEST SHOP' }), 'UPI');
});

test('a detected card spend is saved with the mode Card, not UPI', () => {
  const card = FORMATS[0];
  const values = detectedToTransaction(
    { title: card.title, rawText: card.text, amountPaise: 120000, direction: 'debit', postedAt: 1 },
    5,
  );
  assert.equal(values.paymentMethod, 'Card');
});

test("the phone keeps AutoPay, ATM and card messages (its money words match the app's)", () => {
  const kotlin = readFileSync(
    new URL(
      '../modules/upi-notification-listener/android/src/main/java/expo/modules/upinotificationlistener/PaymentNotificationListenerService.kt',
      import.meta.url,
    ),
    'utf8',
  );
  const words = kotlin.match(/PAYMENT_WORD_PATTERN = Regex\(\s*"""(.*?)"""/s)[1];
  for (const word of ['executed', 'withdrawal', 'wdl', 'charged', 'used', 'purchase']) {
    assert.ok(new RegExp(`[|(]${word}[|)]`).test(words), word);
  }
});

/** Saves a waiting bank payment in an account, `minutes` after a fixed time. */
async function waiting(db, { id, direction, accountId, minutes, amountPaise = 500000 }) {
  await db.runAsync(
    `INSERT INTO detected_payments
       (capture_id, source_package, title, raw_text, posted_at, status, direction, amount_paise, account_id, created_at)
     VALUES (?, 'com.google.android.apps.messaging', 'VM-TESTBK-S', 'test', ?, 'pending', ?, ?, ?, 0)`,
    [id, 1_000_000_000 + minutes * 60_000, direction, amountPaise, accountId],
  );
}

test('money out of one of your accounts and into another is noted as a move, not added in a batch', async () => {
  const { db } = await createTestDatabase();
  const first = await createAccount(db, 'Test Bank ••1111');
  const second = await createAccount(db, 'Other Bank ••2222');
  await waiting(db, { id: 'out', direction: 'debit', accountId: first.id, minutes: 0 });
  await waiting(db, { id: 'in', direction: 'credit', accountId: second.id, minutes: 5 });
  // Not a move: too far apart, a different amount, or the same account.
  await waiting(db, { id: 'late', direction: 'credit', accountId: second.id, minutes: 120 });
  await waiting(db, { id: 'other', direction: 'credit', accountId: second.id, minutes: 2, amountPaise: 400000 });
  await waiting(db, { id: 'same', direction: 'debit', accountId: second.id, minutes: 600 });
  await waiting(db, { id: 'same-in', direction: 'credit', accountId: second.id, minutes: 601 });

  const items = await listPendingDetected(db, await listCategories(db));
  const byCapture = async (captureId) => {
    const row = await db.getFirstAsync('SELECT id FROM detected_payments WHERE capture_id = ?', [captureId]);
    return items.find((item) => item.id === row.id);
  };
  const out = await byCapture('out');
  const into = await byCapture('in');
  assert.equal(ownTransferNote(out), 'Looks like money moved to your Other Bank ••2222. If so, tap Ignore.');
  assert.equal(ownTransferNote(into), 'Looks like money moved from your Test Bank ••1111. If so, tap Ignore.');
  for (const captureId of ['late', 'other', 'same', 'same-in']) {
    assert.equal((await byCapture(captureId)).ownTransfer, null, captureId);
  }

  const data = { categories: await listCategories(db), shopAccounts: [] };
  const noChoices = { types: {}, categories: {}, shops: {} };
  assert.equal(canAddInBatch(out, noChoices, data), false, 'Add all leaves a move out');
});
