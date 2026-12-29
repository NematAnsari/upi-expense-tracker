// Version 1.0.2: Hindi bank SMS, and the phone's filter (lists of lines, long SMS
// texts, Amazon notices). The Hindi samples are made up: no real ones yet.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as parser from '../src/domain/paymentParser.js';
import { isOtpMessage, parsePaymentNotification } from '../src/domain/paymentParser.js';
import { isPaymentSourceApp, isSmsApp } from '../src/utils/sourceApps.js';

const FOLDER = '../modules/upi-notification-listener/android/src/main/java/expo/modules/upinotificationlistener';
const service = readFileSync(new URL(`${FOLDER}/PaymentNotificationListenerService.kt`, import.meta.url), 'utf8');
const store = readFileSync(new URL(`${FOLDER}/CapturedNotificationStore.kt`, import.meta.url), 'utf8');

const SMS = 'com.google.android.apps.messaging';
const BANK = 'VM-TESTBK-S';

/** Reads a made-up bank SMS. */
function read(text) {
  return parsePaymentNotification({ title: BANK, text, packageName: SMS });
}

/** A Kotlin rule's text, as tests/fakeMessages.test.js reads it. */
function kotlinRule(name) {
  const start = service.indexOf(`val ${name} = Regex(`);
  assert.notEqual(start, -1, name);
  const end = service.indexOf('RegexOption.IGNORE_CASE', start);
  return [...service.slice(start, end).matchAll(/"""(.*?)"""/g)].map((piece) => piece[1]).join('');
}

/** The phone's filter (looksLikePayment), run here with its own rules. */
function phoneKeeps(text) {
  const rule = (name, flags = 'i') => new RegExp(kotlinRule(name), flags);
  const content = `${BANK} ${text}`;
  const otp =
    rule('OTP_CODE_PATTERN').test(content) ||
    rule('OTP_WORD_PATTERN').test(content.replace(rule('OTP_WARNING_PATTERN', 'gi'), ' ')) ||
    rule('HINDI_OTP_PATTERN').test(content.replace(rule('HINDI_OTP_WARNING_PATTERN', 'gi'), ' '));
  return (
    (rule('AMOUNT_PATTERN').test(content) || rule('HINDI_AMOUNT_PATTERN').test(content)) &&
    (rule('PAYMENT_WORD_PATTERN').test(content) || rule('HINDI_PAYMENT_WORD_PATTERN').test(content)) &&
    !otp
  );
}

const HINDI_PAYMENTS = [
  {
    name: 'debit',
    text: 'आपके खाता संख्या XX1234 से रु.500.00 डेबिट किए गए हैं। उपलब्ध शेष रु.10,000.00',
    direction: 'debit',
    amountPaise: 50000,
    accountLast4: '1234',
  },
  {
    name: 'credit, amount before रुपये',
    text: 'आपके खाते XX1234 में 2,500 रुपये जमा किए गए हैं।',
    direction: 'credit',
    amountPaise: 250000,
    accountLast4: '1234',
  },
  {
    name: 'balance first',
    text: 'उपलब्ध शेष रु.9,000.00। खाता XX1234 से रु.250.00 निकाले गए।',
    direction: 'debit',
    amountPaise: 25000,
    accountLast4: '1234',
  },
  {
    name: 'failed, then the money came back',
    text: 'विफल लेनदेन के रु.300.00 आपके खाते XX1234 में जमा किए गए।',
    direction: 'credit',
    amountPaise: 30000,
    accountLast4: '1234',
  },
  {
    name: 'ATM withdrawal with a debit card',
    text: 'आपके डेबिट कार्ड XX5678 से रु.2,000.00 की निकासी की गई।',
    direction: 'debit',
    amountPaise: 200000,
    accountLast4: '5678',
  },
  {
    name: 'credit card spend (the card name is not money received)',
    text: 'आपके क्रेडिट कार्ड XX4321 से रु.1,200.00 डेबिट किए गए।',
    direction: 'debit',
    amountPaise: 120000,
    accountLast4: '4321',
  },
  {
    name: 'a polite request and an OTP warning at the end',
    text: 'खाता XX1234 से रु.150.00 डेबिट। अनुरोध है कि अपना ओटीपी किसी से साझा न करें।',
    direction: 'debit',
    amountPaise: 15000,
    accountLast4: '1234',
  },
  {
    name: 'English and Hindi in one SMS',
    text: 'Rs.500.00 debited from A/c XX1234 on 29-12-26. रु.500.00 आपके खाते से डेबिट।',
    direction: 'debit',
    amountPaise: 50000,
    accountLast4: '1234',
  },
];

const HINDI_NOT_PAYMENTS = [
  { name: 'not done yet', text: 'आपके खाते XX1234 से रु.999.00 कल डेबिट किए जाएंगे।' },
  { name: 'failed', text: 'खाता XX1234 से रु.300.00 का डेबिट विफल रहा।' },
  { name: 'an OTP', text: 'आपका ओटीपी 482913 है। रु.500.00 के भुगतान के लिए। खाता XX1234' },
  { name: 'a one time password', text: 'वन टाइम पासवर्ड 482913, रु.500.00 डेबिट के लिए। खाता XX1234' },
];

