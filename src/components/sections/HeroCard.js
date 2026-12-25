// The soft mint card at the top of a tab: a line on top, two totals side by
// side (money out and money in) with a small last line each, and two add
// buttons. Expenses: Spent / Received. Given & Taken: To receive / To return.
// Same brightness as the rest of the app: dark and forest green words (never
// grey, too faint on mint), red and green amounts, white circles.

import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { cardEnter } from '../../constants/motion';
import { amountColor, colors, fontSize, opacity, radius, shadow, size, spacing, type } from '../../constants/theme';
import { formatINR } from '../../utils/money';
import { ICONS, OutlineIcon } from '../icons/icons';

// Each half's arrow and the money color of its amount: red going out, green coming in.
const WAYS = {
  out: { draw: ICONS.arrowOut, color: amountColor('debit') },
  in: { draw: ICONS.arrowIn, color: amountColor('credit') },
};

// Thin green lines and edges on the mint card.
export const MINT_LINE = 'rgba(30, 107, 58, 0.18)';

/** The mint card itself (shared by the top cards on the tabs, the person page and Reports). */
export const MINT_CARD = {
  padding: spacing.lg,
  borderRadius: radius.card,
  borderWidth: 1,
  borderColor: MINT_LINE,
  backgroundColor: colors.primarySoft,
  ...shadow.card,
};

/** A "+ label" button inside the card. filled: forest green; otherwise white. disabled: greyed out. */
function HeroButton({ label, spokenLabel, filled, onPress, disabled = false }) {
  const color = filled ? colors.onPrimary : colors.primary;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={spokenLabel}
      accessibilityState={{ disabled }}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.button,
        filled ? styles.buttonFilled : styles.buttonOutline,
        (pressed || disabled) && styles.pressed,
      ]}
    >
      <OutlineIcon draw={ICONS.plus} color={color} size={size.iconSmall} />
      <Text style={[styles.buttonText, { color }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

/** The small round arrow on a white circle: money going out ('out') or coming in ('in'). */
export function WayArrow({ way }) {
  const { draw, color } = WAYS[way];
  return (
    <View style={styles.arrow}>
      <OutlineIcon draw={draw} color={color} size={size.iconSmall} strokeWidth={2.4} />
    </View>
  );
}

/** One half of the card: (↗) Spent, the amount, and its small last line (sub). */
function Half({ label, way, paise, sub }) {
  return (
    <View style={styles.half} accessible accessibilityLabel={`${label} ${formatINR(paise)}${sub ? `, ${sub}` : ''}`}>
      <View style={styles.halfHead}>
        <WayArrow way={way} />
        <Text style={styles.halfLabel}>{label}</Text>
      </View>
      <Text
        style={[styles.amount, { color: WAYS[way].color }]}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.6}
      >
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
 * sub being the small last line (left out: none). buttons: up to two
 * { label, spokenLabel, onPress, disabled }; the first one is filled. None: no
 * button row.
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
      {buttons?.length > 0 ? (
        <View style={styles.buttons}>
          {buttons.map((button, index) => (
            <HeroButton key={button.label} {...button} filled={index === 0} />
          ))}
        </View>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: opacity.pressed },
  card: { ...MINT_CARD, gap: spacing.md },
  title: { ...type.muted, fontWeight: '600', color: colors.primary },
  halves: { flexDirection: 'row', alignItems: 'stretch', gap: spacing.md },
  split: { width: StyleSheet.hairlineWidth, backgroundColor: MINT_LINE },
  half: { flex: 1, gap: spacing.xs },
  halfHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  arrow: {
    width: 22,
    height: 22,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  halfLabel: { ...type.buttonSmall, color: colors.text },
  amount: { fontSize: fontSize.xl, fontWeight: '700' },
  today: { fontSize: fontSize.xs, color: colors.primary },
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
  buttonFilled: { backgroundColor: colors.primary },
  buttonOutline: { borderWidth: 1, borderColor: MINT_LINE, backgroundColor: colors.surface },
  buttonText: type.button,
});
