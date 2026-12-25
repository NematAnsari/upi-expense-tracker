// The live lines on the More tab tiles, and the backup due rule they share
// with the Expenses reminder.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isBackupDue } from '../src/domain/autoBackupSchedule.js';
import { backupLine, bankLine, categoryLine, detectionLine, shopLine } from '../src/domain/moreLines.js';

const at = (day, hour = 12) => new Date(2026, 11, day, hour).getTime();
const NOW = at(25);

test('a backup is due after a week, and only when there is something to save', () => {
  assert.equal(isBackupDue(0, null, NOW), false, 'nothing to back up yet');
  assert.equal(isBackupDue(5, null, NOW), true, 'never saved');
  assert.equal(isBackupDue(5, at(19), NOW), false, '6 days ago');
  assert.equal(isBackupDue(5, at(18), NOW), true, '7 days ago');
});

test('backup line: due, today, yesterday, days ago, never', () => {
  assert.deepEqual(backupLine(5, null, NOW), { text: 'Backup due', tone: 'warn' });
  assert.deepEqual(backupLine(5, at(18), NOW), { text: 'Backup due', tone: 'warn' });
  assert.equal(backupLine(5, at(25, 1), NOW).text, 'Saved today');
  assert.equal(backupLine(5, at(24, 23), NOW).text, 'Saved yesterday');
  assert.deepEqual(backupLine(5, at(22), NOW), { text: 'Saved 3 days ago', tone: 'muted' });
  assert.equal(backupLine(0, null, NOW).text, 'Not saved yet');
  assert.equal(backupLine(5, at(26), NOW).text, 'Saved today', 'a clock set back counts as today');
});

test('shop, bank and category lines', () => {
  assert.equal(shopLine([]).text, 'No shops yet');
  assert.equal(shopLine([{ duePaise: 0 }]).text, 'Nothing due');
  assert.equal(shopLine([{ duePaise: 50000 }, { duePaise: 70050 }, { duePaise: 0 }]).text, '₹1,200.50 due');
  assert.equal(shopLine([{ duePaise: 120000 }]).text, '₹1,200 due');
  assert.equal(bankLine([]).text, 'None yet');
  assert.equal(bankLine([{}]).text, '1 account');
  assert.equal(bankLine([{}, {}, {}]).text, '3 accounts');
  assert.equal(categoryLine([{ isHidden: 0 }, { isHidden: 1 }, { isHidden: 0 }]).text, '2 in use');
});

test('detection line: working, fixes needed, not in this build', () => {
  const ok = { status: 'ok' };
  const fix = { status: 'fix' };
  assert.deepEqual(detectionLine([ok, ok, { status: 'off' }]), { text: 'Working', tone: 'ok' });
  assert.deepEqual(detectionLine([fix, ok, ok]), { text: 'Needs 1 fix', tone: 'warn' });
  assert.deepEqual(detectionLine([fix, fix, ok]), { text: 'Needs 2 fixes', tone: 'warn' });
  assert.equal(detectionLine(null).text, 'Not available');
});
