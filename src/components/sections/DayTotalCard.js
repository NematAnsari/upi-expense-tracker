// Reports > Days, the mint card: "Spent in December ·
// 24 expenses" and the amount, then three quick facts side by side: the
// average per day, the biggest day, and the days with nothing (so far).

import { StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { Amount } from '../basics/Amount';
import { cardEnter } from '../../constants/motion';
import { colors, fontSize, spacing, type } from '../../constants/theme';
import { quickFacts } from '../../domain/dayStats';
import { formatWeekdayDate } from '../../utils/dates';
import { formatINRShort } from '../../utils/money';
import { plural } from '../../utils/text';
import { DAY_KINDS, entriesText, kindTotal } from './HeatCalendar';
import { MINT_CARD, MINT_LINE } from './HeroCard';
import { monthName } from './YearReport';

// The third fact's label: days with nothing of the picked kind.
const EMPTY_LABELS = { spent: 'No-spend', received: 'No money in', given: 'None given', taken: 'None taken' };

/** A small label, its value, and a short note under it. */
function Fact({ label, value, note }) {
  return (
    <View style={styles.fact} accessible accessibilityLabel={`${label}: ${value}, ${note}`}>
      <Text style={styles.factLabel} numberOfLines={1}>
        {label}
      </Text>
      <Text style={styles.factValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
        {value}
      </Text>
      <Text style={styles.factNote} numberOfLines={1}>
        {note}
      </Text>
    </View>
  );
}

/**
 *  Spent in December · 24 expenses
 *  ₹12,450.00
 *  Per day        │ Biggest day   │ No-spend
 *  ₹520           │ ₹3,200        │ 8 days
 *  over 24 days   │ Sat, 12 Dec   │ of 24
 * days: from getDailyTotals. kind: spent, received, given or taken.
 * monthKey: the month shown. todayStart: the start of today (days after it are not counted).
 */
export function DayTotalCard({ days, kind, monthKey, todayStart }) {
  const total = kindTotal(days, kind);
  const facts = quickFacts(days, kind, todayStart);
  const title = `${DAY_KINDS[kind].label} in ${monthName(monthKey)} · ${entriesText(total, kind)}`;
  return (
    <Animated.View entering={cardEnter} style={styles.card}>
      <Text style={styles.title}>{title}</Text>
      <Amount paise={total.paise} direction={DAY_KINDS[kind].direction} size="xl" />
      {facts.biggest ? (
        <View style={styles.facts}>
          <Fact
            label="Per day"
            value={formatINRShort(facts.perDayPaise)}
            note={`over ${plural(facts.dayCount, 'day', 'days')}`}
          />
          <View style={styles.split} />
          <Fact
            label="Biggest day"
            value={formatINRShort(facts.biggest.paise)}
            note={formatWeekdayDate(facts.biggest.startMs)}
          />
          <View style={styles.split} />
          <Fact
            label={EMPTY_LABELS[kind]}
            value={plural(facts.emptyDays, 'day', 'days')}
            note={`of ${facts.dayCount}`}
          />
        </View>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: { ...MINT_CARD, gap: spacing.xs },
  title: { ...type.muted, fontWeight: '600', color: colors.primary },
  facts: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: spacing.md,
    marginTop: spacing.sm,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: MINT_LINE,
  },
  split: { width: StyleSheet.hairlineWidth, backgroundColor: MINT_LINE },
  fact: { flex: 1, gap: 2 },
  factLabel: { fontSize: fontSize.sm, color: colors.primary },
  factValue: { fontSize: fontSize.lg, fontWeight: '700', color: colors.text, fontVariant: ['tabular-nums'] },
  factNote: { fontSize: fontSize.xs, color: colors.text },
});
