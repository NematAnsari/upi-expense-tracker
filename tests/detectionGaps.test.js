import assert from 'node:assert/strict';
import { test } from 'node:test';
import { syncCapturedNotifications } from '../src/db/detectedCapture.js';
import { withWriteTransaction } from '../src/db/writeTransaction.js';
import { parsePaymentNotification, PARSER_VERSION } from '../src/domain/paymentParser.js';
import { createTestDatabase } from './helpers/testDatabase.js';

// Fixes from the code review's detection round. All sample messages are made
// up: they copy the FORMAT of real bank messages, not anyone's actual data.

const UNION_DEBIT =
  'A/c *1234 Debited for Rs:500.00 on 01-12-2026 by Mob Bk ref no 600000000201 Avl Bal Rs:1000.00. Never Share OTP/PIN/CVV-Union Bank of India';

const FORMATS = [
  {
    name: 'Union Bank "Rs:500.00"',
    title: 'AX-UNIONB-S',
    text: UNION_DEBIT,
    want: { direction: 'debit', amountPaise: 50000, counterparty: null, reference: '600000000201' },
  },
  {
    name: 'PhonePe "NAME sent you" in the text, app name in the title',
    title: 'PhonePe',
    text: 'TEST PERSON sent you ₹500',
    want: { direction: 'credit', amountPaise: 50000, counterparty: 'TEST PERSON', reference: null },
  },
  {
    name: 'ICICI debit "; NAME credited. UPI:number"',
    title: 'VM-ICICIT-S',
    text: 'ICICI Bank Acct XX123 debited for Rs 250.00 on 01-Dec-26; TEST SHOP credited. UPI:600000000203. Call 18002662 for dispute. SMS BLOCK 123 to 9215676766.',
    want: { direction: 'debit', amountPaise: 25000, counterparty: 'TEST SHOP', reference: '600000000203' },
  },
  {
    name: 'HDFC credit alert "(UPI number)"',
    title: 'VM-HDFCBK-S',
    text: 'Credit Alert! Rs.500.00 credited to HDFC Bank A/c XX1234 on 01-12-26 from VPA test@ybl (UPI 600000000202)',
    want: { direction: 'credit', amountPaise: 50000, counterparty: 'test@ybl', reference: '600000000202' },
  },
  {
    name: 'HDFC "by A/c linked to VPA"',
    title: 'VM-HDFCBK-S',
    text: 'Money Received - INR 500.00 in your HDFC Bank A/c xx1234 on 01-12-26 by A/c linked to VPA test@okaxis (UPI Ref No 600000000207).',
    want: { direction: 'credit', amountPaise: 50000, counterparty: 'test@okaxis', reference: '600000000207' },
  },
  {
    name: 'Axis debit "UPI/P2M/number/NAME"',
    title: 'AX-AXISBK-S',
    text: 'INR 250.00 debited A/c no. XX1234 01-12-26 10:00:00 UPI/P2M/600000000205/TEST SHOP Not you? SMS BLOCKUPI Cust ID to 919951860002 Axis Bank',
    want: { direction: 'debit', amountPaise: 25000, counterparty: 'TEST SHOP', reference: '600000000205' },
  },
  {
    name: 'Axis credit, the name ending right before the bank name',
    title: 'AX-AXISBK-S',
    text: 'INR 500.00 credited A/c no. XX1234 01-12-26 10:00:00 UPI/P2A/600000000208/TEST PERSON Axis Bank',
    want: { direction: 'credit', amountPaise: 50000, counterparty: 'TEST PERSON', reference: '600000000208' },
  },
];

for (const { name, title, text, want } of FORMATS) {
  test(`reads ${name}`, () => {
    const result = parsePaymentNotification({ title, text });
    assert.ok(result, 'should be read as a payment');
    const { direction, amountPaise, counterparty, reference } = result;
    assert.deepEqual({ direction, amountPaise, counterparty, reference }, want);
  });
}

test('a message the reader could not read before is read again once it learns new formats', async () => {
  const { db } = await createTestDatabase();
  await db.runAsync(
    `INSERT INTO detected_payments (capture_id, source_package, title, raw_text, posted_at, status, created_at)
     VALUES ('old-1', 'com.google.android.apps.messaging', 'AX-UNIONB-S', ?, 1, 'unrecognized', 0)`,
    [UNION_DEBIT],
  );
  await db.runAsync("INSERT INTO settings (key, value) VALUES ('parser_version', ?)", [String(PARSER_VERSION - 1)]);

  await syncCapturedNotifications(db, {
    getCapturedNotifications: async () => [],
    removeCapturedNotifications: async () => {},
  });

  const row = await db.getFirstAsync("SELECT status, amount_paise FROM detected_payments WHERE capture_id = 'old-1'");
  assert.deepEqual(row, { status: 'pending', amount_paise: 50000 });
  const stored = await db.getFirstAsync("SELECT value FROM settings WHERE key = 'parser_version'");
  assert.equal(stored.value, String(PARSER_VERSION));
});

test('two syncs asked for at the same moment read the queue once', async () => {
  const { db } = await createTestDatabase();
  const queue = [
    {
      id: 'q1',
      packageName: 'com.google.android.apps.messaging',
      title: 'AX-UNIONB-S',
      text: UNION_DEBIT,
      postedAt: 1,
    },
  ];
  let reads = 0;
  const source = {
    async getCapturedNotifications() {
      reads += 1;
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

  const [first, second] = await Promise.all([
    syncCapturedNotifications(db, source),
    syncCapturedNotifications(db, source),
  ]);

  assert.equal(reads, 1);
  assert.deepEqual([first, second], [1, 1]);
  const { count } = await db.getFirstAsync('SELECT COUNT(*) AS count FROM detected_payments');
  assert.equal(count, 1);
  assert.equal(queue.length, 0);
  // Done: the next sync reads the queue again.
  await syncCapturedNotifications(db, source);
  assert.equal(reads, 2);
});

test('saves wait for each other instead of failing at once; a restore keeps foreign keys off', async () => {
  const { db } = await createTestDatabase();
  assert.equal((await db.getFirstAsync('PRAGMA busy_timeout')).timeout, 5000);

  const save = await withWriteTransaction(db, async (txn) => ({
    wait: (await txn.getFirstAsync('PRAGMA busy_timeout')).timeout,
    foreignKeys: (await txn.getFirstAsync('PRAGMA foreign_keys')).foreign_keys,
  }));
  assert.deepEqual(save, { wait: 5000, foreignKeys: 1 });

  const restore = await withWriteTransaction(
    db,
    async (txn) => (await txn.getFirstAsync('PRAGMA foreign_keys')).foreign_keys,
    { foreignKeys: false },
  );
  assert.equal(restore, 0);
});
