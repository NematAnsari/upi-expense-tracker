// Messages and questions for the person using the app. Questions and notes
// show in the app's own popup (AppDialog, through src/utils/dialogQueue.js);
// short messages are toasts.

import { Alert, Platform, ToastAndroid } from 'react-native';
import { enqueueDialog } from './dialogQueue';

const OK = [{ text: 'OK', value: true }];

/** Before the popup host is on screen: the plain Android dialog, same answers. */
function nativeDialog({ title, message, plainMessage, buttons }, resolve) {
  Alert.alert(
    title,
    plainMessage ?? message,
    buttons.map(({ text, value, style }) => ({ text, style, onPress: () => resolve(value) })),
    { cancelable: true, onDismiss: () => resolve(null) },
  );
}

/** A short message that goes away by itself (a toast at the bottom on Android). */
export function showMessage(message) {
  if (Platform.OS === 'android') {
    ToastAndroid.show(message, ToastAndroid.SHORT);
  } else {
    Alert.alert(message);
  }
}

/** A note with an OK button (a green ⓘ). Resolves when it is closed. */
export function showNotice(title, message) {
  return enqueueDialog({ title, message, buttons: OK }, nativeDialog);
}

/** Something that cannot be done or went wrong, with an OK button (an amber ⚠). */
export function showProblem(title, message) {
  return enqueueDialog({ title, message, buttons: OK, tone: 'problem' }, nativeDialog);
}

/** Logs an error and shows it: the title, then the error's own words or "Please try again." */
export function showError(title, error, extra = '') {
  console.error(error);
  return showProblem(title, `${error?.message || 'Please try again.'}${extra}`);
}

/**
 * Asks a question with buttons and waits for the answer. buttons:
 * [{ text, value, style }]. Resolves to the tapped button's value, or null
 * when the question is closed without an answer. A 'destructive' button
 * gives the popup a red bin. extra: { entry } shows that entry as a mini card
 * above the message; plainMessage is the whole text for the plain Android
 * dialog, used only before the app's popup is on screen.
 */
export function askChoice(title, message, buttons, { entry, plainMessage } = {}) {
  return enqueueDialog({ title, message, buttons, entry, plainMessage }, nativeDialog);
}
