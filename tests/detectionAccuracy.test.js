// Detection accuracy round: refunds, balances, card bills, money not moved yet,
// requests, OTP wordings, extra lines under a payment, account and name
// formats, personal SMS, and how saved messages are checked and kept. All
// sample messages are made up; real ones only lent their FORMAT.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createAccount, listAccounts } from '../src/db/accounts.js';
import { listCategories } from '../src/db/categories.js';
import { listPendingDetected } from '../src/db/detected.js';
import { syncCapturedNotifications } from '../src/db/detectedCapture.js';
import {
  PARSER_VERSION,
  findPaymentMethod,
  isOtpMessage,
  parsePaymentNotification,
} from '../src/domain/paymentParser.js';
import { createTestDatabase } from './helpers/testDatabase.js';

const SMS_APP = 'com.google.android.apps.messaging';
const GPAY = 'com.google.android.apps.nbu.paisa.user';
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

const READ = [
  // Refunds and reversals are money back, whatever other words say.
  {
    name: 'a card refund',
    text: 'Purchase of Rs 1500 at TEST STORE on card XX1234 refunded',
    want: { direction: 'credit', amountPaise: 150000, accountLast4: '1234' },
  },
  {
    name: 'a reversed debit',
    text: 'Rs.500 debited on 24-12-26 from A/c XX1234 has been reversed',
    want: { direction: 'credit', amountPaise: 50000, accountLast4: '1234' },
  },
  {
    name: 'a reversed ATM withdrawal',
    text: 'ATM withdrawal of Rs 2000 on 24-12-26 reversed to A/c XX1234',
    want: { direction: 'credit', amountPaise: 200000 },
  },
  {
    name: 'a refund to a debit card',
    text: 'Your TEST Bank Debit Card XX5678 has been credited with refund of Rs 500',
    want: { direction: 'credit', amountPaise: 50000 },
  },
  {
    name: 'money back for a failed payment',
    text: 'Your A/c X1234 is credited with Rs.500.00 towards reversal of failed UPI txn Ref 600000000201',
    want: { direction: 'credit', amountPaise: 50000, reference: '600000000201' },
  },
  {
    name: 'a refund to a credit card (not a bill payment)',
    text: 'Refund of Rs 500 from TEST STORE credited to your TEST Bank Credit Card XX1234',
    want: { direction: 'credit', amountPaise: 50000, counterparty: 'TEST STORE' },
  },
  // A balance or a limit is never the amount.
  {
    name: 'a balance after an amount with no currency',
    text: 'A/C X1234 debited by 20.0 on 28Oct26 trf to TEST SHOP Refno 600000000207. Avl Bal Rs 5000.00 -SBI',
    want: { direction: 'debit', amountPaise: 2000, counterparty: 'TEST SHOP' },
  },
  {
    name: 'a balance before the amount',
    text: 'Avl Bal Rs.10,000.00 after debit of Rs.500.00 from A/c XX1234',
    want: { direction: 'debit', amountPaise: 50000 },
  },
  {
    name: 'a card limit before the amount',
    text: 'Credit limit available Rs 49,000. Rs 1,000 spent on card XX1234',
    want: { direction: 'debit', amountPaise: 100000 },
  },
  {
    name: 'a balance marked Cr before the payment',
    text: 'A/c XX1234 Bal Rs 5000 Cr. Rs 500 paid to TEST PERSON',
    want: { direction: 'debit', amountPaise: 50000, counterparty: 'TEST PERSON' },
  },
  // An extra line under a real payment does not hide it.
  {
    name: 'a shop name with "winners"',
    title: 'VM-HDFCBK-S',
    text: 'Sent Rs.500.00 From HDFC Bank A/C *1234 To WINNERS SPORTS ACADEMY On 25/12/26 Ref 600000000210',
    want: { direction: 'debit', amountPaise: 50000, counterparty: 'WINNERS SPORTS ACADEMY', accountLast4: '1234' },
  },
  {
    name: 'a shop name with "prize"',
    title: 'Google Pay',
    text: 'You paid ₹200 to Prize Bakery',
    want: { direction: 'debit', amountPaise: 20000, counterparty: 'Prize Bakery' },
  },
  {
    name: 'a scratch card line under a UPI payment',
    title: 'Google Pay',
    text: 'You paid ₹500 to TEST PERSON. You won a scratch card!',
    want: { direction: 'debit', amountPaise: 50000, counterparty: 'TEST PERSON' },
  },
  {
    name: 'a loan offer line under a card spend',
    title: 'VM-ICICIT-S',
    text: 'INR 1,200.00 spent using ICICI Bank Card XX1234 on 25-Dec-26 on TEST STORE. Get Pre-Approved Personal Loan, apply now',
    want: { direction: 'debit', amountPaise: 120000, counterparty: 'TEST STORE' },
  },
  {
    name: 'a cashback offer line under a card spend',
    text: 'Rs.1500.00 spent on HDFC Bank Card xx1234 at TEST STORE. You will earn 5% cashback',
    want: { direction: 'debit', amountPaise: 150000, counterparty: 'TEST STORE' },
  },
  {
    name: 'a cashback that will come later',
    text: 'Rs 500 debited from A/c XX1234 to TEST SHOP. Rs 50 cashback will be credited in 2 days',
    want: { direction: 'debit', amountPaise: 50000, counterparty: 'TEST SHOP' },
  },
  {
    name: 'an EMI debit that says "due on"',
    text: 'Your EMI of Rs 5,000 for Loan A/c XX9876 due on 05-12-26 has been debited from A/c XX1234',
    want: { direction: 'debit', amountPaise: 500000, accountLast4: '1234' },
  },
  {
    name: 'a card spend with the bill date',
    text: 'Rs 1500 spent on your credit card XX1234 at TEST STORE. Total amount due on 15-01-27: Rs 10,000',
    want: { direction: 'debit', amountPaise: 150000, counterparty: 'TEST STORE' },
  },
  {
    name: 'an OTP warning that says "OTP for"',
    text: 'Rs 500.00 debited from A/c XX1234 to test@ybl. Never share OTP for any reason.',
    want: { direction: 'debit', amountPaise: 50000, counterparty: 'test@ybl' },
  },
  // A payment with no money word.
  {
    name: 'a successful payment',
    title: 'Google Pay',
    text: 'Your payment of ₹500 to TEST PERSON was successful',
    want: { direction: 'debit', amountPaise: 50000, counterparty: 'TEST PERSON' },
  },
  {
    name: 'a successful txn',
    text: 'Txn of Rs 500 on A/c XX1234 to test@ybl successful',
    want: { direction: 'debit', counterparty: 'test@ybl', accountLast4: '1234' },
  },
  {
    name: 'a UPI txn "done"',
    text: 'UPI txn of Rs.500.00 to TEST PERSON done',
    want: { direction: 'debit', counterparty: 'TEST PERSON' },
  },
  {
    name: 'a successful IMPS between two accounts',
    text: 'IMPS of Rs.5,000 from A/c XX1234 to A/c XX5678 is successful',
    want: { direction: 'debit', amountPaise: 500000, accountLast4: '1234', counterparty: null },
  },
  // Which way the money went, from the words around your account.
  {
    name: 'a beneficiary "credited" from your account',
    text: 'Beneficiary TEST PERSON credited with Rs 500 from your A/c XX1234 via IMPS',
    want: { direction: 'debit', amountPaise: 50000, accountLast4: '1234' },
  },
  // Account formats, and the other person's account passed over.
  {
    name: '"A/c ending in"',
    text: 'Rs 500 debited from A/c ending in 1234 to TEST SHOP',
    want: { accountLast4: '1234' },
  },
  {
    name: '"account number"',
    text: 'Rs 500 debited from account number XXXX1234 to TEST SHOP',
    want: { accountLast4: '1234' },
  },
  {
    name: 'digits on both sides of the mask',
    text: 'Rs 500 debited from A/C 1234XXXX5678 to TEST SHOP',
    want: { accountLast4: '5678' },
  },
  {
    name: 'a mask after two digits',
    text: 'Rs 500 debited from a/c 91XXXX1234 to TEST SHOP',
    want: { accountLast4: '1234' },
  },
  {
    name: 'a spaced card number',
    text: 'Rs 500 spent on card no. XXXX XXXX XXXX 1234 at TEST STORE',
    want: { accountLast4: '1234', counterparty: 'TEST STORE' },
  },
  {
    name: "the beneficiary's account is passed over",
    text: 'NEFT of Rs 5,000 to Beneficiary A/c XX9999 (TEST PERSON) debited from your A/c XX1234',
    want: { direction: 'debit', accountLast4: '1234', counterparty: null },
  },
  {
    name: "the receiver's account is passed over",
    text: 'Rs 500 transferred to A/c XX5678 from A/c XX1234',
    want: { direction: 'debit', accountLast4: '1234' },
  },
  // Names.
  {
    name: '"if not done by you" is not a name',
    text: 'Rs 500 credited to A/c XX1234. If not done by you, call 18000000000',
    want: { direction: 'credit', counterparty: null },
  },
  {
    name: '"report to us" is not a name',
    text: 'Rs 500 debited from A/c XX1234. Not you? Report to us at 18000000000',
    want: { direction: 'debit', counterparty: null },
  },
  {
    name: '"by Mob Bk" is not a name',
    title: 'AX-UNIONB-S',
    text: 'A/c *1234 Credited for Rs:500.00 on 01-12-2026 by Mob Bk ref no 600000000211',
    want: { direction: 'credit', counterparty: null },
  },
  {
    name: 'a name ends before "credited"',
    text: 'Refund of Rs.500.00 from TEST STORE credited to your a/c XX1234',
    want: { direction: 'credit', counterparty: 'TEST STORE' },
  },
  {
    name: 'a UPI ID run into "Bal"',
    title: 'VM-PNBSMS-S',
    text: 'Rs 500 credited to A/c XX1234 by test@okhdfc.Bal INR 10,500.00',
    want: { direction: 'credit', amountPaise: 50000, counterparty: 'test@okhdfc' },
  },
  {
    name: 'a name ends before "in your"',
    title: 'Google Pay',
    text: 'Received ₹500 from TEST PERSON in your Bank Account',
    want: { direction: 'credit', counterparty: 'TEST PERSON' },
  },
];

