// One month on a shop account's statement, always open, like a passbook page:
//   NOVEMBER 2026                              ₹2,500.00 due
//   ┌ [From Oct ₹1,000] [Taken · 38 times ₹1,500] [Paid ₹0] ┐
// (the first month shows "Already due" instead of "From Oct"; a month paid
// ahead, only possible in old data, shows "₹200.00 paid ahead" in green).
// Drawn again only when its own month or entries change, so typing in the
// edit card above does not redraw years of months.
//   │ 4 Nov  XYZ Tea (3)                       −₹120.00 ▾   │
//   └────────────────────────────────────────────────────────┘

import { memo, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Amount } from '../basics/Amount';
import { TransactionListItem } from '../rows/TransactionListItem';
import { colors, radius, shadow, spacing, type } from '../../constants/theme';
import { groupRepeats } from '../../domain/repeats';
import { carriedLabel, dueText } from '../../domain/shopAccounts';
import { formatMonthLabel } from '../../utils/dates';
import { plural } from '../../utils/text';

/** One number of the month: a small label over the amount, on a pale tile. */
function MonthFigure({ label, paise, direction = 'debit' }) {
  return (
    <View style={styles.figure}>
      <Text style={styles.figureLabel} numberOfLines={1}>
        {label}
      </Text>
      <Amount paise={paise} direction={direction} />
    </View>
  );
}

/** "₹2,500.00 due" in red, "₹200.00 paid ahead" in green, or "Nothing due" in grey. */
function MonthDue({ paise }) {
  if (paise === 0) {
    return <Text style={styles.muted}>Nothing due</Text>;
  }
  return (
    <Text>
      <Amount paise={Math.abs(paise)} direction={paise > 0 ? 'debit' : 'credit'} size="sm" />
      <Text style={styles.muted}>{paise > 0 ? ' due' : ' paid ahead'}</Text>
    </Text>
  );
}

/** month: one month of getShopAccount's statement. entries: that month's entries, newest first. */
export const ShopMonthSection = memo(function ShopMonthSection({ month, entries, onEdit, onDelete }) {
  const monthLabel = formatMonthLabel(month.monthKey);
  const rows = useMemo(() => groupRepeats(entries), [entries]);
  return (
    <View style={styles.section}>
      <View
        style={styles.head}
        accessible
        accessibilityRole="header"
        accessibilityLabel={`${monthLabel}, ${dueText(month.duePaise)}`}
      >
        <Text style={styles.title}>{monthLabel}</Text>
        <MonthDue paise={month.duePaise} />
      </View>
      <View style={styles.card}>
        <View style={styles.figures}>
          {month.carriedInPaise > 0 ? <MonthFigure label={carriedLabel(month)} paise={month.carriedInPaise} /> : null}
          <MonthFigure label={`Taken · ${plural(month.count, 'time', 'times')}`} paise={month.purchasesPaise} />
          <MonthFigure label="Paid" paise={month.paidPaise} direction="credit" />
        </View>
        {rows.length > 0 ? (
          rows.map((group, index) => (
            <View key={group.key} style={index > 0 && styles.divider}>
              <TransactionListItem group={group} onEdit={onEdit} onDelete={onDelete} />
            </View>
          ))
        ) : (
          <Text style={styles.empty}>Nothing taken or paid this month.</Text>
        )}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  section: { gap: spacing.sm },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingHorizontal: spacing.xs,
  },
  title: { ...type.sectionLabel, textTransform: 'uppercase', letterSpacing: 0.5 },
  muted: type.muted,
  card: { backgroundColor: colors.surface, borderRadius: radius.card, padding: spacing.lg, ...shadow.card },
  figures: { flexDirection: 'row', gap: spacing.sm, paddingBottom: spacing.md },
  figure: { flex: 1, gap: 2, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.background },
  figureLabel: type.caption,
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  empty: { ...type.muted, paddingVertical: spacing.sm },
});
