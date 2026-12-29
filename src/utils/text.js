// Small text helpers used all over the app.

// Invisible marks some apps and keyboards put around text (zero-width spaces,
// direction marks). Shared with the phone: paymentParser.js re-exports it and
// PaymentNotificationListenerService.kt has the same pattern (fakeMessages.test.js checks).
export const INVISIBLE_SOURCE = String.raw`[\u00AD\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]`;
const INVISIBLE = new RegExp(INVISIBLE_SOURCE, 'g');

/** "1 entry", "3 entries". */
export function plural(count, one, many) {
  return `${count} ${count === 1 ? one : many}`;
}

/**
 * No invisible marks, no spaces at the ends and one space between words:
 * " Rahul   Kumar " -> "Rahul Kumar". A name made only of invisible marks becomes "".
 */
export function cleanName(name) {
  return String(name ?? '')
    .replace(INVISIBLE, '')
    .trim()
    .replace(/\s+/g, ' ');
}

/** The first `limit` letters, never cutting an emoji in half. */
export function firstLetters(text, limit) {
  return [...String(text ?? '')].slice(0, limit).join('');
}

/** "Rahul Sharma" -> "RS". An empty name gives `fallback`. */
export function initials(name, fallback = '') {
  const letters = cleanName(name)
    .split(' ')
    .filter(Boolean)
    .map((word) => word[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
  return letters || fallback;
}

/** For sort(): A to Z ignoring case, the same order as SQL's COLLATE NOCASE. */
export function byName(a, b) {
  const first = a.name.toLowerCase();
  const second = b.name.toLowerCase();
  return first < second ? -1 : first > second ? 1 : 0;
}
