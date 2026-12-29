// Fake and promotional messages are not payments: offers, prizes, loans,
// cashback, scams, and "money credited" messages sent from a phone number.
// They get no "Payment detected" alert and never wait on Review. All sample
// messages are made up; real ones only lent their FORMAT.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { countPendingDetected } from '../src/db/detected.js';
import { syncCapturedNotifications } from '../src/db/detectedCapture.js';
import * as parser from '../src/domain/paymentParser.js';
import { PARSER_VERSION, isPhoneNumber, parsePaymentNotification } from '../src/domain/paymentParser.js';
import { createTestDatabase } from './helpers/testDatabase.js';

const PHONE_SCAM = {
  name: '"credited" sent from a phone number',
  title: '+91 90000 00000',
  text: 'Rs.25,000 credited to your A/c XX1234. Ref 600000000901. Send it back if not yours',
};

const FAKES = [
  {
    name: 'a prize',
    title: 'VM-WINNER-P',
    text: 'Congratulations! You have won Rs.5,000 and it is credited to your wallet. Claim now: http://example.test',
  },
  {
    name: 'a loan offer',
    title: 'AD-LOANS-P',
    text: 'Loan of up to Rs 2,00,000 credited to your account in 10 minutes. http://example.test',
  },
  {
    name: 'an approved loan',
    title: 'AD-LOANS-P',
    text: 'Your personal loan of ₹1,50,000 has been approved. Get it credited today: http://example.test',
  },
  { name: 'cashback from a UPI app', title: 'Google Pay', text: '₹15 cashback received in your bank account' },
  {
    name: 'an offer with a code',
    title: 'JM-SHOPPY-P',
    text: 'Get flat ₹100 off when you paid via UPI. Use code TEST100',
  },
  { name: 'a percent off offer', title: 'JM-SHOPPY-P', text: 'Flat 50% off! Paid orders above Rs 499 ship today' },
  {
    name: 'a KYC scam',
    title: 'VK-BANKKY-S',
    text: 'Rs.1 debited from your A/c. Update your KYC today or your account will be blocked: http://example.test',
  },
  PHONE_SCAM,
  { name: 'a phone number with no spaces', title: '9000000000', text: 'Sent Rs.500 to your account, check now' },
];

// Real payments that use words close to the ones above.
const REAL = [
  {
    name: 'a loan EMI',
    title: 'VM-TESTBK-S',
    text: 'Rs.5,000.00 debited from A/c XX1234 towards loan EMI on 25-12-26. Not you? Call 18000000000',
    direction: 'debit',
  },
  {
    name: 'an insurance claim',
    title: 'VM-TESTBK-S',
    text: 'Rs 1,200.00 credited to your A/c XX1234 for insurance claim settlement. Ref 600000000902',
    direction: 'credit',
  },
  {
    name: 'a card spend with reward points',
    title: 'VM-TESTBK-S',
    text: 'Rs.500 spent on your card XX1234 at TEST STORE on 25-12-26. You earned 10 reward points',
    direction: 'debit',
  },
  {
    name: 'money from a person in a UPI app',
    title: 'Google Pay',
    text: 'TEST PERSON paid you ₹250.00',
    direction: 'credit',
  },
  {
    name: 'a bank SMS with a "not done by you" line',
    title: 'JX-BOIIND-S',
    text: 'Rs.1.00 debited A/cXX2222 and credited to TEST NAME via UPI Ref No 600000000002 on 27Oct26. Call 18000000000, if not done by you. -BOI',
    direction: 'debit',
  },
];

test('offers, prizes, loans, cashback and scams are not payments', () => {
  for (const fake of FAKES) {
    assert.equal(parsePaymentNotification(fake), null, fake.name);
  }
});

test('real payments with close words are still read', () => {
  for (const real of REAL) {
    assert.equal(parsePaymentNotification(real)?.direction, real.direction, real.name);
  }
});

