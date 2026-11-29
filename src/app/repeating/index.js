// Repeating entries: fixed monthly expenses such as rent, a phone recharge or
// a subscription. Tap one to change it; "+ Add a repeating entry" adds one.
// Each month they show on the Expenses tab with Add and Skip.

import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Amount } from '../../components/basics/Amount';
import { Card } from '../../components/basics/Card';
import { ErrorState, LoadingState } from '../../components/basics/ScreenStates';
import { colors, fontSize, spacing } from '../../constants/theme';
import { listRepeatingEntries } from '../../db/repeating';
import { repeatingWhenText } from '../../domain/repeating';
import { useFocusQuery } from '../../hooks/useFocusQuery';

export default function RepeatingEntriesScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const loader = useCallback(() => listRepeatingEntries(db), [db]);
  const { data: entries, error, reload } = useFocusQuery(loader);

  const openEntry = (id) => router.push({ pathname: '/repeating/[id]', params: { id } });

  if (error) {
    return <ErrorState onRetry={reload} />;
  }
  if (!entries) {
    return <LoadingState />;
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.muted}>
        Rent, a phone recharge, subscriptions: money paid every month. Each shows on the Expenses tab on its day, ready
        to add.
      </Text>
      <Card>
        {entries.map((entry, index) => (
          <Pressable
            key={entry.id}
            accessibilityRole="button"
            accessibilityLabel={`${entry.name}, ${repeatingWhenText(entry.dayOfMonth)}. Edit`}
            onPress={() => openEntry(entry.id)}
            style={({ pressed }) => [styles.repeatRow, index > 0 && styles.divider, pressed && styles.pressed]}
          >
            <View style={styles.repeatText}>
              <Text style={styles.lineTitle}>{entry.name}</Text>
              <Text style={styles.muted}>{repeatingWhenText(entry.dayOfMonth)}</Text>
            </View>
            <Amount paise={entry.amountPaise} direction="debit" />
          </Pressable>
        ))}
        <Pressable
          accessibilityRole="button"
          onPress={() => openEntry('new')}
          hitSlop={8}
          style={({ pressed }) => pressed && styles.pressed}
        >
          <Text style={[styles.link, entries.length === 0 && styles.linkAlone]}>+ Add a repeating entry</Text>
        </Pressable>
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xl },
  pressed: { opacity: 0.6 },
  muted: { fontSize: fontSize.sm, color: colors.textMuted },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  lineTitle: { fontSize: fontSize.md, fontWeight: '600', color: colors.text, flexShrink: 1 },
  link: { fontSize: fontSize.sm, fontWeight: '600', color: colors.primary, textAlign: 'center', marginTop: spacing.md },
  linkAlone: { marginTop: 0 },
  repeatRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
  repeatText: { flex: 1, gap: 2 },
});
