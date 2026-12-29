// Privacy text (deep review, 2026-12-29): the numbers the privacy policy
// promises (how long things are kept, how much text) come from the code, and
// the Play answers agree with the policy. If a number in the code changes,
// this fails until docs/PRIVACY_POLICY.md says the same.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { AUTO_BACKUPS_KEPT } from '../src/domain/autoBackupSchedule.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const KOTLIN = 'modules/upi-notification-listener/android/src/main/java/expo/modules/upinotificationlistener';
const policy = read('docs/PRIVACY_POLICY.md');
const playStore = read('docs/PLAY_STORE.md');

/** The number in "NAME = 1000" (Kotlin) or "NAME = 90 * DAY_MS" (JavaScript) in a source file. */
function numberIn(path, name) {
  const found = read(path).match(new RegExp(`${name} = (\\d+)`));
  assert.ok(found, `${name} not found in ${path}`);
  return Number(found[1]);
}

const withCommas = (value) => value.toLocaleString('en-US');

test('privacy policy: the keeping times and limits match the code', () => {
  const days = numberIn('src/db/detectedCapture.js', 'KEEP_NOT_PAYMENTS_MS');
  assert.match(read('src/db/detectedCapture.js'), /KEEP_NOT_PAYMENTS_MS = \d+ \* DAY_MS;/);
  assert.ok(policy.includes(`deleted after ${days} days`), `the policy should say "deleted after ${days} days"`);

  const textLength = numberIn(`${KOTLIN}/PaymentNotificationListenerService.kt`, 'MAX_TEXT_LENGTH');
  assert.ok(policy.includes(`first ${withCommas(textLength)} characters`));

  const seen = numberIn(`${KOTLIN}/CapturedNotificationStore.kt`, 'MAX_SEEN');
  assert.ok(policy.includes(`last ${withCommas(seen)} notifications`));

  assert.ok(policy.includes(`newest ${AUTO_BACKUPS_KEPT} files`));

  assert.match(read('src/services/backupFile.js'), /SHARE_COPY_KEEP_MS = 60 \* 60 \* 1000;/);
  assert.ok(policy.includes('about an hour'));
});

test('privacy policy: Android backup and the age line match app.json and the Play answers', () => {
  const config = JSON.parse(read('app.json'));
  assert.equal(config.expo.android.allowBackup, false);
  assert.ok(policy.includes("Android's own cloud backup is turned off"));
  // allowBackup off does not stop a phone-to-phone transfer (Android 12+), so the policy must not promise that.
  assert.ok(policy.includes("Android may copy the app's data too"));
  assert.ok(!policy.includes('does not get your data'));

  assert.ok(policy.includes('meant for adults (18 and over)'));
  assert.match(playStore, /\| Target audience \| 18 and over/);
});

test('Play answers: the update check is declared, as Expo asks', () => {
  assert.ok(read('package.json').includes('"expo-updates"'));
  assert.match(playStore, /\| Does the app collect or share any required user data types\? \| Yes/);
  assert.match(playStore, /\| Device or other IDs \| Collected, not shared/);
  assert.match(playStore, /\| App info and performance > Crash logs \| Collected, not shared/);
  assert.ok(policy.includes('random install ID'));
  assert.ok(policy.includes('IP address'));
});
