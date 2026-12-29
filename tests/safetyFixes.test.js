// Safety fixes (deep review, 2026-12-28): a double tap never asks or runs
// twice, a database from a newer app is not opened, quiet days show on
// Detection and More, updates stop when native code changed under the same
// version, and the order of the restore and backup steps. Made-up data only.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { nativeCheckProblem } from '../scripts/nativeCheck.mjs';
import { LATEST_VERSION, NEWER_DATABASE, migrateDbIfNeeded } from '../src/db/migrations.js';
import { detectionHeadline, detectionSetupLines } from '../src/domain/detectionHealth.js';
import { detectionLine } from '../src/domain/moreLines.js';
import { answerDialog, enqueueDialog, setDialogHost } from '../src/utils/dialogQueue.js';
import { createTestDatabase } from './helpers/testDatabase.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const noFallback = () => assert.fail('the host should show it');
const REMOVE = [
  { text: 'Cancel', value: null, style: 'cancel' },
  { text: 'Remove', value: 'remove', style: 'destructive' },
];

test('dialogQueue: a double tap does not ask the same question twice', async () => {
  const shown = [];
  const disconnect = setDialogHost((popup) => shown.push(popup?.title ?? null));
  const question = { title: 'Remove this shop account?', message: 'Test Tea has no entries.', buttons: REMOVE };
  const first = enqueueDialog(question, noFallback);
  // The second tap answers "canceled" at once, so its action never runs.
  assert.equal(await enqueueDialog(question, noFallback), null);
  // A different question still waits its turn.
  const other = enqueueDialog({ ...question, message: 'Other Tea has no entries.' }, noFallback);
  assert.deepEqual(shown, [null, 'Remove this shop account?']);
  answerDialog('remove');
  assert.equal(await first, 'remove');
  answerDialog(null);
  assert.equal(await other, null);
  // Once answered, the same question can be asked again.
  const again = enqueueDialog(question, noFallback);
  answerDialog('remove');
  assert.equal(await again, 'remove');
  disconnect();
});

test('a database saved by a newer app is not opened, and nothing in it changes', async () => {
  const { db } = await createTestDatabase();
  await db.execAsync(`PRAGMA user_version = ${LATEST_VERSION + 1}`);
  await assert.rejects(
    () => migrateDbIfNeeded(db),
    (error) => error.code === NEWER_DATABASE,
  );
  assert.equal((await db.getFirstAsync('PRAGMA user_version')).user_version, LATEST_VERSION + 1);
  // The same version opens as before.
  await db.execAsync(`PRAGMA user_version = ${LATEST_VERSION}`);
  await migrateDbIfNeeded(db);
});

test('Detection and More say so when no bank message came for days', () => {
  const allOn = { accessGranted: true, batteryUnrestricted: true, remindersEnabled: true, remindersAllowed: true };
  const lines = detectionSetupLines(allOn, true);
  assert.equal(detectionHeadline(lines), 'Payment detection is working');
  assert.equal(detectionHeadline(lines, 5), 'No bank message for 5 days');
  assert.deepEqual(detectionLine(lines), { text: 'Working', tone: 'ok' });
  assert.deepEqual(detectionLine(lines, 5), { text: 'Quiet 5 days', tone: 'warn' });
  // A setting to fix comes first.
  const broken = detectionSetupLines({ ...allOn, accessGranted: false }, true);
  assert.equal(detectionHeadline(broken, 5), 'Detection needs 1 fix');
  assert.deepEqual(detectionLine(broken, 5), { text: 'Needs 1 fix', tone: 'warn' });
});

test('npm run update stops when the native code changed under the same version', () => {
  const build = { version: '1.0.1', hash: 'abc' };
  assert.equal(nativeCheckProblem(build, { version: '1.0.1', hash: 'abc' }), null);
  assert.match(nativeCheckProblem(build, { version: '1.0.1', hash: 'def' }), /Raise "version" in app\.json/);
  assert.match(nativeCheckProblem(build, { version: '1.0.2', hash: 'def' }), /Make a build of 1\.0\.2 first/);
  assert.match(nativeCheckProblem(null, { version: '1.0.1', hash: 'abc' }), /Make a build first/);
  const scripts = JSON.parse(read('package.json')).scripts;
  assert.match(scripts.build, /eas-cli@latest build .*&& node scripts\/nativeFingerprint\.mjs save$/);
  assert.match(scripts.update, /^node scripts\/nativeFingerprint\.mjs check && npx eas-cli@latest update/);
});

test('restore writes the Undo copy before replacing anything; Save asks before counting a backup', () => {
  const screen = read('src/app/backup.js');
  const prepare = screen.indexOf('await prepareSafetyCopy(db)');
  const restore = screen.indexOf('await restoreBackup(db, backup)');
  const keep = screen.indexOf('await keepSafetyCopy()');
  assert.ok(prepare > 0 && prepare < restore && restore < keep, 'copy first, restore, then keep it');
  assert.ok(screen.includes('dropPreparedSafetyCopy()'), 'a failed restore drops the new copy');
  // The share sheet says nothing back: only "Yes, saved" marks the backup.
  assert.ok(!read('src/services/backupFile.js').includes('await markBackupSaved('));
  const askedAt = screen.indexOf("'Did you save the backup?'");
  assert.ok(askedAt > 0 && askedAt < screen.indexOf('await markBackupSaved(db)'));
});

test('the database opens without Suspense, so Try again really reopens it', () => {
  const layout = read('src/app/_layout.js');
  assert.ok(!layout.includes('useSuspense'));
  assert.ok(layout.includes('<SQLiteProvider databaseName={DATABASE_NAME} onInit={migrateDbIfNeeded}>'));
});

test('a phone without the notification access screen gets an answer, not nothing', () => {
  const kotlin = read(
    'modules/upi-notification-listener/android/src/main/java/expo/modules/upinotificationlistener/UpiNotificationListenerModule.kt',
  );
  assert.ok(kotlin.includes('catch (error: ActivityNotFoundException)'));
  assert.ok(kotlin.includes('startIfPossible(intent)'));
  const screen = read('src/app/payment-detection.js');
  assert.ok(screen.includes("'Notification access not available'"));
  assert.ok(!screen.match(/^\s*openPermissionSettings\(\);/m), 'every opening checks the answer');
});
