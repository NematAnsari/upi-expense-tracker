// Polish fixes (deep review, 2026-12-29): detection (email addresses, Hindi
// OTP, Amazon refund notices, the payment mode of bank SMS), names made only
// of invisible marks, amounts with odd commas, shares adding up to 100%, shop
// accounts (0 already due, "Already due", "paid ahead", a shop entry's name and
// mode kept), backup checks, and screen fixes checked in the source. Made-up data only.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createAccount, listAccounts } from '../src/db/accounts.js';
import { buildBackup, checkBackup, restoreBackup } from '../src/db/backup.js';
import { createCategory, listCategories } from '../src/db/categories.js';
import { syncCapturedNotifications } from '../src/db/detectedCapture.js';
import { addShopPayment, addShopPurchase, createShopAccount, getShopAccount } from '../src/db/shopAccounts.js';
import { listTransactions, updateTransaction } from '../src/db/transactions.js';
import { DEFAULT_CATEGORIES } from '../src/constants/categories.js';
import {
  PARSER_VERSION,
  findPaymentMethod,
  isOtpMessage,
  parsePaymentNotification,
} from '../src/domain/paymentParser.js';
import { carriedLabel, dueText, shopStatement } from '../src/domain/shopAccounts.js';
import { pickableCategories } from '../src/domain/transactionForm.js';
import { validateCategoryName } from '../src/domain/validation.js';
import { parseAmountToPaise, parseOptionalAmount, shareTexts, wholePercents } from '../src/utils/money.js';
import { cleanName, firstLetters } from '../src/utils/text.js';
import { createTestDatabase } from './helpers/testDatabase.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const SMS = 'com.google.android.apps.messaging';
const AMAZON = 'in.amazon.mShop.android.shopping';
const GPAY = 'com.google.android.apps.nbu.paisa.user';
const sms = (text) => ({ title: 'VM-TESTBK', text, packageName: SMS });

test('detection: an email address is never a UPI ID or the name', () => {
  const footer = sms('Rs 250 debited from A/c XX1234 at TEST STORE. Not you? Write to care@testbank.bank.in');
  assert.equal(parsePaymentNotification(footer).counterparty, 'TEST STORE');
  assert.notEqual(findPaymentMethod(footer), 'UPI');
  const info = sms('Rs 250 debited from A/c XX1234 at TEST STORE. Write to care@testbank.info');
  assert.equal(parsePaymentNotification(info).counterparty, 'TEST STORE');
  // A UPI ID run into the next word is still one.
  const runOn = sms('Rs 250 debited from A/c XX1234 to name@okhdfc.Bal INR 5000');
  assert.equal(parsePaymentNotification(runOn).counterparty, 'name@okhdfc');
  assert.equal(findPaymentMethod(runOn), 'UPI');
});

test('detection: a Hindi OTP is an OTP, a Hindi warning under a payment is not', () => {
  assert.ok(PARSER_VERSION >= 6, 'Hindi OTPs kept by version 5 are deleted');
  assert.equal(isOtpMessage({ title: 'AX-TESTBK', text: 'आपका ओटीपी 482913 है। UPI भुगतान ₹500 के लिए।' }), true);
  assert.equal(isOtpMessage({ title: 'AX-TESTBK', text: 'Your वन टाइम पासवर्ड is 482913' }), true);
  assert.equal(isOtpMessage(sms('Rs 250 debited from A/c XX1234 to TEST SHOP. ओटीपी किसी से साझा न करें।')), false);
  assert.equal(isOtpMessage(sms('Rs 250 debited from A/c XX1234. बैंक कभी ओटीपी नहीं मांगता।')), false);
});

test('detection: a Hindi OTP kept by an older version is deleted when the reader goes up', async () => {
  const { db } = await createTestDatabase();
  await db.runAsync(
    `INSERT INTO detected_payments
       (capture_id, source_package, title, raw_text, posted_at, status, created_at)
     VALUES ('hindi-otp', ?, 'AX-TESTBK', 'आपका ओटीपी 482913 है। UPI भुगतान ₹500 के लिए।', 1, 'unrecognized', 0)`,
    [SMS],
  );
  await db.runAsync("INSERT INTO settings (key, value) VALUES ('parser_version', '5')");
  await syncCapturedNotifications(db, {
    getCapturedNotifications: async () => [],
    removeCapturedNotifications: async () => {},
  });
  assert.equal(await db.getFirstAsync("SELECT id FROM detected_payments WHERE capture_id = 'hindi-otp'"), null);
});

