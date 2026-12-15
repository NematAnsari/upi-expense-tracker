// Budget rules: how a monthly limit looks next to what was spent. No React or
// database code here, so they can be tested on their own.

import { colors } from '../constants/theme.js';
import { formatINRShort, parseAmountToPaise } from '../utils/money.js';

/**
 * What a limit box means: empty, or 0 (₹0, 0.00), is no limit ({ paise: null });
 * anything else must be a valid amount. Returns { paise } or { error }.
 */
export function parseLimit(text) {
  const cleaned = String(text ?? '').replace(/[\s,₹]/g, '');
  if (cleaned === '' || /^0*\.?0*$/.test(cleaned)) {
    return { paise: null };
  }
  return parseAmountToPaise(cleaned);
}

// From this share of the limit on, a budget turns amber.
const NEAR_SHARE = 0.8;

/** 'over' past the limit, 'near' from 80%, else 'fine'. */
export function budgetTone(spentPaise, limitPaise) {
  if (spentPaise > limitPaise) {
    return 'over';
  }
  return spentPaise >= limitPaise * NEAR_SHARE ? 'near' : 'fine';
}

const TONE_COLORS = { fine: colors.primary, near: colors.warning, over: colors.danger };

/** Teal while fine, amber from 80%, red over the limit. */
export function budgetColor(spentPaise, limitPaise) {
  return TONE_COLORS[budgetTone(spentPaise, limitPaise)];
}

/** "₹600 left" or "₹1,200 over". */
export function budgetLeftText(spentPaise, limitPaise) {
  return spentPaise > limitPaise
    ? `${formatINRShort(spentPaise - limitPaise)} over`
    : `${formatINRShort(limitPaise - spentPaise)} left`;
}

/** How much of the limit is used, 0 to 1 (a ring cannot fill more than once). */
export function budgetShare(spentPaise, limitPaise) {
  return limitPaise > 0 ? Math.min(1, spentPaise / limitPaise) : 0;
}

/**
 * The rings to show for a month: "All" first when the overall limit is set,
 * then each category with a limit, the most used first.
 * progress: { overall: { limitPaise, spentPaise } | null, categories: [{ categoryId, name, limitPaise, spentPaise }] }
 * Returns [{ key, categoryId (null for All), name, limitPaise, spentPaise }].
 */
export function budgetRings(progress) {
  const categories = [...progress.categories]
    .sort((a, b) => b.spentPaise / b.limitPaise - a.spentPaise / a.limitPaise || a.name.localeCompare(b.name))
    .map((budget) => ({ key: `category-${budget.categoryId}`, ...budget }));
  const all = progress.overall ? [{ key: 'all', categoryId: null, name: 'All', ...progress.overall }] : [];
  return [...all, ...categories];
}
