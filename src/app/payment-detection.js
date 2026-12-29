// Payment Detection (the "Tiles" design): a mint card saying whether detection
// works, with Review inside while payments wait; Access and Battery as two
// tiles; Payment alerts as a row with its switch; a "How to fix" card when
// something is off. The cards are in DetectionHealth; this screen checks.

import { useFocusEffect, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, PermissionsAndroid, RefreshControl, ScrollView, StyleSheet, Text } from 'react-native';
import {
  canShowReminders,
  isAvailable,
  openAppSettings,
  openPermissionSettings,
  setRemindersEnabled,
  supportsReminders,
} from '../../modules/upi-notification-listener';
import { ErrorState } from '../components/basics/ScreenStates';
import { DetectionHealth } from '../components/sections/DetectionHealth';
import { colors, fontSize, layout, spacing, type } from '../constants/theme';
import { countPendingDetected, listRecentDetected } from '../db/detected';
import { detectionSetupLines } from '../domain/detectionHealth';
import { getDaysSinceLastMessage, readDetectionSettings, syncDetectedPayments } from '../services/detection';
import { askChoice, showError, showProblem } from '../utils/notify';

/** Android 13+ asks before an app may show notifications. Resolves true if allowed. */
async function requestNotificationPermission() {
  if (canShowReminders()) {
    return true;
  }
  const result = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
  return result === PermissionsAndroid.RESULTS.GRANTED;
}

export default function PaymentDetectionScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const [settings, setSettings] = useState(readDetectionSettings);
  // When the newest bank message came (or null), and how many payments wait on Review.
  const [lastMessageAt, setLastMessageAt] = useState(null);
  const [pendingCount, setPendingCount] = useState(0);
  // Days without a bank message while all is set up (as on Expenses), or null.
  const [quietDays, setQuietDays] = useState(null);
  const [refreshing, setRefreshing] = useState(false);

  const refresh = useCallback(async () => {
    setSettings(readDetectionSettings());
    try {
      await syncDetectedPayments(db);
      const [[newest], count, quiet] = await Promise.all([
        listRecentDetected(db, 1),
        countPendingDetected(db),
        getDaysSinceLastMessage(db),
      ]);
      setLastMessageAt(newest?.postedAt ?? null);
      setPendingCount(count);
      setQuietDays(quiet);
    } catch (error) {
      showError('Could not load bank messages', error);
    }
  }, [db]);

  // True while this screen is the one in front (not covered by Review or another screen).
  const focused = useRef(false);
  useFocusEffect(
    useCallback(() => {
      focused.current = true;
      refresh();
      return () => {
        focused.current = false;
      };
    }, [refresh]),
  );

  // Coming back from Android Settings does not change screens, so also refresh
  // whenever the app returns to the foreground, but only while this screen is
  // in front: an error then never pops up over another screen.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active' && focused.current) {
        refresh();
      }
    });
    return () => subscription.remove();
  }, [refresh]);

  async function pullToRefresh() {
    setRefreshing(true);
    await refresh();
    setRefreshing(false);
  }

  /** "Notifications are blocked" with a way to app info. Not awaited: the switch updates while it is open. */
  function explainBlocked() {
    askChoice('Notifications are blocked', 'To get payment alerts, allow notifications for RozPay in app info.', [
      { text: 'Not now', value: null, style: 'cancel' },
      { text: 'Open app info', value: 'open' },
    ]).then((choice) => {
      if (choice) {
        openAppSettings();
      }
    });
  }

  async function handleRemindersChange(turnOn) {
    // Refused: alerts stay off (the switch goes back), so nothing is left "needing a fix".
    const allowed = !turnOn || (await requestNotificationPermission());
    if (!allowed) {
      explainBlocked();
    }
    setRemindersEnabled(turnOn && allowed);
    setSettings(readDetectionSettings());
  }

  /** Opens Notification access; some phones (Android Go) have none, which is said instead of doing nothing. */
  function openAccessSettings() {
    if (!openPermissionSettings()) {
      showProblem(
        'Notification access not available',
        'This phone does not let apps read notifications, so payments cannot be detected. You can still add them by hand.',
      );
    }
  }

  // Access first says what is read and kept (Google Play asks apps to explain this
  // before reading notifications), then opens Android's notification access list.
  // Battery opens app info; blocked alerts ask Android first, then app info.
  async function handleFix(key) {
    // Alerts: Android asks first if it still can (a new phone); otherwise app info.
    // Checked again after asking: an older Android can say yes while app info still blocks them.
    if (key === 'alerts') {
      if (!(await requestNotificationPermission()) || !canShowReminders()) {
        openAppSettings();
      }
      setSettings(readDetectionSettings());
      return;
    }
    if (key !== 'access') {
      openAppSettings();
      return;
    }
    const agreed = await askChoice(
      'Read payment notifications?',
      'To add payments for you, the app reads notifications from your SMS and UPI apps. It keeps only payment messages, never OTPs, and nothing leaves your phone.',
      [
        { text: 'Not now', value: false, style: 'cancel' },
        { text: 'Continue', value: true },
      ],
    );
    if (agreed) {
      openAccessSettings();
    }
  }

  // A tile does what its Fix does. Access that is already on opens the list
  // straight away (to check it or turn it off), with no popup.
  function handleTilePress(line) {
    if (line.key === 'access' && line.status === 'ok') {
      openAccessSettings();
      return;
    }
    handleFix(line.key);
  }

  if (!isAvailable) {
    return (
      <ErrorState
        title="Not available in Expo Go"
        message="Auto-detect needs the RozPay app build. Open this screen there instead of in Expo Go."
      />
    );
  }

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={pullToRefresh} colors={[colors.primary]} />}
    >
      <DetectionHealth
        lines={detectionSetupLines(settings, supportsReminders)}
        lastMessageAt={lastMessageAt}
        quietDays={quietDays}
        pendingCount={pendingCount}
        alertsOn={settings.remindersEnabled}
        onFix={handleFix}
        onTilePress={handleTilePress}
        onAlertsChange={supportsReminders ? handleRemindersChange : null}
        onOpenAppInfo={openAppSettings}
        onReview={() => router.push('/review-payments')}
      />

      {lastMessageAt == null ? (
        <Text style={styles.empty}>
          {settings.accessGranted
            ? 'No bank messages yet. Make a small UPI payment or wait for a bank SMS, then come back here.'
            : 'No bank messages yet. Turn on notification access first.'}
        </Text>
      ) : (
        <Text style={styles.footnote}>Pull down to refresh.</Text>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: layout.screen,
  footnote: type.hint,
  empty: { fontSize: fontSize.md, color: colors.textMuted, textAlign: 'center', paddingVertical: spacing.lg },
});