test('a sender is a phone number only when it is all digits, 10 to 13 of them', () => {
  assert.equal(isPhoneNumber('+91 90000 00000'), true);
  assert.equal(isPhoneNumber('9000000000'), true);
  assert.equal(isPhoneNumber('(+91) 90000-00000'), true);
  assert.equal(isPhoneNumber('VM-HDFCBK-S'), false, 'a bank');
  assert.equal(isPhoneNumber('Google Pay'), false);
  assert.equal(isPhoneNumber('TEST PERSON paid you ₹1.00'), false);
  assert.equal(isPhoneNumber('57575'), false, 'a short code');
  assert.equal(isPhoneNumber(''), false);
  assert.equal(isPhoneNumber(null), false);
  // Invisible direction marks some apps put around a number.
  assert.equal(isPhoneNumber('\u202A+91 90000 00000\u202C'), true);
  assert.equal(isPhoneNumber('\u2068+91 90000 00000\u2069'), true);
});

test("the phone's alert uses the same rules as the app, word for word", () => {
  const kotlin = readFileSync(
    new URL(
      '../modules/upi-notification-listener/android/src/main/java/expo/modules/upinotificationlistener/PaymentNotificationListenerService.kt',
      import.meta.url,
    ),
    'utf8',
  );
  // The pattern's text: every """...""" piece between "val NAME = Regex(" and its option.
  // ("val " so OTP_WARNING does not find HINDI_OTP_WARNING.)
  const pattern = (name) => {
    const start = kotlin.indexOf(`val ${name} = Regex(`);
    assert.notEqual(start, -1, name);
    const end = kotlin.indexOf('RegexOption.IGNORE_CASE', start);
    return [...kotlin.slice(start, end).matchAll(/"""(.*?)"""/g)].map((piece) => piece[1]).join('');
  };
  // Every shared rule: NAME_SOURCE in paymentParser.js is NAME_PATTERN in the service.
  const shared = [
    'INVISIBLE',
    'OTP_CODE',
    'OTP_WORD',
    'OTP_WARNING',
    'HINDI_OTP',
    'HINDI_OTP_WARNING',
    'AMAZON_ORDER_OR_REFUND',
    'SCAM',
    'PROMO',
    'NOT_A_PAYMENT',
    'NOT_MOVED_YET',
    'FAILED',
    'CARD_BILL_PAID',
    'DEBIT_WORDS',
    'CREDIT_WORDS',
    'SUCCESS',
  ];
  for (const name of shared) {
    assert.equal(pattern(`${name}_PATTERN`), parser[`${name}_SOURCE`], name);
  }
  assert.ok(kotlin.includes('isNew && isWorthAlert(title, text)'), 'the alert waits for these rules');
  assert.ok(kotlin.includes('if (isPhoneNumber(title)) {'), 'a message from a phone number is not kept');
  assert.ok(kotlin.includes('!isOtp(tidy(content))'), 'an OTP code is not kept');
});

test('a fake already waiting on Review leaves the list once the reader learns about fakes', async () => {
  const { db } = await createTestDatabase();
  await db.runAsync(
    `INSERT INTO detected_payments
       (capture_id, source_package, title, raw_text, posted_at, status, direction, amount_paise, created_at)
     VALUES ('fake-1', 'com.google.android.apps.messaging', ?, ?, 1, 'pending', 'credit', 2500000, 0)`,
    [PHONE_SCAM.title, PHONE_SCAM.text],
  );
  await db.runAsync("INSERT INTO settings (key, value) VALUES ('parser_version', ?)", [String(PARSER_VERSION - 1)]);
  assert.equal(await countPendingDetected(db), 1);

  await syncCapturedNotifications(db, {
    getCapturedNotifications: async () => [],
    removeCapturedNotifications: async () => {},
  });

  assert.equal(await countPendingDetected(db), 0);
  const row = await db.getFirstAsync("SELECT status FROM detected_payments WHERE capture_id = 'fake-1'");
  assert.equal(row.status, 'unrecognized');
});