test('detection: Amazon refund notices are left to the bank SMS', () => {
  const refund = { title: 'Amazon', text: 'Your refund of ₹500.00 for order 123-456 has been processed.' };
  assert.equal(parsePaymentNotification({ ...refund, packageName: AMAZON }), null);
  // Money from a person through Amazon Pay is still read, and so is the same text from a bank.
  const fromPerson = parsePaymentNotification({
    title: 'Amazon Pay',
    text: '₹100 received from TEST PERSON',
    packageName: AMAZON,
  });
  assert.equal(fromPerson.direction, 'credit');
  assert.equal(fromPerson.amountPaise, 10000);
  assert.ok(parsePaymentNotification(sms('Refund of Rs 500.00 credited to A/c XX1234 for order 123-456')));
});

test('detection: a bank SMS without a UPI sign is Other, with a 12-digit reference UPI', () => {
  assert.equal(findPaymentMethod(sms('Interest of Rs 125.00 credited to A/c XX1234 on 31-12-2026.')), 'Other');
  assert.equal(findPaymentMethod(sms('Rs 59.00 debited from A/c XX1234 towards SMS charges.')), 'Other');
  const hdfc = sms('Sent Rs.20.00 From HDFC Bank A/C *1234 To TEST SHOP On 25/12/26 Ref 612345678901 Not You? Call');
  assert.equal(findPaymentMethod(hdfc), 'UPI');
  assert.equal(findPaymentMethod(sms('Rs 500 debited from A/c XX1234 to TEST SHOP via UPI')), 'UPI');
  // A UPI app's alert and a message with no app known stay UPI.
  assert.equal(
    findPaymentMethod({ title: 'Google Pay', text: 'You paid ₹250.00 to TEST SHOP', packageName: GPAY }),
    'UPI',
  );
  assert.equal(findPaymentMethod({ title: 'Bank', text: 'Interest of Rs 125.00 credited to A/c XX1234' }), 'UPI');
});

test('names: invisible marks are taken out, and a name made only of them is refused', async () => {
  assert.equal(cleanName('\u200B\u200C\u2060'), '');
  assert.equal(cleanName(' Test\u200B  Shop '), 'Test Shop');
  assert.equal(validateCategoryName('\u200B\u200B').error, 'Enter a category name.');
  assert.equal(firstLetters('ab😀c', 3), 'ab😀');

  const { db } = await createTestDatabase();
  await assert.rejects(() => createCategory(db, '\u200B'), /Enter a category name/);
  const [food] = await listCategories(db);
  await assert.rejects(
    () => createShopAccount(db, { name: '\u2060\u200B', categoryId: food.id }),
    /Enter the shop name/,
  );
  await assert.rejects(() => createAccount(db, '\u200B\u200B'), /Enter a name for this account/);
  // Two spaces become one, and the 40-letter limit never cuts an emoji in half.
  const { id: spaced } = await createAccount(db, 'test  bank ••5678');
  const longName = `${'A'.repeat(39)}😀`;
  const { id: long } = await createAccount(db, longName);
  const accounts = await listAccounts(db);
  assert.equal(accounts.find((account) => account.id === spaced).nickname, 'test bank ••5678');
  assert.equal(accounts.find((account) => account.id === long).nickname, longName);
});

test('amounts: commas only between digit groups, zeros in front ignored, 0 where it is allowed', () => {
  const invalid = 'Enter a valid amount, like 250 or 99.50 (up to 2 decimal places).';
  assert.equal(parseAmountToPaise('1,2,3').error, invalid);
  assert.equal(parseAmountToPaise(',5').error, invalid);
  assert.equal(parseAmountToPaise('12,50').error, invalid);
  assert.equal(parseAmountToPaise('1,250').paise, 125000);
  assert.equal(parseAmountToPaise('1,250.5').paise, 125050);
  assert.equal(parseAmountToPaise('12,34,567').paise, 123456700);
  assert.equal(parseAmountToPaise('1,234,567').paise, 123456700);
  assert.equal(parseAmountToPaise('0250').paise, 25000);
  assert.equal(parseAmountToPaise('00000000001').paise, 100);
  assert.equal(parseAmountToPaise('0').error, 'Amount must be more than ₹0.');
  assert.equal(parseAmountToPaise('0', { zeroOk: true }).paise, 0);
  assert.equal(parseOptionalAmount('0', { zeroOk: true }).paise, 0);
  assert.equal(parseOptionalAmount('').paise, null);
  // Bank messages are read as before.
  assert.equal(
    parsePaymentNotification(sms('Rs 1,23,456.00 debited from A/c XX1234 to TEST SHOP')).amountPaise,
    12345600,
  );
});