for (const { name, title = 'VM-TESTBK-S', text, want } of READ) {
  test(`reads ${name}`, () => {
    const result = parsePaymentNotification({ title, text });
    assert.ok(result, 'should be read as a payment');
    const got = Object.fromEntries(Object.keys(want).map((key) => [key, result[key]]));
    assert.deepEqual(got, want);
  });
}

const NOT_PAYMENTS = [
  ['a credit card bill paid', 'We have received payment of Rs.5,000.00 for your TEST Bank Credit Card ending 1234'],
  ['a credit card bill credited', 'Payment of INR 5000 credited to your TEST Bank Credit Card XX1234'],
  ['a pre-debit notice', 'Pre-debit intimation: Rs.199.00 shall be debited from your A/c XX1234 on 01-01-27'],
  ['a scheduled debit', 'Rs.199 is scheduled to be debited from your A/c XX1234 on 01-01-27'],
  ['a mandate that will run', 'Your UPI-Mandate for Rs.199.00 towards TEST STREAMING will be executed on 01-01-2027'],
  ['a mandate set up', 'AutoPay mandate of Rs.199.00 for TEST STREAMING created successfully'],
  ['a mandate registered', 'UPI AutoPay mandate registered for Rs.999'],
  ['a pending payment', 'Payment of ₹500 to TEST PERSON is pending'],
  ['a collect request', 'TEST PERSON sent you a collect request for ₹500'],
  ['a payment request', 'TEST PERSON has sent you a payment request for ₹500'],
  ['an OTP "to authorise"', 'OTP to authorise debit of Rs 500 from A/c XX1234 to TEST STORE is 482913'],
  [
    'an OTP "to authenticate"',
    'OTP to authenticate transaction of INR 500 at TEST STORE on TEST Bank Card XX1234 is 482913',
  ],
  ['a code right after a warning', 'Never share this OTP 482913 for debit of Rs 500 from A/c XX1234'],
  ['a refund not made yet', 'Your refund of ₹500 for order 123-456 has been initiated'],
  ['an order placed', 'Your order of ₹1,299 has been placed. Paid using Amazon Pay UPI'],
  ['an order delivered', 'Delivered: TEST ITEM. Amount paid ₹499'],
  ['a wallet top-up', '₹500 added to Paytm Wallet using TEST Bank Debit Card'],
  [
    'a bill reminder that says "if already paid"',
    'Your credit card bill of Rs 10,000 is due on 15-01-27. Ignore if already paid',
  ],
  ['an app offer', 'Send ₹1 to a friend on UPI and get a reward'],
];