test('Hindi bank SMS are read: amount, which way, and the account', () => {
  for (const sample of HINDI_PAYMENTS) {
    const result = read(sample.text);
    assert.ok(result, sample.name);
    assert.equal(result.direction, sample.direction, sample.name);
    assert.equal(result.amountPaise, sample.amountPaise, sample.name);
    assert.equal(result.accountLast4, sample.accountLast4, sample.name);
  }
});

test('Hindi SMS about money not moved, failed payments and OTPs are not listed', () => {
  for (const sample of HINDI_NOT_PAYMENTS) {
    assert.equal(read(sample.text), null, sample.name);
  }
  assert.equal(isOtpMessage({ title: BANK, text: 'आपका ओटीपी 482913 है।' }), true);
  assert.equal(isOtpMessage({ title: BANK, text: HINDI_PAYMENTS[6].text }), false, 'a warning is not an OTP');
});

test('English messages read the same as before', () => {
  const result = read('Rs.250.00 debited from A/c XX1234 on 29-12-26 to VPA shop@ybl. Ref 612345678901');
  assert.equal(result.direction, 'debit');
  assert.equal(result.amountPaise, 25000);
  assert.equal(result.accountLast4, '1234');
  assert.equal(read('Your OTP is 482913. Do not share it.'), null);
});

test('the phone keeps Hindi payment SMS and drops Hindi OTPs (its own rules, run here)', () => {
  for (const sample of HINDI_PAYMENTS) {
    assert.equal(phoneKeeps(sample.text), true, sample.name);
  }
  assert.equal(phoneKeeps(HINDI_NOT_PAYMENTS[2].text), false, 'an OTP');
  assert.equal(phoneKeeps(HINDI_NOT_PAYMENTS[3].text), false, 'a one time password');
  assert.equal(phoneKeeps('आपका खाता अपडेट हो गया है।'), false, 'no amount');
  assert.equal(phoneKeeps('Rs.250.00 debited from A/c XX1234'), true, 'English still kept');
});

test("the phone's app lists are the app's lists", () => {
  const setOf = (name) =>
    [...service.match(new RegExp(`val ${name} = setOf\\(([^)]*)\\)`))[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  const amazon = service.match(/AMAZON_APP = "([^"]+)"/)[1];
  const smsApps = setOf('SMS_APPS');
  const upiApps = [...setOf('UPI_APPS'), amazon];
  assert.equal(smsApps.length, 4);
  for (const app of smsApps) {
    assert.ok(isSmsApp(app), app);
  }
  for (const app of upiApps) {
    assert.ok(isPaymentSourceApp(app) && !isSmsApp(app), app);
  }
  const jsApps = readFileSync(new URL('../src/utils/sourceApps.js', import.meta.url), 'utf8').match(
    /'[a-z0-9]+(?:\.[a-z0-9_]+)+'/gi,
  );
  assert.deepEqual(new Set(jsApps.map((app) => app.slice(1, -1))), new Set([...smsApps, ...upiApps]));
});

test('a list of lines: the title is not in a line fingerprint, and dismissed lists are forgotten', () => {
  assert.ok(service.includes('if (message.kind == Kind.LIST_LINE) {\n      "${sbn.packageName}|${message.id}"'));
  assert.ok(service.includes('fingerprint = fingerprintOf(sbn, title, message)'));
  assert.ok(service.includes('override fun onNotificationRemoved('));
  const reasons = service.match(/FORGET_REASONS = setOf\(([^)]*)\)/)[1];
  for (const reason of ['REASON_CLICK', 'REASON_CANCEL', 'REASON_CANCEL_ALL']) {
    assert.ok(new RegExp(`\\b${reason}\\b`).test(reasons), reason);
  }
  assert.ok(!reasons.includes('REASON_APP_CANCEL'), 'an app replacing its list shows the lines again');
  assert.ok(service.includes('CapturedNotificationStore.forget(applicationContext, lines.map'));
  assert.ok(store.includes('fun forget(context: Context, fingerprints: List<String>)'));
  assert.ok(service.includes('LINE_REPEAT_WINDOW_MS = 7L * 24 * 60 * 60 * 1000'), 'the 7-day fallback stays');
});

test('a long SMS text: only the new part is read, for SMS apps only', () => {
  assert.ok(
    service.includes(
      'if (message.kind == Kind.LONG_TEXT && sbn.packageName in SMS_APPS) {\n        newLongText(sbn.key, message.text) ?: continue',
    ),
  );
  assert.ok(service.includes('text == previous -> null'), 'shown again: skipped');
  assert.ok(service.includes('text.startsWith("$previous\\n") ->'), 'lines added under the old ones');
  assert.ok(service.includes('lastLongTexts.remove(lastLongTexts.keys.first())'), 'kept small');
  assert.ok(service.includes('lastLongTexts.clear()'), 'forgotten on connect');
});

test('an Amazon order or refund notice gets no "Payment detected" alert', () => {
  assert.ok(service.includes('isNew && isWorthAlert(title, text) && !isAmazonNotice(sbn.packageName, title, text)'));
  assert.equal(kotlinRule('AMAZON_ORDER_OR_REFUND_PATTERN'), parser.AMAZON_ORDER_OR_REFUND_SOURCE);
});
