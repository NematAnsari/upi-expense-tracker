import assert from 'node:assert/strict';
import { test } from 'node:test';
import { detectionHeadline, detectionSetupLines } from '../src/domain/detectionHealth.js';

const allOn = { accessGranted: true, batteryUnrestricted: true, remindersEnabled: true, remindersAllowed: true };
const statuses = (lines) => Object.fromEntries(lines.map((line) => [line.key, line.status]));

test('all set up: three green lines and "is working"', () => {
  const lines = detectionSetupLines(allOn, true);
  assert.deepEqual(statuses(lines), { access: 'ok', battery: 'ok', alerts: 'ok' });
  assert.equal(detectionHeadline(lines), 'Payment detection is working');
});

test('access off and battery restricted need fixing', () => {
  const lines = detectionSetupLines({ ...allOn, accessGranted: false, batteryUnrestricted: false }, true);
  assert.deepEqual(statuses(lines), { access: 'fix', battery: 'fix', alerts: 'ok' });
  assert.equal(detectionHeadline(lines), 'Detection needs 2 fixes');
  assert.equal(
    detectionHeadline(detectionSetupLines({ ...allOn, batteryUnrestricted: false }, true)),
    'Detection needs 1 fix',
  );
});

test('payment alerts: off is your choice, blocked by Android needs a fix', () => {
  assert.equal(statuses(detectionSetupLines({ ...allOn, remindersEnabled: false }, true)).alerts, 'off');
  const blocked = detectionSetupLines({ ...allOn, remindersAllowed: false }, true);
  assert.equal(statuses(blocked).alerts, 'fix');
  assert.equal(detectionHeadline(blocked), 'Detection needs 1 fix');
  // An old app build has no alerts at all: nothing to fix.
  const old = detectionSetupLines(allOn, false);
  assert.equal(statuses(old).alerts, 'off');
  assert.equal(detectionHeadline(old), 'Payment detection is working');
});