test('money not moved, requests, card bills, OTP codes, orders and wallet top-ups are not payments', () => {
  for (const [name, text] of NOT_PAYMENTS) {
    assert.equal(parsePaymentNotification({ title: 'VM-TESTBK-S', text }), null, name);
  }
});

test('OTP codes are found however they are worded; warnings are not codes', () => {
  assert.equal(isOtpMessage({ title: 'Bank', text: 'OTP to authorise debit of Rs 500 is 482913' }), true);
  assert.equal(isOtpMessage({ title: 'Bank', text: 'Use 482913 as OTP to authorise payment of Rs.999' }), true);
  assert.equal(
    isOtpMessage({ title: 'Bank', text: 'Rs 500 debited from A/c XX1234. Never share OTP for any reason.' }),
    false,
  );
  assert.equal(isOtpMessage({ title: 'Bank', text: 'Rs 750 credited. Do not share OTP/PIN.' }), false);
  assert.equal(isOtpMessage({ title: 'Bank', text: 'Rs 750 credited. Bank never asks for OTP.' }), false);
});

test('an SMS from a saved contact needs a sign of a real bank message', () => {
  assert.equal(
    parsePaymentNotification({
      title: 'TEST FRIEND',
      text: 'Sent Rs 2000 to your account, please check',
      packageName: SMS_APP,
    }),
    null,
  );
  // A bank sender ID, or account digits, still count.
  assert.ok(
    parsePaymentNotification({ title: 'VM-TESTBK-S', text: 'Rs.500 debited from your account', packageName: SMS_APP }),
  );
  assert.ok(
    parsePaymentNotification({ title: 'TEST FRIEND', text: 'Rs.500 debited from A/c XX1234', packageName: SMS_APP }),
  );
  // A UPI app has no sender ID.
  assert.ok(
    parsePaymentNotification({ title: 'Google Pay', text: 'You paid ₹250.00 to TEST SHOP', packageName: GPAY }),
  );
  // Invisible marks around a phone number.
  assert.equal(
    parsePaymentNotification({ title: '\u202A+91 90000 00000\u202C', text: 'Rs.25,000 credited to your A/c XX1234' }),
    null,
  );
});

