import assert from 'node:assert/strict';
import { test } from 'node:test';
import { colors } from '../src/constants/theme.js';
import { spokenPayment } from '../src/domain/reviewChoices.js';
import { emptyTransactionForm, hasFormChanges } from '../src/domain/transactionForm.js';

// Fixes from the code review's looks and accessibility round. Names are made up.

/** Contrast ratio of two #RRGGBB colors (WCAG), or of a color over white at `alpha`. */
function rgb(hex, alpha = 1) {
  return [1, 3, 5].map((at) => Math.round(parseInt(hex.slice(at, at + 2), 16) * alpha + 255 * (1 - alpha)));
}
function luminance(channels) {
  const [r, g, b] = channels.map((value) => {
    const share = value / 255;
    return share <= 0.03928 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a, b) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

test('muted text stays readable (4.5:1) on mint, white and pale green', () => {
  for (const background of [colors.background, colors.surface, colors.primarySoft]) {
    assert.ok(contrast(rgb(colors.textMuted), rgb(background)) >= 4.5, background);
  }
});

test('dark text stays readable on the darkest Reports calendar day', () => {
  // heatAlpha(1) in HeatCalendar.js: the biggest day of the month.
  const darkest = 0.12 + 0.6;
  for (const shade of [colors.expense, colors.income, colors.people]) {
    assert.ok(contrast(rgb(colors.text), rgb(shade, darkest)) >= 4.5, shade);
  }
});

test('TalkBack names the payment on each Review card button', () => {
  const at = new Date(2026, 11, 1, 15, 5).getTime();
  assert.equal(
    spokenPayment({ amountPaise: 25000, direction: 'debit', postedAt: at }, 'Raju Tea'),
    '₹250.00 paid to Raju Tea',
  );
  assert.equal(
    spokenPayment({ amountPaise: 50000, direction: 'credit', postedAt: at }, ' Test Person '),
    '₹500.00 received from Test Person',
  );
  assert.equal(
    spokenPayment({ amountPaise: 50000, direction: 'credit', postedAt: at }, ''),
    '₹500.00 received at 3:05 PM',
  );
  assert.equal(
    spokenPayment({ amountPaise: 25000, direction: 'debit', postedAt: at }, null),
    '₹250.00 paid at 3:05 PM',
  );
});

test('the form counts as changed only when a value differs from how it opened', () => {
  const opened = emptyTransactionForm('upi');
  assert.equal(hasFormChanges({ ...opened }, opened), false);
  assert.equal(hasFormChanges({ ...opened, amountText: '250' }, opened), true);
  // Typed and erased again: nothing to lose.
  assert.equal(hasFormChanges({ ...opened, amountText: '' }, opened), false);
  // A field set to nothing that was not there before is no change either.
  assert.equal(hasFormChanges({ ...opened, shopAccountId: undefined }, opened), false);
});