test('shares: whole percents add up to exactly 100, a sliver shows "<1%"', () => {
  assert.deepEqual(wholePercents([1, 1, 1]), [34, 33, 33]);
  assert.deepEqual(wholePercents([0, 0]), [0, 0]);
  for (const parts of [
    [5050, 3030, 1920],
    [1, 2, 3, 4, 5, 6, 7],
    [99950, 25, 25],
  ]) {
    assert.equal(
      wholePercents(parts).reduce((sum, value) => sum + value, 0),
      100,
    );
  }
  assert.deepEqual(shareTexts([99950, 25, 25]), ['100%', '<1%', '<1%']);
  assert.deepEqual(shareTexts([1, 1, 1]), ['34%', '33%', '33%']);
});

test('shops: 0 already due is fine, part paise are not, and the first month is "Already due"', async () => {
  const { db } = await createTestDatabase();
  const [food] = await listCategories(db);
  const id = await createShopAccount(db, { name: 'Test Tea', categoryId: food.id, openingDuePaise: 0 });
  assert.ok(id);
  await assert.rejects(
    () => createShopAccount(db, { name: 'Test Cafe', categoryId: food.id, openingDuePaise: 1.5 }),
    /valid amount/,
  );
  await assert.rejects(
    () => createShopAccount(db, { name: 'Test Cafe', categoryId: food.id, usualAmountPaise: 0 }),
    /valid amount/,
  );

  const statement = shopStatement(
    { openingDuePaise: 100000, createdAt: new Date(2026, 9, 5).getTime() },
    [],
    new Date(2026, 11, 15),
  );
  assert.deepEqual(
    statement.months.map((month) => [month.monthKey, month.fromOpening, carriedLabel(month)]),
    [
      ['2026-10', true, 'Already due'],
      ['2026-11', false, 'From Oct'],
      ['2026-12', false, 'From Nov'],
    ],
  );
  assert.equal(dueText(250000), '₹2,500.00 due');
  assert.equal(dueText(0), 'Nothing due');
  assert.equal(dueText(-20000), '₹200.00 paid ahead');
});

test("shops: editing a shop entry keeps the shop's name, and an item taken keeps its mode", async () => {
  const { db } = await createTestDatabase();
  const [food] = await listCategories(db);
  const shopId = await createShopAccount(db, { name: 'Test Tea', categoryId: food.id });
  const at = new Date(2026, 11, 10, 9).getTime();
  await addShopPurchase(db, shopId, 4000, at);
  const account = await getShopAccount(db, shopId, new Date(2026, 11, 15));
  await addShopPayment(db, account, {
    amountPaise: 4000,
    accountId: null,
    purpose: null,
    occurredAt: at + 60000,
    paymentMethod: 'Cash',
    reference: null,
    notes: null,
  });
  const entries = await listTransactions(db, { withShopPayments: true });
  for (const entry of entries) {
    await updateTransaction(db, entry.id, { ...entry, merchant: 'Someone Else', paymentMethod: 'UPI' });
  }
  const after = await listTransactions(db, { withShopPayments: true });
  const item = after.find((entry) => entry.shopEntry === 'purchase');
  const payment = after.find((entry) => entry.shopEntry === 'payment');
  assert.equal(item.merchant, 'Test Tea');
  assert.equal(item.paymentMethod, 'Other');
  assert.equal(payment.merchant, 'Test Tea');
  assert.equal(payment.paymentMethod, 'UPI');
});

