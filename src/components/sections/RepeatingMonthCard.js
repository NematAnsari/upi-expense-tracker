// The Expenses tab's "Repeating this month" card: each repeating entry with
// whether it was added, skipped, is due (Skip / Add) or comes later.

import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, fontSize, radius, spacing } from '../../constants/theme';
import { Card } from '../basics/Card';

/** The right side of a line: the done or skipped text, the two buttons, or when it is due. */
function RepeatingStatus({ row, onAdd, onSkip, onUnskip }) {
  if (row.status === 'added') {
    return <Text style={[styles.statusText, { color: colors.success }]}>{`✓ ${row.note}`}</Text>;
  }
  if (row.status === 'skipped') {
    // A Skip tapped by mistake can be taken back by tapping it.
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${row.entry.name} skipped this month. Undo to show it as due again`}
        onPress={() => onUnskip(row)}
        hitSlop={10}
        style={({ pressed }) => [styles.tapTarget, pressed && styles.pressed]}
      >
        <Text style={styles.muted}>
          {'Skipped · '}
          <Text style={styles.undo}>Undo</Text>
        </Text>
      </Pressable>
    );
  }
  if (row.status === 'due') {
    return (
      <View style={styles.statusButtons}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Skip ${row.entry.name} this month`}
          onPress={() => onSkip(row)}
          hitSlop={10}
          style={({ pressed }) => [styles.tapTarget, pressed && styles.pressed]}
        >
          <Text style={styles.skip}>Skip</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Add ${row.entry.name}`}
          onPress={() => onAdd(row)}
          hitSlop={10}
          style={({ pressed }) => [styles.tapTarget, styles.addButton, pressed && styles.pressed]}
        >
          <Text style={styles.addText}>Add</Text>
        </Pressable>
      </View>
    );
  }
  return <Text style={styles.muted}>{row.note}</Text>;
}

/**
 * rows: from repeatingMonthRows() in domain/repeating.js. summary: "1 of 3 added".
 * onAdd(row) opens the form filled in; onSkip(row) skips it this month; onUnskip(row) takes a Skip back.
 */
export function RepeatingMonthCard({ rows, summary, onAdd, onSkip, onUnskip }) {
  return (
    <Card>
      <View style={styles.rowBetween}>
        <Text style={styles.cardHeading}>Repeating this month</Text>
        <Text style={styles.muted}>{summary}</Text>
      </View>
      {rows.map((row, index) => (
        <View key={row.entry.id} style={[styles.repeatRow, index > 0 && styles.divider]}>
          <View style={styles.repeatText}>
            <Text style={styles.lineTitle}>{row.entry.name}</Text>
            <Text style={styles.muted}>{row.detail}</Text>
          </View>
          <RepeatingStatus row={row} onAdd={onAdd} onSkip={onSkip} onUnskip={onUnskip} />
        </View>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.85 },
  muted: { fontSize: fontSize.sm, color: colors.textMuted },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  cardHeading: { fontSize: fontSize.md, fontWeight: '700', color: colors.text, marginBottom: spacing.xs },
  lineTitle: { fontSize: fontSize.md, fontWeight: '600', color: colors.text, flexShrink: 1 },
  repeatRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
  repeatText: { flex: 1, gap: 2 },
  statusText: { fontSize: fontSize.sm, fontWeight: '600' },
  statusButtons: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  tapTarget: { minHeight: 40, justifyContent: 'center' },
  skip: { fontSize: fontSize.sm, color: colors.textMuted, fontWeight: '600' },
  undo: { color: colors.primary, fontWeight: '600' },
  addButton: { backgroundColor: colors.primary, paddingHorizontal: spacing.lg, borderRadius: radius.pill },
  addText: { fontSize: fontSize.sm, fontWeight: '700', color: colors.onPrimary },
});
