// Reminders: one switch for the "Return by" notifications, shown at 9 AM the
// day before and on the day money is to be received or returned. On by
// default; it only works once the phone allows the app to show notifications.

import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { Card } from '../components/basics/Card';
import { ErrorState } from '../components/basics/ScreenStates';
import { colors, fontSize, spacing } from '../constants/theme';
import { getReturnRemindersOn, setReturnRemindersOn } from '../db/phoneSettings';
import { useFocusQuery } from '../hooks/useFocusQuery';
import { askReminderPermission, remindersAllowed, syncReturnReminders } from '../services/returnReminders';
import { showError, showMessage } from '../utils/notify';

export default function RemindersScreen() {
  const db = useSQLiteContext();
  const [busy, setBusy] = useState(false);

  // Read again on focus, in case notifications were allowed or blocked in phone Settings.
  const loader = useCallback(async () => {
    const [on, allowed] = await Promise.all([getReturnRemindersOn(db), remindersAllowed()]);
    return { on, allowed };
  }, [db]);
  const { data, error, reload } = useFocusQuery(loader);
  // Shown as off until the phone allows notifications, as nothing would appear.
  const enabled = Boolean(data?.on && data?.allowed);

  async function toggle(on) {
    setBusy(true);
    try {
      if (on && !(await askReminderPermission())) {
        await setReturnRemindersOn(db, false);
        showMessage('Notifications are blocked. Allow them for this app in phone Settings.');
      } else {
        await setReturnRemindersOn(db, on);
        showMessage(on ? 'Reminders are on' : 'Reminders are off');
      }
      await syncReturnReminders(db);
    } catch (changeError) {
      showError('Could not change reminders', changeError);
    } finally {
      setBusy(false);
      reload();
    }
  }

  if (error) {
    return <ErrorState onRetry={reload} />;
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Card>
        <View style={styles.line}>
          <View style={styles.flex}>
            <Text style={styles.label}>Return by reminders</Text>
            <Text style={styles.note}>
              A reminder at 9 AM the day before and on the day money is to be received or returned.
            </Text>
          </View>
          <Switch
            value={enabled}
            onValueChange={toggle}
            disabled={busy || !data}
            trackColor={{ true: colors.primary }}
            accessibilityLabel="Return by reminders"
          />
        </View>
      </Card>
      {data?.on && !data.allowed ? (
        <Text style={styles.note}>Notifications are not allowed yet. Turn the switch on to allow them.</Text>
      ) : null}
      <Text style={styles.note}>Tap a reminder to open that person&apos;s page.</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, gap: spacing.lg },
  flex: { flex: 1 },
  line: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  label: { fontSize: fontSize.md, fontWeight: '600', color: colors.text },
  note: { fontSize: fontSize.sm, color: colors.textMuted },
});
