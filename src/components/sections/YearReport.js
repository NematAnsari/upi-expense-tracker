// Reports > Year: a year at a glance (design "Bars + list").
//   Card: "Spent in 2026", the year's total, 12 bars of each month's spending
//   (red; an empty month is a thin grey line) with month initials under them.
//   Then one line per month, newest first: spent, then received, given and
//   taken (the ₹0 ones left out), then the top category. Tapping a bar or a
//   line (with its ›) opens that month.

import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Amount } from '../basics/Amount';
import { Card } from '../basics/Card';
import { RoundArrow } from './MonthSelector';
import Animated from 'react-native-reanimated';
import { cardEnter } from '../../constants/motion';
import { colors, fontSize, opacity, radius, shadow, spacing, type } from '../../constants/theme';
import { Chevron } from '../icons/icons';
import { MONTH_NAMES, parseMonthKey } from '../../utils/dates';
import { formatINR } from '../../utils/money';

/** "January" for "2026-01". */
function monthName(monthKey) {
  return MONTH_NAMES[parseMonthKey(monthKey).month - 1];
}

function hasAnything(month) {
  return month.spentPaise + month.receivedPaise + month.givenPaise + month.takenPaise > 0;
}

/**
 * The year switcher, in the same style as the month selector:
 *   2026                      (‹) (›)
 * You cannot go past the current year.
 */
export function YearSelector({ year, currentYear, onChange }) {
  const atCurrentYear = year >= currentYear;
  return (
    <Animated.View entering={cardEnter} style={styles.selector}>
      <Text style={styles.selectorYear} accessibilityLiveRegion="polite">
        {year}
      </Text>
      <View style={styles.arrows}>
        <RoundArrow direction="left" label="Previous year" onPress={() => onChange(year - 1)} />
        <RoundArrow direction="right" label="Next year" disabled={atCurrentYear} onPress={() => onChange(year + 1)} />
      </View>
    </Animated.View>
  );
}

/** One bar; future months cannot be tapped. */
function Bar({ month, maxPaise, isFuture, onOpenMonth }) {
  const filled = month.spentPaise > 0 && maxPaise > 0;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${monthName(month.monthKey)}: ${formatINR(month.spentPaise)} spent. Open month`}
      accessibilityState={{ disabled: isFuture }}
      disabled={isFuture}
      onPress={() => onOpenMonth(month.monthKey)}
      style={({ pressed }) => [styles.chartColumn, pressed && styles.pressed]}
    >
      <View
        style={
          filled
            ? [styles.chartBar, { height: `${Math.max((month.spentPaise / maxPaise) * 100, 2)}%` }]
            : styles.emptyBar
        }
      />
    </Pressable>
  );
}

/** "Received ₹500.00 · Taken ₹200.00": the month's other totals, leaving out the ₹0 ones. */
function otherTotalsText(month) {
  return [
    ['Received', month.receivedPaise],
    ['Given', month.givenPaise],
    ['Taken', month.takenPaise],
  ]
    .filter(([, paise]) => paise > 0)
    .map(([label, paise]) => `${label} ${formatINR(paise)}`)
    .join(' · ');
}

/** One month line with a › to open it; "Nothing" in grey when the month has no entries at all. */
function MonthLine({ month, onOpenMonth }) {
  const name = monthName(month.monthKey);
  const otherTotals = otherTotalsText(month);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint="Opens this month"
      onPress={() => onOpenMonth(month.monthKey)}
      style={({ pressed }) => [styles.monthLine, styles.divider, pressed && styles.pressed]}
    >
      <View style={styles.monthText}>
        {hasAnything(month) ? (
          <>
            <View style={styles.rowBetween}>
              <Text style={styles.monthName}>{name}</Text>
              <Amount paise={month.spentPaise} direction="debit" />
            </View>
            {otherTotals ? <Text style={styles.muted}>{otherTotals}</Text> : null}
            {month.topCategoryName ? <Text style={styles.muted}>{`Most on ${month.topCategoryName}`}</Text> : null}
          </>
        ) : (
          <View style={styles.rowBetween}>
            <Text style={styles.monthName}>{name}</Text>
            <Text style={styles.muted}>Nothing</Text>
          </View>
        )}
      </View>
      <Chevron />
    </Pressable>
  );
}

/**
 * months: the 12 items from getYearTotals. thisMonthKey: the current month,
 * so months after it are left out of the list. onOpenMonth(monthKey).
 */
export function YearReport({ year, months, thisMonthKey, onOpenMonth }) {
  const totalPaise = months.reduce((sum, month) => sum + month.spentPaise, 0);
  const maxPaise = Math.max(...months.map((month) => month.spentPaise));
  // Newest first, without months that have not happened yet.
  const lines = months.filter((month) => month.monthKey <= thisMonthKey).reverse();
  return (
    <Card>
      <Text style={styles.muted}>{`Spent in ${year}`}</Text>
      <Amount paise={totalPaise} direction="debit" size="xl" />
      <View style={styles.chart}>
        {months.map((month) => (
          <Bar
            key={month.monthKey}
            month={month}
            maxPaise={maxPaise}
            isFuture={month.monthKey > thisMonthKey}
            onOpenMonth={onOpenMonth}
          />
        ))}
      </View>
      <View style={styles.chartLabels} accessible={false}>
        {months.map((month) => (
          <Text key={month.monthKey} style={styles.chartLabel}>
            {monthName(month.monthKey).slice(0, 1)}
          </Text>
        ))}
      </View>
      <View style={styles.lines}>
        {lines.map((month) => (
          <MonthLine key={month.monthKey} month={month} onOpenMonth={onOpenMonth} />
        ))}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  muted: type.muted,
  pressed: { opacity: opacity.pressed },
  // Year switcher, styled like the month selector.
  selector: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    ...shadow.card,
  },
  selectorYear: { flex: 1, fontSize: fontSize.lg, fontWeight: '600', color: colors.text },
  arrows: { flexDirection: 'row', gap: spacing.sm },
  // Bars.
  chart: { height: 120, flexDirection: 'row', alignItems: 'flex-end', gap: 4, marginTop: spacing.md },
  chartColumn: { flex: 1, height: '100%', justifyContent: 'flex-end' },
  chartBar: { backgroundColor: colors.expense, borderTopLeftRadius: 3, borderTopRightRadius: 3 },
  emptyBar: { height: 2, backgroundColor: colors.border },
  chartLabels: { flexDirection: 'row', gap: 4, marginTop: spacing.xs },
  chartLabel: { flex: 1, textAlign: 'center', ...type.caption },
  // Month lines.
  lines: { marginTop: spacing.md },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  monthLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm },
  monthText: { flex: 1, gap: 2 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  monthName: type.rowTitle,
});
