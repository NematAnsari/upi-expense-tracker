// Reports > Month "Where it went" as bars. Each category:
// its icon in a circle tinted with its color, the name and amount, then a bar
// of its share of the month's spending with "34% · 6 expenses". Tap one to see
// its entries in History. The five biggest show first; "Show all 9 categories"
// opens the rest right there. Colors: the five biggest get the chart palette
// (checked for color-blind safety, the same as the split bar), the rest grey.

import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg from 'react-native-svg';
import { Amount } from '../basics/Amount';
import { Card } from '../basics/Card';
import { chartColors, chartOtherColor, colors, fontSize, opacity, radius, spacing, type } from '../../constants/theme';
import { tint } from '../../utils/colors';
import { formatINR, percentOf } from '../../utils/money';
import { plural } from '../../utils/text';
import { categoryDrawing } from '../icons/CategoryIcon';
import { Chevron } from '../icons/icons';

const ICON_CIRCLE = 36;

/** "34%", or "<1%" for a sliver, so the numbers read at a glance. */
export function shortPercent(percent) {
  return percent > 0 && percent < 1 ? '<1%' : `${Math.round(percent)}%`;
}

/**
 * The pieces of the Month card's split bar: the five biggest categories in
 * chartColors order, then everything else folded into one grey "Other categories".
 * categories: [{ categoryId, categoryName, totalPaise }] largest first.
 * Returns [{ key, name, totalPaise, percent, color, categoryId }].
 */
export function categorySlices(categories) {
  const total = categories.reduce((sum, category) => sum + category.totalPaise, 0);
  const top = categories.slice(0, chartColors.length).map((category, index) => ({
    key: String(category.categoryId),
    categoryId: category.categoryId,
    name: category.categoryName,
    totalPaise: category.totalPaise,
    percent: percentOf(category.totalPaise, total),
    color: chartColors[index],
  }));
  const restPaise = categories.slice(chartColors.length).reduce((sum, category) => sum + category.totalPaise, 0);
  if (restPaise > 0) {
    top.push({
      key: 'other',
      categoryId: null,
      name: 'Other categories',
      totalPaise: restPaise,
      percent: percentOf(restPaise, total),
      color: chartOtherColor,
    });
  }
  return top;
}

// How many categories show before "Show all".
const FIRST_COUNT = 5;

/**
 *  (🍔)  Food & Dining          ₹4,200.00  ›
 *        ▓▓▓▓▓▓▓░░░░░░░░░   34% · 6 expenses
 */
function CategoryBar({ category, color, percent, onPress }) {
  const share = shortPercent(percent);
  const count = plural(category.count, 'expense', 'expenses');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${category.categoryName}: ${formatINR(category.totalPaise)}, ${share}, ${count}. Show entries`}
      onPress={() => onPress(category.categoryId)}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <View style={[styles.icon, { backgroundColor: tint(color, 0.2) }]}>
        <Svg width={18} height={18} viewBox="0 0 24 24" accessible={false}>
          {categoryDrawing(category.categoryName)(colors.text)}
        </Svg>
      </View>
      <View style={styles.body}>
        <View style={styles.top}>
          <Text style={styles.name} numberOfLines={1}>
            {category.categoryName}
          </Text>
          <Amount paise={category.totalPaise} direction="debit" />
        </View>
        <View style={styles.bottom}>
          <View style={styles.track}>
            {category.totalPaise > 0 ? (
              <View style={[styles.fill, { width: `${Math.max(percent, 2)}%`, backgroundColor: color }]} />
            ) : null}
          </View>
          <Text style={styles.share}>{`${share} · ${count}`}</Text>
        </View>
      </View>
      <Chevron />
    </Pressable>
  );
}

/**
 * The "Where it went" card. categories: [{ categoryId, categoryName,
 * totalPaise, count }] largest first. totalPaise: the month's spending.
 * onOpen(categoryId): show its entries.
 */
export function CategoryBars({ categories, totalPaise, onOpen }) {
  const [showAll, setShowAll] = useState(false);
  const canFold = categories.length > FIRST_COUNT;
  const shown = canFold && !showAll ? categories.slice(0, FIRST_COUNT) : categories;
  return (
    <Card>
      {shown.map((category, index) => (
        <View key={category.categoryId} style={index > 0 && styles.divider}>
          <CategoryBar
            category={category}
            color={chartColors[index] ?? chartOtherColor}
            percent={percentOf(category.totalPaise, totalPaise)}
            onPress={onOpen}
          />
        </View>
      ))}
      {canFold ? (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: showAll }}
          onPress={() => setShowAll(!showAll)}
          style={({ pressed }) => [styles.more, pressed && styles.pressed]}
        >
          <Text style={styles.moreText}>{showAll ? 'Show fewer' : `Show all ${categories.length} categories`}</Text>
          <Chevron direction={showAll ? 'up' : 'down'} small color={colors.primary} />
        </Pressable>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: opacity.pressed },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
  icon: {
    width: ICON_CIRCLE,
    height: ICON_CIRCLE,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { flex: 1, gap: spacing.sm },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  name: { ...type.rowTitle, flexShrink: 1 },
  bottom: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  track: { flex: 1, height: 6, borderRadius: radius.pill, backgroundColor: colors.background, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radius.pill },
  share: { fontSize: fontSize.sm, fontWeight: '600', color: colors.text, fontVariant: ['tabular-nums'] },
  // "Show all 9 categories" under the list.
  more: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  moreText: { ...type.buttonSmall, color: colors.primary },
});
