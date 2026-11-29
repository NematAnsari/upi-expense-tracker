// "Return by" reminders on the phone: schedules the notifications worked out
// in domain/returnReminders.js, and opens the person's page when one is
// tapped. Every function here logs problems instead of throwing, so a missing
// permission or Expo Go never breaks a save or the app start.

import * as Notifications from 'expo-notifications';
// Imported by name: the lint rule cannot see this enum through the namespace.
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';
import { getPeopleBalances } from '../db/people';
import { getReturnRemindersOn } from '../db/phoneSettings';
import { RETURN_REMINDER_PREFIX, returnReminders } from '../domain/returnReminders';

const CHANNEL_ID = 'return-by';

// Android keeps a limited number of alarms per app, so only the soonest are scheduled.
const MOST_SCHEDULED = 100;

// Marks our notifications, so taps on anything else are left alone.
const REMINDER_KIND = 'returnBy';

/** True when a scheduled or shown notification is one of ours. */
function isOurs(request) {
  return request?.identifier?.startsWith(RETURN_REMINDER_PREFIX) || request?.content?.data?.kind === REMINDER_KIND;
}

/** Creates (or renames) the Android channel the reminders go to. */
async function makeChannel() {
  if (Platform.OS !== 'android') {
    return;
  }
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: 'Return by reminders',
    importance: AndroidImportance.HIGH,
  });
}

/**
 * Asks to show notifications, only when not yet allowed and Android still lets
 * us ask. Returns true when allowed. Never throws.
 */
export async function askReminderPermission() {
  try {
    // Android 13+ shows the permission prompt only once a channel exists.
    await makeChannel();
    const current = await Notifications.getPermissionsAsync();
    if (current.granted) {
      return true;
    }
    if (!current.canAskAgain) {
      return false;
    }
    const asked = await Notifications.requestPermissionsAsync();
    return asked.granted;
  } catch (error) {
    console.warn('Could not ask to show reminders', error);
    return false;
  }
}

/** True when the app may show notifications. Never throws. */
export async function remindersAllowed() {
  try {
    return (await Notifications.getPermissionsAsync()).granted;
  } catch (error) {
    console.warn('Could not check if reminders can show', error);
    return false;
  }
}

/** Cancels every reminder this feature scheduled earlier, and nothing else. */
async function cancelOurReminders() {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    scheduled.filter(isOurs).map((request) => Notifications.cancelScheduledNotificationAsync(request.identifier)),
  );
}

async function syncNow(db) {
  await cancelOurReminders();
  if (!(await getReturnRemindersOn(db))) {
    return;
  }
  // Asking is left to the Reminders screen; here we only check.
  const permission = await Notifications.getPermissionsAsync();
  if (!permission.granted) {
    return;
  }
  await makeChannel();
  const { people } = await getPeopleBalances(db);
  const reminders = returnReminders(people, Date.now()).slice(0, MOST_SCHEDULED);
  for (const reminder of reminders) {
    await Notifications.scheduleNotificationAsync({
      identifier: reminder.id,
      content: {
        title: reminder.title,
        body: reminder.body,
        data: { kind: REMINDER_KIND, personName: reminder.personName },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: reminder.at,
        channelId: CHANNEL_ID,
      },
    });
  }
}

// One sync at a time, so two quick saves cannot schedule a reminder twice.
let running = Promise.resolve();

/**
 * Replaces the scheduled reminders with a fresh list from the current
 * balances (or none when switched off or not allowed). Call it when the app
 * opens, after entries are saved or deleted, and after the switch changes.
 * Never throws.
 */
export function syncReturnReminders(db) {
  running = running.then(async () => {
    try {
      await syncNow(db);
    } catch (error) {
      console.warn('Could not update the return by reminders', error);
    }
  });
  return running;
}

/** Cancels all reminders this feature scheduled. Never throws. */
export async function cancelReturnReminders() {
  try {
    await cancelOurReminders();
  } catch (error) {
    console.warn('Could not cancel the return by reminders', error);
  }
}

/**
 * Shows our reminders even while the app is open, and opens the person's page
 * when one is tapped, including the tap that started the app. Returns a
 * function that stops listening. Call once from the root layout.
 */
export function setupReminderTaps(router) {
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: false,
        shouldSetBadge: false,
      }),
    });
  } catch (error) {
    console.warn('Could not set how reminders show', error);
  }

  // The start-up tap can also reach the listener; this stops the page opening twice.
  let lastOpened = null;

  function openPerson(response) {
    const request = response?.notification?.request;
    const name = request?.content?.data?.personName;
    if (!isOurs(request) || typeof name !== 'string' || !name) {
      return;
    }
    const tapKey = `${request.identifier}@${response.notification.date}`;
    if (tapKey === lastOpened) {
      return;
    }
    lastOpened = tapKey;
    router.push({ pathname: '/person/[name]', params: { name } });
  }

  let subscription = null;
  try {
    // The tap that opened the app from closed; cleared so it does not reopen the page later.
    const first = Notifications.getLastNotificationResponse();
    if (first) {
      Notifications.clearLastNotificationResponse();
      openPerson(first);
    }
    subscription = Notifications.addNotificationResponseReceivedListener(openPerson);
  } catch (error) {
    console.warn('Could not listen for reminder taps', error);
  }
  return () => subscription?.remove();
}