test('an email address or a "BLOCK UPI" footer does not make a payment UPI', () => {
  assert.equal(
    findPaymentMethod({ title: 'Bank', text: 'Rs 500 spent on Card XX1234 at TEST STORE. Email support@testbank.in' }),
    'Card',
  );
  assert.equal(
    findPaymentMethod({
      title: 'Bank',
      text: 'INR 5,000 credited to A/c XX1234 by NEFT from TEST CO. SMS BLOCK UPI to 90000000',
    }),
    'Other',
  );
  assert.equal(findPaymentMethod({ title: 'Bank', text: 'Rs 500 debited from A/c XX1234 to shop@ybl' }), 'UPI');
});

/** A stand-in for the native notification queue. */
function fakeSource(items) {
  const queue = [...items];
  return {
    queue,
    async getCapturedNotifications() {
      return [...queue];
    },
    async removeCapturedNotifications(ids) {
      for (const id of ids) {
        queue.splice(
          queue.findIndex((item) => item.id === id),
          1,
        );
      }
    },
  };
}

/** Saves a bank message straight into the table, as an older app version would have. */
async function insertDetected(
  db,
  { id, status, text, postedAt, direction = null, amountPaise = null, title = 'VM-TESTBK-S' },
) {
  await db.runAsync(
    `INSERT INTO detected_payments
       (capture_id, source_package, title, raw_text, posted_at, status, direction, amount_paise, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)`,
    [id, SMS_APP, title, text, postedAt, status, direction, amountPaise],
  );
}

const statusOf = async (db, id) =>
  (await db.getFirstAsync('SELECT status FROM detected_payments WHERE capture_id = ?', [id]))?.status ?? null;

