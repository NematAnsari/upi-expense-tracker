// The type choice, screen title and short notes of the add/edit form.

import { activitiesFor } from '../../domain/transactionForm.js';

// The Type sheet: money out first, then money in. The choices are ACTIVITIES keys
// (domain/transactionForm.js).
const TYPE_GROUPS = [
  { direction: 'debit', title: 'Money out' },
  { direction: 'credit', title: 'Money in' },
];

// The form's words for each type: "Received" (as on Home) instead of "Income",
// and a short hint under each in the Type sheet.
const TYPE_WORDS = {
  paid: { label: 'Spent', hint: 'Bills, food, shopping' },
  gave: { label: 'Gave', hint: 'To someone' },
  returned: { label: 'Paid back', hint: 'You returned it' },
  received: { label: 'Received', hint: 'Salary, refund, gift' },
  took: { label: 'Took', hint: 'From someone' },
  back: { label: 'Got back', hint: 'They returned it' },
};

/**
 * How much of the type the form lets you change:
 * 'none': shown as text (a shop entry, or money back opened from a person's page),
 * 'kind': only its own side (a bank payment: the bank already says paid or received),
 * 'all': any of the six types.
 */
export function typePickerFor({ shopEntry, lockPerson, lockSide }) {
  if (shopEntry || lockPerson) {
    return 'none';
  }
  return lockSide ? 'kind' : 'all';
}

/** The name of a type (an ACTIVITIES key) on the form, or undefined. */
export function typeLabel(key) {
  return TYPE_WORDS[key]?.label;
}

/**
 * What the Type sheet offers: [{ title, choices: [{ value, label, hint }] }].
 * picker: from typePickerFor ('all': both sides, 'kind': only `direction`;
 * 'none': nothing). direction: the entry's side ('debit' or 'credit').
 */
export function typeGroupsFor(picker, direction) {
  if (picker === 'none') {
    return [];
  }
  return TYPE_GROUPS.filter((group) => picker === 'all' || group.direction === direction).map((group) => ({
    title: group.title,
    choices: activitiesFor(group.direction).map(({ key }) => ({ value: key, ...TYPE_WORDS[key] })),
  }));
}

// The screen title follows what is selected, so it always says what you are saving.
const TITLES = {
  paid: { add: 'Add Expense', edit: 'Edit Expense' },
  received: { add: 'Add Income', edit: 'Edit Income' },
  lent: { add: 'Gave Money', edit: 'Edit Gave Money' },
  borrowed: { add: 'Took Money', edit: 'Edit Took Money' },
  lent_repaid: { add: 'Got Money Back', edit: 'Edit Got Money Back' },
  borrowed_repaid: { add: 'Paid Money Back', edit: 'Edit Paid Money Back' },
};

/** "Add Expense", "Gave Money"... mode: 'add' or 'edit'. */
export function titleFor(form, mode) {
  if (form.shopEntry === 'payment') {
    return mode === 'edit' ? 'Edit Shop Payment' : 'Shop Payment';
  }
  const key = form.loanType ?? (form.direction === 'credit' ? 'received' : 'paid');
  return (TITLES[key] ?? TITLES.paid)[mode];
}

// The short note under the first card, for money given, taken and back.
const NOTES = {
  lent: 'Not spending. Adds to Money to receive.',
  borrowed: 'Not income. Adds to Money to return.',
  lent_repaid: 'Not income. Lowers Money to receive.',
  borrowed_repaid: 'Not spending. Lowers Money to return.',
};

/** The note for money given, taken or back (a loanType), or undefined. */
export function typeNote(loanType) {
  return NOTES[loanType];
}
