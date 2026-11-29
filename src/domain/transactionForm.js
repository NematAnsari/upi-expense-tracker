// Pure helpers for the transaction form. No React or database code here, so
// they can be tested on their own.

import { DEFAULT_PAYMENT_METHOD, PAYMENT_METHODS, LOANS_CATEGORY } from '../constants/categories.js';
import { paiseToInputString } from '../utils/money.js';
import { defaultNameOf } from './manageCategories.js';
import { MAX_TEMPLATE_NAME_LENGTH } from './validation.js';

export function emptyTransactionForm(lastPaymentMethod) {
  return {
    amountText: '',
    direction: 'debit',
    loanType: null,
    // "Return by" for money given or taken (ms), or null.
    dueAt: null,
    // Other people's shares of a split payment (see domain/split.js).
    splits: [],
    accountId: null,
    purpose: '',
    categoryId: null,
    occurredAt: Date.now(),
    paymentMethod: PAYMENT_METHODS.includes(lastPaymentMethod) ? lastPaymentMethod : DEFAULT_PAYMENT_METHOD,
    merchant: '',
    reference: '',
    notes: '',
    // Where the money came from or went: typed, or filled in from a detected payment.
    sourceText: '',
  };
}

/**
 * The four answers to "What happened?" on the form. Each one is a direction
 * plus an optional loan type. Money received back and money returned are
 * recorded from a person's page instead, so they are not in this list.
 */
export const ACTIVITIES = [
  { key: 'paid', label: 'I paid money', direction: 'debit', loanType: null },
  { key: 'received', label: 'I received money', direction: 'credit', loanType: null },
  { key: 'gave', label: 'I gave money', direction: 'debit', loanType: 'lent' },
  { key: 'took', label: 'I took money', direction: 'credit', loanType: 'borrowed' },
];

/** The activity a form is showing, or null for money received back / returned. */
export function activityFor(form) {
  const direction = form.direction ?? 'debit';
  const loanType = form.loanType ?? null;
  return ACTIVITIES.find((activity) => activity.direction === direction && activity.loanType === loanType) ?? null;
}

/**
 * The category with this name, any case, or undefined. Hidden categories are
 * skipped so nothing is suggested in them. A default you renamed is still
 * found by its first name ("Groceries"), so keyword suggestions keep working.
 */
export function findCategory(categories, name) {
  const wanted = String(name ?? '').toLowerCase();
  const shown = categories.filter((category) => !category.isHidden);
  return (
    shown.find((category) => category.name.toLowerCase() === wanted) ??
    shown.find((category) => defaultNameOf(category)?.toLowerCase() === wanted)
  );
}

/**
 * Categories you can pick by hand. Loans is set automatically for money given
 * or taken, so it is not offered, and hidden categories are left out.
 * keepIds: hidden categories to show anyway, such as the one an entry being
 * edited already uses, so it still shows as selected.
 */
export function pickableCategories(categories, keepIds = []) {
  const loans = findCategory(categories, LOANS_CATEGORY);
  return categories.filter((category) => category !== loans && (!category.isHidden || keepIds.includes(category.id)));
}

/**
 * A remembered category (from a past entry or a suggestion), but only if you
 * can pick it by hand. "Loans" is not offered, so it must never be suggested
 * for an expense. Returns the id, or null.
 */
export function pickableCategoryId(categories, categoryId) {
  return pickableCategories(categories).some((category) => category.id === categoryId) ? categoryId : null;
}

/** For a loan the category is always "Loans"; otherwise the chosen one is kept. */
export function categoryIdForSave(form, categories) {
  if (!form.loanType) {
    return form.categoryId;
  }
  return findCategory(categories, LOANS_CATEGORY)?.id ?? form.categoryId;
}

/** Fills the form from a template. Keeps a typed amount if the template has none. */
export function applyTemplate(form, template) {
  return {
    ...form,
    amountText: template.amountPaise != null ? paiseToInputString(template.amountPaise) : form.amountText,
    categoryId: template.categoryId,
    purpose: template.purpose ?? '',
    merchant: template.merchant ?? '',
    paymentMethod: template.paymentMethod,
  };
}

/** A short name for a template: its purpose, else merchant, else category. */
export function templateNameFor(template, categoryName) {
  return (template.purpose || template.merchant || categoryName).slice(0, MAX_TEMPLATE_NAME_LENGTH);
}
