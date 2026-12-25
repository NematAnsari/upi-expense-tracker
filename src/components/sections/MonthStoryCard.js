// Reports > Month, the mint card read in one go. Plain
// words first ("You spent ₹12,450.00"), the change from last month, one bar
// split by category with the top three named, then Received and Saved (or
// Overspent) side by side.

import { StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { cardEnter } from '../../constants/motion';
import { colors, fontSize, radius, spacing, type } from '../../constants/theme';
import { formatMonthLabel } from '../../utils/dates';
import { formatINR } from '../../utils/money';
import { plural } from '../../utils/text';
import { categorySlices, shortPercent } from './CategoryBars';
import { MINT_CARD, MINT_LINE } from './HeroCard';
import { monthName } from './YearReport';

/** "▲ ₹500.00 more than November" in red, "▼ ... less" in forest green, or a plain note. */
function comparisonLine({ previousMonthKey, previousTotalPaise, changePaise }) {
  const month = monthName(previousMonthKey);
  if (previousTotalPaise === 0) {
    return { text: `Nothing spent in ${month} to compare`, color: colors.primary };
  }
  if (changePaise === 0) {
    return { text: `Same as ${month}`, color: colors.primary };
  }
  const more = changePaise > 0;
  return {
    text: `${more ? '▲' : '▼'} ${formatINR(Math.abs(changePaise))} ${more ? 'more' : 'less'} than ${month}`,
    color: more ? colors.expense : colors.primary,
  };
}

/**
 * One fact on the last line: a small label over its amount. Small green
 * amounts use forest green, which stays readable on mint.
 */
function Fact({ label, paise, color }) {
  return (
    <View style={styles.fact} accessible accessibilityLabel={`${label} ${formatINR(paise)}`}>
      <Text style={styles.factLabel}>{label}</Text>
      <Text style={[styles.factValue, { color }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
        {formatINR(paise)}
      </Text>
    </View>
  );
}

/**
 *  December 2026 · 24 expenses
 *  You spent
 *  ₹12,450.00
 *  ▲ ₹2,000.00 more than November
 *  ▇▇▇▇▇▇▇▅▅▅▅▃▃▃▂▂░░
 *  ● Food & Dining 34%  ● Travel 20%  ● Bills 15%
 *  Received          │ Saved
 *  ₹30,000.00        │ ₹17,550.00
 * report: from getMonthlyReport (monthKey, count, totalPaise, receivedPaise, categories, comparison).
 */
export function MonthStoryCard({ report }) {
  const comparison = comparisonLine(report.comparison);
  const slices = categorySlices(report.categories);
  const leftPaise = report.receivedPaise - report.totalPaise;
  const month = formatMonthLabel(report.monthKey);
  const title = report.count > 0 ? `${month} · ${plural(report.count, 'expense', 'expenses')}` : month;
  return (
    <Animated.View entering={cardEnter} style={styles.card}>
      <Text style={styles.title}>{title}</Text>

      <View accessible accessibilityLabel={`You spent ${formatINR(report.totalPaise)}. ${comparison.text}`}>
        <Text style={styles.lead}>You spent</Text>
        <Text style={styles.spent} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
          {formatINR(report.totalPaise)}
        </Text>
        <Text style={[styles.comparison, { color: comparison.color }]}>{comparison.text}</Text>
      </View>

      {slices.length > 0 ? (
        <View
          style={styles.split}
          accessible
          accessibilityLabel={`Most on ${slices
            .slice(0, 3)
            .map((slice) => `${slice.name} ${shortPercent(slice.percent)}`)
            .join(', ')}`}
        >
          {/* One bar, one piece per category, sized by its share. */}
          <View style={styles.splitBar}>
            {slices.map((slice) => (
              <View key={slice.key} style={{ flex: slice.totalPaise, backgroundColor: slice.color }} />
            ))}
          </View>
          <View style={styles.legend}>
            {slices.slice(0, 3).map((slice) => (
              <View key={slice.key} style={styles.legendItem}>
                <View style={[styles.dot, { backgroundColor: slice.color }]} />
                <Text style={styles.legendText} numberOfLines={1}>
                  {`${slice.name} ${shortPercent(slice.percent)}`}
                </Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}

      <View style={styles.facts}>
        <Fact label="Received" paise={report.receivedPaise} color={colors.primary} />
        <View style={styles.factSplit} />
        {leftPaise >= 0 ? (
          <Fact label="Saved" paise={leftPaise} color={colors.primary} />
        ) : (
          <Fact label="Overspent" paise={-leftPaise} color={colors.expense} />
        )}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: { ...MINT_CARD, gap: spacing.md },
  title: { ...type.muted, fontWeight: '600', color: colors.primary },
  lead: { fontSize: fontSize.md, color: colors.text },
  spent: { fontSize: fontSize.xxl, fontWeight: '800', color: colors.expense, fontVariant: ['tabular-nums'] },
  comparison: { fontSize: fontSize.sm, fontWeight: '600', marginTop: 2 },
  // The bar split by category, with white gaps between the pieces.
  split: { gap: spacing.sm },
  splitBar: {
    flexDirection: 'row',
    gap: 2,
    height: 12,
    borderRadius: radius.pill,
    overflow: 'hidden',
    backgroundColor: colors.surface,
  },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.md, rowGap: spacing.xs },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, maxWidth: '100%' },
  dot: { width: 10, height: 10, borderRadius: radius.pill },
  legendText: { flexShrink: 1, fontSize: fontSize.sm, color: colors.text },
  // Received and Saved, side by side.
  facts: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: MINT_LINE,
  },
  factSplit: { width: StyleSheet.hairlineWidth, backgroundColor: MINT_LINE },
  fact: { flex: 1, gap: 2 },
  factLabel: { fontSize: fontSize.sm, color: colors.primary },
  factValue: { fontSize: fontSize.lg, fontWeight: '700', fontVariant: ['tabular-nums'] },
});