test("a UPI app's alert and the bank's late SMS for one payment are flagged as a possible duplicate", async () => {
  const { db } = await createTestDatabase();
  const at = Date.now() - DAY;
  await syncCapturedNotifications(
    db,
    fakeSource([
      { id: 'app', packageName: GPAY, title: 'Google Pay', text: 'You paid ₹500.00 to TEST PERSON', postedAt: at },
      {
        id: 'sms',
        packageName: SMS_APP,
        title: 'VM-TESTBK-S',
        text: 'Rs.500.00 debited from A/c XX1234 to test@ybl. UPI Ref 600000000230',
        postedAt: at + 40 * MINUTE,
      },
      // Too far apart, even between two apps.
      { id: 'app-late', packageName: GPAY, title: 'Google Pay', text: 'You paid ₹300.00 to TEST SHOP', postedAt: at },
      {
        id: 'sms-late',
        packageName: SMS_APP,
        title: 'VM-TESTBK-S',
        text: 'Rs.300.00 debited from A/c XX1234 to shop@ybl. UPI Ref 600000000231',
        postedAt: at + 3 * 60 * MINUTE,
      },
      // The same app 40 minutes apart: two payments.
      {
        id: 'tea-1',
        packageName: SMS_APP,
        title: 'VM-TESTBK-S',
        text: 'Rs.80.00 debited from A/c XX5555 to TEA STALL',
        postedAt: at,
      },
      {
        id: 'tea-2',
        packageName: SMS_APP,
        title: 'VM-TESTBK-S',
        text: 'Rs.80.00 debited from A/c XX5555 to TEA STALL',
        postedAt: at + 40 * MINUTE,
      },
    ]),
  );
  const flags = await db.getAllAsync(
    'SELECT capture_id AS id, possible_duplicate AS flag FROM detected_payments ORDER BY capture_id',
  );
  assert.deepEqual(Object.fromEntries(flags.map((row) => [row.id, row.flag])), {
    app: 0,
    'app-late': 0,
    sms: 1,
    'sms-late': 0,
    'tea-1': 0,
    'tea-2': 0,
  });
});

test('a move between your own accounts pairs one to one, closest first', async () => {
  const { db } = await createTestDatabase();
  const first = await createAccount(db, 'Test Bank ••1111');
  const second = await createAccount(db, 'Other Bank ••2222');
  const at = 1_000_000_000;
  const rows = [
    { id: 'tea', direction: 'debit', accountId: first.id, minutes: 0 },
    { id: 'book', direction: 'debit', accountId: first.id, minutes: 10 },
    { id: 'in', direction: 'credit', accountId: second.id, minutes: 20 },
  ];
  for (const row of rows) {
    await db.runAsync(
      `INSERT INTO detected_payments
         (capture_id, source_package, title, raw_text, posted_at, status, direction, amount_paise, account_id, created_at)
       VALUES (?, ?, 'VM-TESTBK-S', 'test', ?, 'pending', ?, 50000, ?, 0)`,
      [row.id, SMS_APP, at + row.minutes * MINUTE, row.direction, row.accountId],
    );
  }
  const items = await listPendingDetected(db, await listCategories(db));
  const idOf = async (captureId) =>
    (await db.getFirstAsync('SELECT id FROM detected_payments WHERE capture_id = ?', [captureId])).id;
  const find = async (captureId) => {
    const id = await idOf(captureId);
    return items.find((item) => item.id === id);
  };
  assert.equal((await find('tea')).ownTransfer, null, 'the in-payment is closer to the other debit');
  assert.equal((await find('book')).ownTransfer?.id, await idOf('in'));
  assert.equal((await find('in')).ownTransfer?.id, await idOf('book'));
});

test('an OTP code is never saved, and ones kept by an older version are deleted', async () => {
  const { db } = await createTestDatabase();
  const at = Date.now() - DAY;
  await insertDetected(db, {
    id: 'otp-unread',
    status: 'unrecognized',
    text: 'Use 482913 as OTP to authorise payment of Rs.999',
    postedAt: at,
  });
  await insertDetected(db, {
    id: 'otp-waiting',
    status: 'pending',
    text: 'OTP to authorise debit of Rs 500 from A/c XX1234 to TEST STORE is 482913',
    postedAt: at,
    direction: 'debit',
    amountPaise: 50000,
  });
  await insertDetected(db, {
    id: 'otp-added',
    status: 'added',
    text: 'OTP to authorise debit of Rs 700 from A/c XX1234 to TEST STORE is 482913',
    postedAt: at,
    direction: 'debit',
    amountPaise: 70000,
  });
  await db.runAsync("INSERT INTO settings (key, value) VALUES ('parser_version', ?)", [String(PARSER_VERSION - 1)]);
  const source = fakeSource([
    {
      id: 'otp-new',
      packageName: SMS_APP,
      title: 'VM-TESTBK-S',
      text: 'OTP to authenticate transaction of INR 500 at TEST STORE on TEST Bank Card XX1234 is 482913',
      postedAt: at + MINUTE,
    },
  ]);

  await syncCapturedNotifications(db, source);

  assert.equal(source.queue.length, 0, 'taken off the queue');
  assert.equal(await statusOf(db, 'otp-new'), null, 'never saved');
  assert.equal(await statusOf(db, 'otp-unread'), null);
  assert.equal(await statusOf(db, 'otp-waiting'), null);
  const added = await db.getFirstAsync(
    "SELECT status, raw_text AS text FROM detected_payments WHERE capture_id = 'otp-added'",
  );
  assert.deepEqual(added, { status: 'added', text: '' }, 'an added one keeps its link, not its text');
});

