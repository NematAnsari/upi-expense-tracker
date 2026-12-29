import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { syncCapturedNotifications } from '../src/db/detectedCapture.js';
import { isPaymentSourceApp } from '../src/utils/sourceApps.js';
import { createTestDatabase } from './helpers/testDatabase.js';

// Fixes from the code review's privacy round. All messages are made up.

const SMS_APP = 'com.google.android.apps.messaging';
const CHAT_APP = 'com.whatsapp';
const BANK_SMS = 'Rs.250.00 debited A/cXX2222 and credited to TEST SHOP via UPI Ref No 600000000901 on 01Dec26. -BOI';

test('only SMS apps and UPI apps are read', () => {
  for (const app of [
    SMS_APP,
    'com.samsung.android.messaging',
    'com.google.android.apps.nbu.paisa.user',
    'com.phonepe.app',
  ]) {
    assert.equal(isPaymentSourceApp(app), true, app);
  }
  for (const app of [CHAT_APP, 'com.google.android.gm', 'com.truecaller', 'constructor', '', null, undefined]) {
    assert.equal(isPaymentSourceApp(app), false, String(app));
  }
});

test('a message from another app is ignored, also one already waiting on Review', async () => {
  const { db } = await createTestDatabase();
  // Kept by an older version, before the phone read only SMS and UPI apps.
  await db.runAsync(
    `INSERT INTO detected_payments (capture_id, source_package, title, raw_text, posted_at, status, created_at)
     VALUES ('old-chat', ?, 'TEST FRIEND', 'Sent Rs 200 for the cab via UPI', 1, 'pending', 0)`,
    [CHAT_APP],
  );
  const queue = [
    { id: 'chat', packageName: CHAT_APP, title: 'TEST FRIEND', text: 'Paid Rs 300 for dinner', postedAt: 2 },
    { id: 'sms', packageName: SMS_APP, title: 'JM-BOIIND-S', text: BANK_SMS, postedAt: 3 },
  ];

  await syncCapturedNotifications(db, {
    getCapturedNotifications: async () => [...queue],
    removeCapturedNotifications: async (ids) => {
      assert.deepEqual([...ids].sort(), ['chat', 'sms']);
    },
  });

  const rows = await db.getAllAsync('SELECT capture_id AS id, status FROM detected_payments ORDER BY capture_id');
  assert.deepEqual(rows, [
    { id: 'chat', status: 'ignored' },
    { id: 'old-chat', status: 'ignored' },
    { id: 'sms', status: 'pending' },
  ]);
});

test("app.json keeps Android's own backup off and blocks permissions the app never uses", () => {
  const { android } = JSON.parse(readFileSync(new URL('../app.json', import.meta.url), 'utf8')).expo;
  assert.equal(android.allowBackup, false);
  for (const permission of ['SYSTEM_ALERT_WINDOW', 'VIBRATE', 'READ_EXTERNAL_STORAGE', 'WRITE_EXTERNAL_STORAGE']) {
    assert.ok(android.blockedPermissions.includes(`android.permission.${permission}`), permission);
  }
});
