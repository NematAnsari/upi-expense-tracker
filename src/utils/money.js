// All money is stored and calculated as whole paise (integers): ₹12.50 is 1250.
// Integers add exactly, so totals never drift the way 0.1 + 0.2 does with decimals.

// ₹1,00,00,000.00. Anything larger is almost certainly a typo.
export const MAX_AMOUNT_PAISE = 1000000000;

// Commas only between groups of digits: "1,250", "1,234,567" and the Indian
// "12,34,567". Never "1,2,3" (₹123) or ",5" (₹5).
const DIGIT_GROUPS = /^(?:\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3})(?:\.\d*)?$/;

/**
 * Converts user input such as "1,250.5" into paise. zeroOk: 0 is a valid
 * amount (for "Already due"), otherwise it must be more than ₹0.
 * Returns { paise } on success or { error } with a message to show the user.
 */
export function parseAmountToPaise(input, { zeroOk = false } = {}) {
  const typed = String(input ?? '').replace(/[\s₹]/g, '');

  if (typed === '') {
    return { error: 'Enter an amount.' };
  }
  const cleaned = typed.replace(/,/g, '');
  if ((typed.includes(',') && !DIGIT_GROUPS.test(typed)) || !/^(\d+(\.\d{0,2})?|\.\d{1,2})$/.test(cleaned)) {
    return { error: 'Enter a valid amount, like 250 or 99.50 (up to 2 decimal places).' };
  }

  const [rupeeDigits, paisePart = ''] = cleaned.split('.');
  // Zeros in front do not make an amount bigger: "0250" is 250.
  const rupeePart = rupeeDigits.replace(/^0+(?=\d)/, '');
  if (rupeePart.length > 10) {
    return { error: 'That amount is too large.' };
  }

  const paise = Number(rupeePart || '0') * 100 + Number(paisePart.padEnd(2, '0'));

  if (paise === 0 && zeroOk) {
    return { paise };
  }
  if (paise <= 0) {
    return { error: 'Amount must be more than ₹0.' };
  }
  if (paise > MAX_AMOUNT_PAISE) {
    return { error: `Amount cannot be more than ${formatINR(MAX_AMOUNT_PAISE)}.` };
  }
  return { paise };
}

/** Turns paise back into an editable string: 125000 -> "1250", 9950 -> "99.50". */
export function paiseToInputString(paise) {
  const sign = paise < 0 ? '-' : '';
  const whole = Math.abs(paise);
  const rupees = Math.floor(whole / 100);
  const remainder = whole % 100;
  return sign + (remainder === 0 ? String(rupees) : `${rupees}.${String(remainder).padStart(2, '0')}`);
}

// Indian digit grouping: 12345678 -> 1,23,45,678
function groupIndian(digits) {
  if (digits.length <= 3) {
    return digits;
  }
  const lastThree = digits.slice(-3);
  const rest = digits.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${rest},${lastThree}`;
}

/** Formats paise as Indian rupees: 125000 -> "₹1,250.00". */
export function formatINR(paise) {
  const value = Math.round(Number(paise) || 0);
  const sign = value < 0 ? '-' : '';
  const absolute = Math.abs(value);
  const rupees = groupIndian(String(Math.floor(absolute / 100)));
  const remainder = String(absolute % 100).padStart(2, '0');
  return `${sign}₹${rupees}.${remainder}`;
}

/** "₹40" for a whole amount, "₹40.50" otherwise: short enough for a button. */
export function formatINRShort(paise) {
  return formatINR(paise).replace(/\.00$/, '');
}

/** Like parseAmountToPaise (with the same options), but an empty box is fine: { paise: null }. */
export function parseOptionalAmount(input, options) {
  return String(input ?? '').trim() === '' ? { paise: null } : parseAmountToPaise(input, options);
}

/** Share of a total as a percentage number (0-100). Returns 0 when the total is 0. */
export function percentOf(part, total) {
  return total > 0 ? (part * 100) / total : 0;
}

/**
 * Each part's share of their sum in whole percents that add up to exactly 100:
 * the leftover points go to the parts that lost the most by rounding down
 * ([1, 1, 1] -> [34, 33, 33]). All 0 when the sum is 0.
 */
export function wholePercents(parts) {
  const total = parts.reduce((sum, part) => sum + part, 0);
  if (total <= 0) {
    return parts.map(() => 0);
  }
  const exact = parts.map((part) => percentOf(part, total));
  const whole = exact.map(Math.floor);
  let left = 100 - whole.reduce((sum, value) => sum + value, 0);
  const byLoss = exact
    .map((value, index) => ({ index, loss: value - whole[index] }))
    .sort((a, b) => b.loss - a.loss || a.index - b.index);
  for (const { index } of byLoss) {
    if (left <= 0) {
      break;
    }
    whole[index] += 1;
    left -= 1;
  }
  return whole;
}

/**
 * Each part's share as text, "34%", adding up to 100% (see wholePercents), or
 * "<1%" for a sliver, so the numbers read at a glance.
 */
export function shareTexts(parts) {
  const total = parts.reduce((sum, part) => sum + part, 0);
  return wholePercents(parts).map((whole, index) => {
    const exact = percentOf(parts[index], total);
    return exact > 0 && exact < 1 ? '<1%' : `${whole}%`;
  });
}
