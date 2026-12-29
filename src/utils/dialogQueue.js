// The popups waiting to be shown (questions, errors, notes), one at a time.
// src/components/basics/DialogHost.js shows the first one and answers it;
// src/utils/notify.js adds them. No React Native here, so it can be tested.

let host = null;
let nextId = 1;
const waiting = [];

/**
 * The look of a popup: 'danger' (a red bin) when a button deletes or removes,
 * 'problem' (an amber ⚠) for errors, else 'info' (a green ⓘ).
 */
export function toneFor({ tone, buttons }) {
  if (tone) {
    return tone;
  }
  return buttons.some((button) => button.style === 'destructive') ? 'danger' : 'info';
}

/**
 * Connects the host: show(popup) is called with the popup to show, or null
 * when none is waiting. Returns a function that disconnects it.
 */
export function setDialogHost(show) {
  host = show;
  show(waiting[0] ?? null);
  return () => {
    if (host === show) {
      host = null;
    }
  };
}

/** True when two popups ask the same thing with the same buttons. */
function isSamePopup(a, b) {
  const buttonTexts = (popup) => (popup.buttons ?? []).map((button) => button.text).join('|');
  return a.title === b.title && a.message === b.message && buttonTexts(a) === buttonTexts(b);
}

/**
 * Adds a popup: { title, message, buttons: [{ text, value, style }], tone }.
 * Resolves to the tapped button's value, or null when closed with Back or a tap
 * outside. With no host yet, fallback(popup, resolve) shows it another way.
 * The same popup already on screen or waiting (a fast double tap) is not
 * added again: the second one answers null at once, as if canceled, so an
 * action never runs twice.
 */
export function enqueueDialog(popup, fallback) {
  return new Promise((resolve) => {
    const item = { ...popup, tone: toneFor(popup), id: nextId++, resolve };
    if (!host) {
      fallback(item, resolve);
      return;
    }
    if (waiting.some((other) => isSamePopup(other, item))) {
      resolve(null);
      return;
    }
    waiting.push(item);
    if (waiting.length === 1) {
      host(item);
    }
  });
}

/** The host calls this with the answer for the popup on screen; the next one shows. */
export function answerDialog(value) {
  const current = waiting.shift();
  host?.(waiting[0] ?? null);
  current?.resolve(value);
}
