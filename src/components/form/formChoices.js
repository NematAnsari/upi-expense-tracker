// The type choice and screen title of the add/edit form.

import { activitiesFor } from '../../domain/transactionForm.js';

// First row: which way the money went.
export const SIDE_CHOICES = [
  { value: 'debit', label: 'Paid' },
  { value: 'credit', label: 'Received' },
];

// Second row, "What is it?": the three kinds for that side. Values are ACTIVITIES keys
// (domain/transactionForm.js), with the same words as the Review and Payment
// detection cards: Spent, Gave, Paid back / Income, Took, Got back.
const kindChoices = (direction) => activitiesFor(direction).map(({ key, label }) => ({ value: key, label }));

export const KIND_CHOICES = {
  debit: kindChoices('debit'),
  credit: kindChoices('credit'),
};

/**
 * How much of the type the form lets you change:
 * 'none': shown as text (a shop entry, or money back opened from a person's page),
 * 'kind': only "What is it?" (a bank payment: the bank already says paid or received),
 * 'all': Paid | Received and "What is it?".
 */
export function typePickerFor({ shopEntry, lockPerson, lockSide }) {
  if (shopEntry || lockPerson) {
    return 'none';
  }
  return lockSide ? 'kind' : 'all';
}

// The screen title follows what is selected, so it always says what you are saving.
const TITLES = {
  paid: { add: 'Add Expense', edit: 'Edit Expense' },
  received: { add: 'Add Income', edit: 'Edit Income' },
  lent: { add: 'Money Given', edit: 'Edit Money Given' },
  borrowed: { add: 'Money Taken', edit: 'Edit Money Taken' },
  lent_repaid: { add: 'Money Received Back', edit: 'Edit Money Received Back' },
  borrowed_repaid: { add: 'Money Returned', edit: 'Edit Money Returned' },
};

/** "Add Expense", "Edit Money Given"... mode: 'add' or 'edit'. */
export function titleFor(form, mode) {
  if (form.shopEntry === 'payment') {
    return mode === 'edit' ? 'Edit Shop Payment' : 'Shop Payment';
  }
  const key = form.loanType ?? (form.direction === 'credit' ? 'received' : 'paid');
  return (TITLES[key] ?? TITLES.paid)[mode];
}
