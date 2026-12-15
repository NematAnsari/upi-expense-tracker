// The Amount filter in the Filters sheets (History, Expenses, Given & Taken):
// quick ranges as chips, or your own Min / Max in rupees. A chip and the boxes
// never mix: tapping a chip empties the boxes, typing in a box turns the chip off.

import { parseOptionalAmount } from '../utils/money.js';

// Bounds in paise, both included. Next to each other, so an amount is in one range only.
export const AMOUNT_RANGES = [
  { value: 'under100', label: 'Under ₹100', minPaise: null, maxPaise: 9999 },
  { value: '100to500', label: '₹100–500', minPaise: 10000, maxPaise: 50000 },
  { value: '500to2000', label: '₹500–2,000', minPaise: 50001, maxPaise: 200000 },
  { value: 'over2000', label: 'Over ₹2,000', minPaise: 200001, maxPaise: null },
];

/** No amount filter: no chip, empty boxes. */
export const NO_AMOUNT = { range: null, minText: '', maxText: '' };

/** A box's paise, or null when it is empty or not a valid amount. */
function boxPaise(text) {
  const { paise } = parseOptionalAmount(text);
  return paise ?? null;
}

/**
 * { minPaise, maxPaise } (null = no bound) for an amount filter. Typed Min and
 * Max are swapped when Min is the bigger one.
 */
export function amountBounds(amount) {
  const range = AMOUNT_RANGES.find((option) => option.value === amount.range);
  if (range) {
    return { minPaise: range.minPaise, maxPaise: range.maxPaise };
  }
  const min = boxPaise(amount.minText);
  const max = boxPaise(amount.maxText);
  if (min != null && max != null && min > max) {
    return { minPaise: max, maxPaise: min };
  }
  return { minPaise: min, maxPaise: max };
}

/** True while the amount filter limits anything. */
export function isAmountOn(amount) {
  const { minPaise, maxPaise } = amountBounds(amount);
  return minPaise != null || maxPaise != null;
}

/** True when paise is inside the bounds from amountBounds. */
export function inAmountBounds(paise, { minPaise, maxPaise }) {
  return (minPaise == null || paise >= minPaise) && (maxPaise == null || paise <= maxPaise);
}