test('bank messages that are not payments are deleted after 90 days; payments and the newest message stay', async () => {
  const { db } = await createTestDatabase();
  const newest = Date.now() - DAY;
  const old = newest - 100 * DAY;
  const payment = 'Rs.80.00 debited from A/c XX5555 to TEA STALL';
  await insertDetected(db, { id: 'old-unread', status: 'unrecognized', text: 'test', postedAt: old });
  await insertDetected(db, { id: 'old-ignored', status: 'ignored', text: payment, postedAt: old });
  await insertDetected(db, { id: 'old-duplicate', status: 'duplicate', text: payment, postedAt: old });
  await insertDetected(db, {
    id: 'old-waiting',
    status: 'pending',
    text: payment,
    postedAt: old,
    direction: 'debit',
    amountPaise: 8000,
  });
  await insertDetected(db, {
    id: 'old-added',
    status: 'added',
    text: payment,
    postedAt: old,
    direction: 'debit',
    amountPaise: 8000,
  });
  await insertDetected(db, { id: 'recent-unread', status: 'unrecognized', text: 'test', postedAt: newest - 10 * DAY });
  await insertDetected(db, { id: 'newest', status: 'unrecognized', text: 'test', postedAt: newest });
  await db.runAsync("INSERT INTO settings (key, value) VALUES ('parser_version', ?)", [String(PARSER_VERSION)]);

  await syncCapturedNotifications(db, fakeSource([]));

  const left = (await db.getAllAsync('SELECT capture_id AS id FROM detected_payments ORDER BY capture_id')).map(
    (row) => row.id,
  );
  assert.deepEqual(left, ['newest', 'old-added', 'old-waiting', 'recent-unread']);

  // Only messages, never everything: one old message alone is the newest and stays.
  const alone = await createTestDatabase();
  await insertDetected(alone.db, { id: 'only', status: 'unrecognized', text: 'test', postedAt: old });
  await syncCapturedNotifications(alone.db, fakeSource([]));
  assert.equal(await statusOf(alone.db, 'only'), 'unrecognized');
});

test('a new reader reads unreadable messages again only from the last 30 days', async () => {
  const { db } = await createTestDatabase();
  const newest = Date.now() - DAY;
  const readable = 'Rs.80.00 debited from A/c XX5555 to TEA STALL';
  await insertDetected(db, { id: 'old', status: 'unrecognized', text: readable, postedAt: newest - 40 * DAY });
  await insertDetected(db, { id: 'recent', status: 'unrecognized', text: readable, postedAt: newest - 10 * DAY });
  await insertDetected(db, { id: 'newest', status: 'unrecognized', text: 'test', postedAt: newest });
  await db.runAsync("INSERT INTO settings (key, value) VALUES ('parser_version', ?)", [String(PARSER_VERSION - 1)]);

  await syncCapturedNotifications(db, fakeSource([]));

  assert.equal(await statusOf(db, 'old'), 'unrecognized', 'too old to come back on Review');
  assert.equal(await statusOf(db, 'recent'), 'pending');
});

test('an account found in a bank SMS gets a number when its name is already used', async () => {
  const { db } = await createTestDatabase();
  await createAccount(db, 'HDFC ••5678');
  await syncCapturedNotifications(
    db,
    fakeSource([
      {
        id: 'sms',
        packageName: SMS_APP,
        title: 'VM-HDFCBK-S',
        text: 'Rs.500.00 debited from A/c XX5678 to test@ybl. UPI Ref 600000000240',
        postedAt: Date.now() - DAY,
      },
    ]),
  );
  const names = (await listAccounts(db)).map((account) => account.nickname).sort();
  assert.deepEqual(names, ['HDFC ••5678', 'HDFC ••5678 (2)']);
});

test('an SMS from a saved contact is kept as unreadable, not a payment', async () => {
  const { db } = await createTestDatabase();
  await syncCapturedNotifications(
    db,
    fakeSource([
      {
        id: 'friend',
        packageName: SMS_APP,
        title: 'TEST FRIEND',
        text: 'Sent Rs 2000 to your account, please check',
        postedAt: Date.now() - DAY,
      },
    ]),
  );
  assert.equal(await statusOf(db, 'friend'), 'unrecognized');
});
