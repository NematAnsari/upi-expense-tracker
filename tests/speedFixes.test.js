import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ignoreDetected } from '../src/db/detected.js';
import { syncCapturedNotifications } from '../src/db/detectedCapture.js';
import { createTestDatabase } from './helpers/testDatabase.js';

// Fixes from the code review's speed round. All messages are made up.

const SMS_APP = 'com.google.android.apps.messaging';
const posted = new Date(2026, 11, 1, 10, 0).getTime();
const minute = 60 * 1000;

// The same ₹250 payment twice: a bank SMS (no UPI reference) and a PhonePe notification a minute later.
const BANK_SMS = {
  id: 'sms',
  packageName: SMS_APP,
  title: 'JM-BOIIND-S',
  text: 'Rs.250.00 debited from A/c XX2222 on 01Dec26. -BOI',
  postedAt: posted,
};
const PHONEPE_COPY = {
  id: 'phonepe',
  packageName: 'com.phonepe.app',
  title: 'PhonePe',
  text: 'Paid ₹250 to TEST SHOP',
  postedAt: posted + minute,
};

/** A stand-in for the phone's queue of captured notifications. */
function queueOf(items) {
  const queue = [...items];
  return {
    getCapturedNotifications: async () => [...queue],
    removeCapturedNotifications: async (ids) => {
      for (const id of ids) {
        queue.splice(
          queue.findIndex((item) => item.id === id),
          1,
        );
      }
    },
  };
}

/** Counts the write transactions opened on `db` from now on. */
function countWrites(db) {
  const counter = { writes: 0 };
  const open = db.withExclusiveTransactionAsync;
  db.withExclusiveTransactionAsync = (task) => {
    counter.writes += 1;
    return open(task);
  };
  return counter;
}

const recheckState = (db) => db.getFirstAsync('SELECT changes, checked FROM recheck_state');
const phonePeRow = (db) =>
  db.getFirstAsync("SELECT possible_duplicate AS repeat FROM detected_payments WHERE capture_id = 'phonepe'");

test('the re-check of waiting payments is skipped when nothing changed', async () => {
  const { db } = await createTestDatabase();
  const counter = countWrites(db);

  await syncCapturedNotifications(db, queueOf([BANK_SMS]));
  assert.equal(counter.writes, 2, 'saving the message, then the re-check');

  counter.writes = 0;
  await syncCapturedNotifications(db, queueOf([]));
  await syncCapturedNotifications(db, queueOf([]));
  assert.equal(counter.writes, 0, 'nothing new and nothing changed: no write at all');
});

test('a change made on another screen is still picked up by the next sync', async () => {
  const { db } = await createTestDatabase();
  await syncCapturedNotifications(db, queueOf([BANK_SMS, PHONEPE_COPY]));
  assert.equal((await phonePeRow(db)).repeat, 1);

  // The bank SMS is ignored (on Review or Payment detection): the PhonePe one is no longer a repeat of it.
  const { id } = await db.getFirstAsync("SELECT id FROM detected_payments WHERE capture_id = 'sms'");
  await ignoreDetected(db, id);
  const counter = countWrites(db);
  await syncCapturedNotifications(db, queueOf([]));

  assert.equal(counter.writes, 1, 'the re-check ran');
  assert.equal((await phonePeRow(db)).repeat, 0);
});

test('the re-check writes only the payments whose reading changed', async () => {
  const { db } = await createTestDatabase();
  await syncCapturedNotifications(db, queueOf([BANK_SMS, PHONEPE_COPY]));
  const before = await recheckState(db);
  assert.equal(before.changes, before.checked);

  // A change that does not affect any reading (the trigger still counts it).
  await db.runAsync('UPDATE detected_payments SET match_dismissed = match_dismissed WHERE capture_id = ?', ['sms']);
  await syncCapturedNotifications(db, queueOf([]));

  // Counted once for that change and nothing more: the re-check ran but rewrote no row.
  assert.deepEqual(await recheckState(db), { changes: before.changes + 1, checked: before.changes + 1 });
});
