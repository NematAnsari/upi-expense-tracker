// Payment Detection: one health card (notification access, battery, payment
// alerts) and, while payments wait, a button that opens Review Payments.

import { useFocusEffect, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';
import { AppState, PermissionsAndroid, RefreshControl, ScrollView, StyleSheet, Text } from 'react-native';
import {
  areRemindersEnabled,
  canShowReminders,
  isAvailable,
  isBatteryUnrestricted,
  isPermissionGranted,
  openAppSettings,
  openPermissionSettings,
  setRemindersEnabled,
  supportsReminders,
} from '../../modules/upi-notification-listener';
import { Button } from '../components/basics/Button';
import { ErrorState } from '../components/basics/ScreenStates';
import { DetectionHealthCard } from '../components/sections/DetectionHealthCard';
import { colors, fontSize, layout, spacing, type } from '../constants/theme';
import { countPendingDetected, listRecentDetected } from '../db/detected';
import { detectionSetupLines } from '../domain/detectionHealth';
import { syncDetectedPayments } from '../services/detection';
import { askChoice, showError } from '../utils/notify';
import { plural } from '../utils/text';

/** Reads every setting from Android at once. These checks are instant. */
function readSettings() {
  return {
    accessGranted: isPermissionGranted(),
    batteryUnrestricted: isBatteryUnrestricted(),
    remindersEnabled: areRemindersEnabled(),
    remindersAllowed: canShowReminders(),
  };
}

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
  const [settings, setSettings] = useState(readSettings);
  // When the newest bank message came (or null), and how many payments wait on Review.
  const [lastMessageAt, setLastMessageAt] = useState(null);
  const [pendingCount, setPendingCount] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const refresh = useCallback(async () => {
    setSettings(readSettings());
    try {
      await syncDetectedPayments(db);
      const [[newest], count] = await Promise.all([listRecentDetected(db, 1), countPendingDetected(db)]);
      setLastMessageAt(newest?.postedAt ?? null);
      setPendingCount(count);
    } catch (error) {
      showError('Could not load bank messages', error);
    }
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  // Coming back from Android Settings does not change screens, so also refresh
  // whenever the app returns to the foreground.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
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

  async function handleRemindersChange(turnOn) {
    if (turnOn) {
      const allowed = await requestNotificationPermission();
      if (!allowed) {
        // Not awaited: the switch updates while the question is open, as before.
        askChoice(
          'Notifications are blocked',
          'To get payment alerts, allow notifications for Expense Tracker in app info.',
          [
            { text: 'Not now', value: null, style: 'cancel' },
            { text: 'Open app info', value: 'open' },
          ],
        ).then((choice) => {
          if (choice) {
            openAppSettings();
          }
        });
      }
    }
    setRemindersEnabled(turnOn);
    setSettings(readSettings());
  }

  // Access opens Android's notification access list; battery and blocked alerts open app info.
  function handleFix(key) {
    if (key === 'access') {
      openPermissionSettings();
    } else {
      openAppSettings();
    }
  }

  if (!isAvailable) {
    return (
      <ErrorState
        title="Not available in Expo Go"
        message="Auto-detect needs the Expense Tracker app build. Open this screen there instead of in Expo Go."
      />
    );
  }

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={pullToRefresh} colors={[colors.primary]} />}
    >
      <DetectionHealthCard
        lines={detectionSetupLines(settings, supportsReminders)}
        lastMessageAt={lastMessageAt}
        alertsOn={settings.remindersEnabled && settings.remindersAllowed}
        onFix={handleFix}
        onAlertsChange={supportsReminders ? handleRemindersChange : null}
        onOpenAppInfo={openAppSettings}
      />

      {pendingCount > 0 ? (
        <Button
          label={`Review ${plural(pendingCount, 'waiting payment', 'waiting payments')} ›`}
          onPress={() => router.push('/review-payments')}
        />
      ) : null}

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
