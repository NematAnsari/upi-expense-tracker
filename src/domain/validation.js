import { PAYMENT_METHODS } from '../constants/categories.js';
import { parseAmountToPaise } from '../utils/money.js';
import { cleanName } from '../utils/text.js';
import { isValidLoanType } from './entryTypes.js';

// Small tolerance so a timestamp taken a moment ago is never flagged as "future".
const FUTURE_TOLERANCE_MS = 60 * 1000;

export const MAX_CATEGORY_NAME_LENGTH = 30;
export const MAX_ACCOUNT_NAME_LENGTH = 40;

// 'debit' = money paid (an expense). 'credit' = money received (income).
const DIRECTIONS = ['debit', 'credit'];

function optionalText(value) {
  const trimmed = String(value ?? '').trim();
  return trimmed === '' ? null : trimmed;
}

/** One space between words, so "Rahul  Kumar" and "Rahul Kumar" are the same person. null when empty. */
function optionalName(value) {
  return cleanName(value) || null;
}

/**
 * Validates raw form values.
 * Returns { errors } (field -> message) and, when valid, clean `values`
 * object ready to save.
 */
export function validateTransactionForm(form, now = Date.now()) {
  const errors = {};

  const amount = parseAmountToPaise(form.amountText);
  if (amount.error) {
    errors.amount = amount.error;
  }

  if (!Number.isInteger(form.categoryId)) {
    errors.category = 'Choose a category.';
  }

  if (!PAYMENT_METHODS.includes(form.paymentMethod)) {
    errors.paymentMethod = 'Choose a payment method.';
  }

  const direction = form.direction ?? 'debit';
  if (!DIRECTIONS.includes(direction)) {
    errors.direction = 'Choose whether money was paid or received.';
  }

  const loanType = form.loanType ?? null;
  if (!isValidLoanType(loanType, direction)) {
    errors.loanType = 'Choose what this payment is.';
  } else if (loanType && !optionalName(form.merchant)) {
    // Loans are tracked per person, so the name is needed.
    errors.merchant = "Enter the person's name.";
  }

  if (!Number.isFinite(form.occurredAt)) {
    errors.occurredAt = 'Choose a date and time.';
  } else if (form.occurredAt > now + FUTURE_TOLERANCE_MS) {
    errors.occurredAt = 'Date and time cannot be in the future.';
  }

  if (Object.keys(errors).length > 0) {
    return { errors, values: null };
  }

  return {
    errors,
    values: {
      amountPaise: amount.paise,
      direction,
      loanType,
      accountId: Number.isInteger(form.accountId) ? form.accountId : null,
      purpose: optionalText(form.purpose),
      categoryId: form.categoryId,
      occurredAt: form.occurredAt,
      paymentMethod: form.paymentMethod,
      merchant: optionalName(form.merchant),
      reference: optionalText(form.reference),
      notes: optionalText(form.notes),
      sourceText: optionalText(form.sourceText),
    },
  };
}

export function validateCategoryName(rawName) {
  const name = cleanName(rawName);
  if (name === '') {
    return { error: 'Enter a category name.' };
  }
  if (name.length > MAX_CATEGORY_NAME_LENGTH) {
    return { error: `Keep it under ${MAX_CATEGORY_NAME_LENGTH} characters.` };
  }
  return { name };
}