test('backup: amounts and times must be whole numbers, and an orphan shop entry shows again', async () => {
  const { db } = await createTestDatabase();
  const backup = JSON.parse(JSON.stringify(await buildBackup(db)));
  assert.ok(checkBackup(backup).summary);
  const withEntry = (row) => ({ ...backup, tables: { ...backup.tables, transactions: [row] } });
  const entry = {
    id: 1,
    amount_paise: 5000,
    direction: 'debit',
    category_id: backup.tables.categories[0].id,
    occurred_at: 1,
    payment_method: 'Cash',
    shop_account_id: 999,
    shop_entry: 'payment',
    created_at: 1,
    updated_at: 1,
  };
  for (const bad of [{ amount_paise: 'abc' }, { amount_paise: 12.345 }, { occurred_at: '2026-12-01' }]) {
    assert.equal(checkBackup(withEntry({ ...entry, ...bad })).error, 'This backup file is damaged.');
  }

  // The shop the payment belongs to is missing from the file: it becomes a normal entry.
  await restoreBackup(db, withEntry(entry));
  const [restored] = await listTransactions(db, {});
  assert.equal(restored.shopEntry ?? null, null);
  assert.equal(restored.amountPaise, 5000);
});

test('screens: fixes that need a phone to see are in place', () => {
  const history = read('src/app/history.js');
  assert.ok(history.includes('pickableCategories(categories, [paymentFilters.categoryId])'), 'hidden category filter');
  assert.ok(history.includes("entry.shopEntry !== 'payment' && entry.direction === direction"), 'Paid tab');
  assert.ok(history.includes('onPress={() => data && setFiltersOpen(true)}'), 'Filters waits for data');
  assert.ok(history.includes("const searchText = search ? settledSearch : '';"), 'Clear filters reads once');
  assert.ok(!history.includes('clearButtonMode'), 'iOS-only setting removed');
  for (const screen of ['src/app/history.js', 'src/app/(tabs)/index.js', 'src/app/review-payments.js']) {
    assert.ok(read(screen).includes('const today = useToday();'), `${screen}: Today after midnight`);
  }
  assert.ok(read('src/components/sections/CategoryMenuSheet.js').includes('onClose={onClose} aboveKeyboard style'));
  const detection = read('src/app/payment-detection.js');
  assert.ok(detection.includes("state === 'active' && focused.current"), 'no popup over another screen');
  const backupFile = read('src/services/backupFile.js');
  assert.ok(backupFile.includes('safetySummary = null;\n  discardFile(safetyFile());'), 'Undo clear never throws');
  assert.ok(read('src/app/backup.js').includes('readSafetySummary()'), 'Undo copy read once per session');
  assert.ok(read('src/components/sections/ShopMonthSection.js').includes('memo(function ShopMonthSection'));
  assert.ok(read('src/components/basics/RoundIconButton.js').includes('hitSlop={4}'));
  assert.ok(read('src/db/backup.js').includes('return withWriteTransaction(db, async (txn) => {'), 'one snapshot');
});

test('categories: a hidden category stays a choice while it is the filter', () => {
  const categories = [
    { id: 1, name: 'Food & Dining', isHidden: false },
    { id: 2, name: 'Travel', isHidden: true },
  ];
  assert.deepEqual(
    pickableCategories(categories).map((category) => category.id),
    [1],
  );
  assert.deepEqual(
    pickableCategories(categories, [2]).map((category) => category.id),
    [1, 2],
  );
});

test('migrations use their own copies, not app code that may change', () => {
  const migrations = read('src/db/migrations.js');
  const imports = [...migrations.matchAll(/^import .* from '(.*)';$/gm)].map((match) => match[1]);
  assert.deepEqual(imports, ['./writeTransaction.js']);
  // Version 1's list is today's default list: a change to the defaults is a decision.
  const v1 = migrations.match(/const V1_CATEGORIES = \[([\s\S]*?)\];/)[1];
  assert.deepEqual(
    [...v1.matchAll(/'([^']+)'/g)].map((match) => match[1]),
    DEFAULT_CATEGORIES,
  );
});

test('README: every src/ file it names exists', () => {
  const readme = read('README.md');
  const paths = [...readme.matchAll(/\bsrc\/[\w/[\]().-]+\.js\b/g)].map((match) => match[0]);
  assert.ok(paths.length > 0);
  for (const path of paths) {
    assert.doesNotThrow(() => read(path), path);
  }
});
