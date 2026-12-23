// The dark green card at the top of the Expenses tab: the month's spent and
// received totals, today's totals, and the Add expense / Add income buttons.

import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Path } from 'react-native-svg';
import Animated from 'react-native-reanimated';
import { cardEnter } from '../../constants/motion';
import { colors, fontSize, opacity, radius, shadow, size, spacing, type } from '../../constants/theme';
import { formatINR } from '../../utils/money';
import { plural } from '../../utils/text';
import { ICONS, line, OutlineIcon } from '../icons/icons';

// Arrows: money out (up) and money in (down).
const ARROW_OUT = (c, w) => <Path d="M7 17L17 7M9 7h8v8" {...line(c, w)} />;
const ARROW_IN = (c, w) => <Path d="M17 7L7 17M15 17H7V9" {...line(c, w)} />;

// Readable on the dark card: a soft red for money out (the light green is money in).
const OUT_ON_DARK = '#F5A3A3';

/** A "+ label" button inside the card. filled: light green; otherwise an outline. */
function HeroButton({ label, spokenLabel, filled, onPress }) {
  const color = filled ? colors.dark : colors.onPrimary;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={spokenLabel}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        filled ? styles.buttonFilled : styles.buttonOutline,
        pressed && styles.pressed,
      ]}
    >
      <OutlineIcon draw={ICONS.plus} color={color} size={size.iconSmall} />
      <Text style={[styles.buttonText, { color }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

/** One half of the card: (↗) Spent, the amount, and today's line. */
function Half({ label, draw, color, totals, todayPaise }) {
  const todayText = todayPaise > 0 ? `Today ${formatINR(todayPaise)}` : 'Nothing today';
  return (
    <View
      style={styles.half}
      accessible
      accessibilityLabel={`${label} ${formatINR(totals.totalPaise)}${todayPaise != null ? `, ${todayText}` : ''}`}
    >
      <View style={styles.halfHead}>
        <View style={styles.arrow}>
          <OutlineIcon draw={draw} color={color} size={size.iconSmall} strokeWidth={2.4} />
        </View>
        <Text style={styles.halfLabel}>{label}</Text>
      </View>
      <Text style={styles.amount} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
        {formatINR(totals.totalPaise)}
      </Text>
      {todayPaise != null ? (
        <Text style={styles.today} numberOfLines={1}>
          {todayText}
        </Text>
      ) : null}
    </View>
  );
}

/**
 *  December 2026 · 24 entries
 *  (↗) Spent        │ (↙) Received
 *  ₹12,450.00       │ ₹30,000.00
 *  Today ₹200.00    │ Nothing today
 *  [ + Expense ]   [ + Income ]
 * title: the month ("December 2026"). spent / received: { totalPaise, count }.
 * todaySpent / todayReceived: today's totals in paise, or null for another month.
 */
export function HeroCard({ title, spent, received, todaySpent, todayReceived, onAddExpense, onAddIncome }) {
  const count = spent.count + received.count;
  return (
    <Animated.View entering={cardEnter} style={styles.card}>
      <Text style={styles.title}>
        {title}
        {count > 0 ? ` · ${plural(count, 'entry', 'entries')}` : ''}
      </Text>
      <View style={styles.halves}>
        <Half label="Spent" draw={ARROW_OUT} color={OUT_ON_DARK} totals={spent} todayPaise={todaySpent} />
        <View style={styles.split} />
        <Half
          label="Received"
          draw={ARROW_IN}
          color={colors.primaryOnDark}
          totals={received}
          todayPaise={todayReceived}
        />
      </View>
      <View style={styles.buttons}>
        <HeroButton label="Expense" spokenLabel="Add expense" filled onPress={onAddExpense} />
        <HeroButton label="Income" spokenLabel="Add income" onPress={onAddIncome} />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: opacity.pressed },
  card: {
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.card,
    backgroundColor: colors.dark,
    ...shadow.raised,
  },
  title: { ...type.muted, color: colors.primaryOnDark },
  halves: { flexDirection: 'row', alignItems: 'stretch', gap: spacing.md },
  split: { width: StyleSheet.hairlineWidth, backgroundColor: 'rgba(143, 212, 164, 0.35)' },
  half: { flex: 1, gap: spacing.xs },
  halfHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  arrow: {
    width: 22,
    height: 22,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  halfLabel: { ...type.buttonSmall, color: colors.onPrimary },
  amount: { fontSize: fontSize.xl, fontWeight: '700', color: colors.onPrimary },
  today: { fontSize: fontSize.xs, color: colors.primaryOnDark },
  buttons: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs },
  button: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    minHeight: size.controlSmall,
    borderRadius: radius.pill,
  },
  buttonFilled: { backgroundColor: colors.primaryOnDark },
  buttonOutline: { borderWidth: 1, borderColor: 'rgba(143, 212, 164, 0.5)' },
  buttonText: type.button,
});
