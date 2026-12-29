// Backups: the rules that do not need a phone.
// (The folder picker and the nightly run are checked on a device.)

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildBackup, restoreBackup } from '../src/db/backup.js';
import { PHONE_KEYS, getAutoBackupSettings, getPhoneSetting, setPhoneSetting } from '../src/db/phoneSettings.js';
import {
  AUTO_BACKUPS_KEPT,
  autoBackupFileName,
  autoBackupsToRemove,
  backupStatus,
  isAutoBackupDue,
  isAutoBackupFile,
} from '../src/domain/autoBackupSchedule.js';
import { createTestDatabase } from './helpers/testDatabase.js';

const at = (day, hour, minute = 0) => new Date(2026, 10, day, hour, minute).getTime();

test('one automatic backup a day, by the phone calendar', () => {
  assert.equal(isAutoBackupDue(null, at(12, 0, 5)), true, 'never made yet');
  assert.equal(isAutoBackupDue(at(12, 0, 5), at(12, 23, 59)), false, 'already made today');
  assert.equal(isAutoBackupDue(at(12, 23, 59), at(13, 0, 1)), true, 'a new day, even a minute later');
  assert.equal(autoBackupFileName(at(3, 0, 10)), 'expense-auto-backup-2026-11-03.json');
});

test('only the newest automatic backups stay, and other files are never touched', () => {
  const days = Array.from({ length: 10 }, (_, index) => autoBackupFileName(at(index + 1, 0)));
  const names = [...days, 'my-notes.txt', 'expense-backup-2026-11-1760000000000.json'];
  const removed = autoBackupsToRemove(names);
  assert.equal(removed.length, days.length - AUTO_BACKUPS_KEPT);
  assert.deepEqual(removed.sort(), days.slice(0, days.length - AUTO_BACKUPS_KEPT).sort(), 'the oldest go');
  assert.equal(isAutoBackupFile('my-notes.txt'), false);
  assert.equal(isAutoBackupFile('expense-backup-2026-11-1760000000000.json'), false, 'a backup you saved by hand');
});

test("this phone's own settings never go into a backup file, and a restore keeps them", async () => {
  const { db } = await createTestDatabase();
  await setPhoneSetting(db, PHONE_KEYS.autoBackupOn, '1');
  await setPhoneSetting(db, PHONE_KEYS.autoBackupFolder, 'content://test/folder');
  await setPhoneSetting(db, PHONE_KEYS.autoBackupLastAt, at(12, 0, 5));
  await db.runAsync("INSERT INTO settings (key, value) VALUES ('small_note', 'kept')");

  const backup = JSON.parse(JSON.stringify(await buildBackup(db)));
  const keys = backup.tables.settings.map((row) => row.key);
  assert.deepEqual(keys, ['small_note'], 'only shared settings travel');

  // Another phone with its own backup switch and folder: a restore leaves them alone.
  const { db: other } = await createTestDatabase();
  await setPhoneSetting(other, PHONE_KEYS.autoBackupOn, '1');
  await setPhoneSetting(other, PHONE_KEYS.autoBackupFolder, 'content://other/folder');
  await restoreBackup(other, backup);
  assert.equal(await getPhoneSetting(other, PHONE_KEYS.autoBackupOn), '1');
  assert.equal(await getPhoneSetting(other, PHONE_KEYS.autoBackupFolder), 'content://other/folder');
  assert.equal(await getPhoneSetting(other, 'small_note'), 'kept');

  // A file that does carry a phone setting (made by hand, say) cannot plant it.
  const planted = { ...backup, tables: { ...backup.tables, settings: [{ key: PHONE_KEYS.autoBackupOn, value: '' }] } };
  await restoreBackup(other, planted);
  assert.equal(await getPhoneSetting(other, PHONE_KEYS.autoBackupOn), '1');
});

test('automatic backup settings read back as one object', async () => {
  const { db } = await createTestDatabase();
  assert.deepEqual(await getAutoBackupSettings(db), { on: false, folder: null, lastAt: null, error: null });
  await setPhoneSetting(db, PHONE_KEYS.autoBackupOn, '1');
  await setPhoneSetting(db, PHONE_KEYS.autoBackupFolder, 'content://test/folder');
  await setPhoneSetting(db, PHONE_KEYS.autoBackupLastAt, at(12, 0, 5));
  await setPhoneSetting(db, PHONE_KEYS.autoBackupError, 'Folder not found');
  assert.deepEqual(await getAutoBackupSettings(db), {
    on: true,
    folder: 'content://test/folder',
    lastAt: at(12, 0, 5),
    error: 'Folder not found',
  });
  // Turning it off clears the value.
  await setPhoneSetting(db, PHONE_KEYS.autoBackupOn, '');
  assert.equal((await getAutoBackupSettings(db)).on, false);
});

test('Backup screen headline: backed up, due after 7 days, or no backup yet', () => {
  const now = at(20, 12);
  assert.deepEqual(backupStatus(10, at(19, 9), now), { title: 'Your data is backed up', tone: 'ok' });
  assert.deepEqual(backupStatus(10, at(12, 9), now), { title: 'Backup due', tone: 'due' });
  assert.deepEqual(backupStatus(10, null, now), { title: 'No backup yet', tone: 'due' });
  // Nothing to back up yet: no warning.
  assert.deepEqual(backupStatus(0, null, now), { title: 'No backup yet', tone: 'empty' });
});
