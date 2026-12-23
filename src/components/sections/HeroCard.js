// The dark green card at the top of a tab: a line on top, two totals side by
// side (money out and money in) with a small last line each, and two add
// buttons. Expenses: Spent / Received. Given & Taken: To receive / To return.

import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Path } from 'react-native-svg';
import Animated from 'react-native-reanimated';
import { cardEnter } from '../../constants/motion';
import { colors, fontSize, opacity, radius, shadow, size, spacing, type } from '../../constants/theme';
import { formatINR } from '../../utils/money';
import { ICONS, line, OutlineIcon } from '../icons/icons';

// Arrows: money out (up) and money in (down).
const ARROW_OUT = (c, w) => <Path d="M7 17L17 7M9 7h8v8" {...line(c, w)} />;
const ARROW_IN = (c, w) => <Path d="M17 7L7 17M15 17H7V9" {...line(c, w)} />;

// Readable on the dark card: a soft red for money out (the light green is money in).
const OUT_ON_DARK = '#F5A3A3';

// Each half's arrow and color: money going out or coming in.
const WAYS = {
  out: { draw: ARROW_OUT, color: OUT_ON_DARK },
  in: { draw: ARROW_IN, color: colors.primaryOnDark },
};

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

/** One half of the card: (↗) Spent, the amount, and its small last line (sub). */
function Half({ label, way, paise, sub }) {
  const { draw, color } = WAYS[way];
  return (
    <View style={styles.half} accessible accessibilityLabel={`${label} ${formatINR(paise)}${sub ? `, ${sub}` : ''}`}>
      <View style={styles.halfHead}>
        <View style={styles.arrow}>
          <OutlineIcon draw={draw} color={color} size={size.iconSmall} strokeWidth={2.4} />
        </View>
        <Text style={styles.halfLabel}>{label}</Text>
      </View>
      <Text style={styles.amount} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
        {formatINR(paise)}
      </Text>
      {sub ? (
        <Text style={styles.today} numberOfLines={1}>
          {sub}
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
 * title: the line on top. halves: two { label, way: 'out' | 'in', paise, sub },
 * sub being the small last line (left out: none). buttons: two
 * { label, spokenLabel, onPress }; the first one is filled.
 */
export function HeroCard({ title, halves, buttons }) {
  return (
    <Animated.View entering={cardEnter} style={styles.card}>
      <Text style={styles.title}>{title}</Text>
      <View style={styles.halves}>
        <Half {...halves[0]} />
        <View style={styles.split} />
        <Half {...halves[1]} />
      </View>
      <View style={styles.buttons}>
        {buttons.map((button, index) => (
          <HeroButton key={button.label} {...button} filled={index === 0} />
        ))}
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
