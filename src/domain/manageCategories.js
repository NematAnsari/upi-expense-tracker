// Rules for More > Categories & templates: which categories are built in,
// what a default category was first called, and the words on the menu.

import { DEFAULT_CATEGORIES, INCOME, LOANS_CATEGORY, UNCATEGORIZED } from '../constants/categories.js';
import { plural } from '../utils/text.js';

// The app finds these by name, so they can never be renamed, hidden, merged or deleted.
const BUILT_IN = [INCOME, UNCATEGORIZED, LOANS_CATEGORY].map((name) => name.toLowerCase());

export function isBuiltInCategory(name) {
  return BUILT_IN.includes(String(name ?? '').toLowerCase());
}

/**
 * The name a default category had when the app first made it ("Groceries"),
 * even after you renamed it, or null. The 13 defaults were saved with
 * sort_order 0 to 12 in DEFAULT_CATEGORIES order; every later category gets a
 * higher number, so the position tells which default it is.
 */
export function defaultNameOf(category) {
  if (!category?.isDefault || !Number.isInteger(category.sortOrder)) {
    return null;
  }
  return DEFAULT_CATEGORIES[category.sortOrder] ?? null;
}

/**
 * What uses a category, in words: "21 entries", "21 entries and 1 template",
 * or '' when nothing does. uses: { entries, templates, repeating, shops }.
 */
export function usesText(uses) {
  const parts = [
    uses.entries > 0 ? plural(uses.entries, 'entry', 'entries') : null,
    uses.templates > 0 ? plural(uses.templates, 'template', 'templates') : null,
    uses.repeating > 0 ? plural(uses.repeating, 'repeating entry', 'repeating entries') : null,
    uses.shops > 0 ? plural(uses.shops, 'shop account', 'shop accounts') : null,
  ].filter(Boolean);
  if (parts.length <= 1) {
    return parts[0] ?? '';
  }
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

/** The line under a category in the list: "48 entries" or "Not used yet". */
export function entriesText(entries) {
  return entries > 0 ? plural(entries, 'entry', 'entries') : 'Not used yet';
}

/** The red line on the menu: "Delete (moves its 21 entries first)", or "Delete" when nothing uses it. */
export function deleteLabel(uses) {
  const text = usesText(uses);
  return text ? `Delete (moves its ${text} first)` : 'Delete';
}

/** The question before moving everything from one category into another and deleting the first. */
export function moveQuestion(fromName, intoName, uses) {
  const text = usesText(uses);
  return text
    ? `Move ${text} from ${fromName} to ${intoName} and delete ${fromName}?`
    : `Merge ${fromName} into ${intoName} and delete ${fromName}?`;
}
