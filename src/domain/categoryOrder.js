// The order categories are offered in when picking one for a payment: the
// picked one first, then the ones used most recently, then the rest A to Z.
// Income is about money coming in, so it is last for money paid and right
// after the picked one for money received. Nothing is left out.
// No UI or database code, so it can be tested.

import { INCOME } from '../constants/categories.js';

/**
 * categories: [{ id, name, lastUsedAt }] (lastUsedAt null when never used).
 * pickedId: the category picked now (or null). direction: 'debit' | 'credit'.
 */
export function orderCategories(categories, { pickedId = null, direction = 'debit' } = {}) {
  const rank = (category) => {
    if (category.id === pickedId) {
      return 0;
    }
    if (category.name === INCOME) {
      return direction === 'credit' ? 1 : 3;
    }
    return 2;
  };
  return [...categories].sort(
    (a, b) =>
      rank(a) - rank(b) ||
      (b.lastUsedAt ?? 0) - (a.lastUsedAt ?? 0) ||
      a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }),
  );
}
