// Full code review, cleanup round (2026-12-26): a minus amount put back in
// the amount box, settings whose names only look like this phone's own, and
// the words for a category name that is too long.
// Made-up values, not real data.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildBackup } from '../src/db/backup.js';
import { PHONE_KEYS, setPhoneSetting } from '../src/db/phoneSettings.js';
import { MAX_CATEGORY_NAME_LENGTH, validateCategoryName } from '../src/domain/validation.js';
import { paiseToInputString } from '../src/utils/money.js';
import { createTestDatabase } from './helpers/testDatabase.js';

test('a minus amount goes back in the box with one sign in front', () => {
  assert.equal(paiseToInputString(-150), '-1.50');
  assert.equal(paiseToInputString(-25000), '-250');
  assert.equal(paiseToInputString(-1), '-0.01');
  assert.equal(paiseToInputString(0), '0');
  assert.equal(paiseToInputString(150), '1.50');
});

test('only settings that really start with "device_" stay off a backup', async () => {
  const { db } = await createTestDatabase();
  await setPhoneSetting(db, PHONE_KEYS.autoBackupOn, '1');
  await db.runAsync("INSERT INTO settings (key, value) VALUES ('deviceXnote', 'kept'), ('DEVICE_note', 'kept')");

  const backup = await buildBackup(db, Date.now());
  const keys = backup.tables.settings.map((row) => row.key).sort();
  assert.deepEqual(keys, ['DEVICE_note', 'deviceXnote']);
});

test('a category name may use all 30 letters; a longer one says so in plain words', () => {
  assert.deepEqual(validateCategoryName('x'.repeat(MAX_CATEGORY_NAME_LENGTH)), { name: 'x'.repeat(30) });
  assert.deepEqual(validateCategoryName('x'.repeat(MAX_CATEGORY_NAME_LENGTH + 1)), {
    error: 'Use 30 characters or fewer.',
  });
});
