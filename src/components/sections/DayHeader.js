// The title over one day of a list, with that day's spending and income
// (Expenses list, History, Review payments).

import { StyleSheet, Text, View } from 'react-native';
import { colors, fontSize, spacing, type } from '../../constants/theme';
import { dayTotals } from '../../domain/dayGroups';
import { formatINR } from '../../utils/money';

/**
 * "TODAY                −₹450.00  +₹1,000.00"
 * title: "Today", "Yesterday" or a date. rows: the day's entries or payments
 * (amountPaise or totalPaise, with direction). Counted like Spent and Received
 * (see dayTotals). A total of 0 is left out.
 */
export function DayHeader({ title, rows }) {
  const { outPaise, inPaise } = dayTotals(rows);
  return (
    <View style={styles.header}>
      <Text style={styles.title}>{title}</Text>
      <View style={styles.totals}>
        {outPaise > 0 ? <Text style={styles.out}>−{formatINR(outPaise)}</Text> : null}
        {inPaise > 0 ? <Text style={styles.in}>+{formatINR(inPaise)}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingTop: spacing.lg,
    paddingBottom: spacing.sm,
    paddingHorizontal: spacing.xs,
  },
  title: { ...type.sectionLabel, textTransform: 'uppercase', letterSpacing: 0.5 },
  totals: { flexDirection: 'row', gap: spacing.sm },
  out: { fontSize: fontSize.sm, fontWeight: '600', color: colors.expense },
  in: { fontSize: fontSize.sm, fontWeight: '600', color: colors.income },
});
