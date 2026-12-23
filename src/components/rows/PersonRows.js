// The Given & Taken tab's person rows: one row per person with money open, and
// a short row per settled person. A list row keeps only what you need at a
// glance; the person page has every detail.

import { Pressable, StyleSheet, Text, View } from 'react-native';
import { amountColor, colors, fontSize, opacity, radius, size, spacing, type } from '../../constants/theme';
import { timelineText } from '../../domain/people';
import { formatINR, formatINRShort } from '../../utils/money';
import { initials } from '../../utils/text';
import { ICONS, OutlineIcon } from '../icons/icons';

// Each open side: the initials' colors, the amount's label and color, and what
// the money back button does (for screen readers). Amounts keep red for money out and green for money in.
const SIDES = {
  toReceive: {
    soft: colors.incomeSoft,
    color: colors.income,
    label: 'To receive',
    direction: 'credit',
    spokenAction: 'Record money received back',
  },
  toReturn: {
    soft: colors.expenseSoft,
    color: colors.expense,
    label: 'To return',
    direction: 'debit',
    spokenAction: 'Record money returned',
  },
};

/** The round initials ("RK"). */
function Initials({ name, soft, color }) {
  return (
    <View style={[styles.avatar, { backgroundColor: soft }]}>
      <Text style={[styles.avatarText, { color }]}>{initials(name, '?')}</Text>
    </View>
  );
}

/** "Open 4 days", or "Open since today" when it started today. */
function openText(timeline) {
  if (!timeline) {
    return null;
  }
  return timeline.duration === '0 days' ? 'Open since today' : `Open ${timeline.duration}`;
}

/**
 * One person with money still open:
 *   (RK) Rahul Kumar          To receive   (↩)
 *        Open 4 days          ₹57,000
 * Tap the row to open the person (every detail is there); the round ↩ button
 * records money back with the name and amount filled in (onMoneyBack).
 */
export function OpenPersonRow({ person, onPress, onMoneyBack }) {
  const side = SIDES[person.status];
  const open = openText(timelineText(person));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${person.person}, ${side.label} ${formatINR(person.amountPaise)}${open ? `, ${open}` : ''}`}
      accessibilityHint="Opens this person's page"
      onPress={() => onPress(person)}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <Initials name={person.person} soft={side.soft} color={side.color} />
      <View style={styles.main}>
        <Text style={styles.name} numberOfLines={1}>
          {person.person}
        </Text>
        {open ? <Text style={styles.muted}>{open}</Text> : null}
      </View>
      <View style={styles.left}>
        <Text style={styles.leftLabel}>{side.label}</Text>
        <Text
          style={[styles.leftAmount, { color: amountColor(side.direction) }]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.7}
        >
          {formatINRShort(person.amountPaise)}
        </Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${side.spokenAction} for ${person.person}`}
        onPress={() => onMoneyBack(person)}
        hitSlop={6}
        style={({ pressed }) => [styles.action, pressed && styles.pressed]}
      >
        <OutlineIcon draw={ICONS.back} color={colors.primary} size={size.icon} strokeWidth={2} />
      </Pressable>
    </Pressable>
  );
}

/** "Settled in 12 days", "Settled the same day", or "Fully settled" with no dates. */
function settledText(timeline) {
  if (!timeline) {
    return 'Fully settled';
  }
  return timeline.duration === '0 days' ? 'Settled the same day' : `Settled in ${timeline.duration}`;
}

/**
 * One fully settled person, kept short:
 *   (AM) Amit                ✓ Settled in 12 days
 * Tap to open the person.
 */
export function SettledPersonRow({ person, onPress }) {
  const text = settledText(timelineText(person));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${person.person}, ${text}`}
      accessibilityHint="Opens this person's page"
      onPress={() => onPress(person)}
      style={({ pressed }) => [styles.settledRow, pressed && styles.pressed]}
    >
      <Initials name={person.person} soft={colors.background} color={colors.textMuted} />
      <Text style={[styles.name, styles.settledName]} numberOfLines={1}>
        {person.person}
      </Text>
      <OutlineIcon draw={ICONS.tick} color={colors.primary} size={size.iconSmall} />
      <Text style={styles.settledText} numberOfLines={1}>
        {text}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: opacity.pressed },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: fontSize.sm, fontWeight: '700' },
  main: { flex: 1, gap: 2 },
  name: { ...type.rowTitle, flexShrink: 1 },
  muted: type.muted,
  // The round money back button at the end of the row.
  action: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primarySoft,
  },
  // The amount still open, with what it means above it.
  left: { alignItems: 'flex-end', gap: 2, maxWidth: '45%' },
  leftLabel: { fontSize: fontSize.xs, color: colors.textMuted },
  leftAmount: { fontSize: fontSize.lg, fontWeight: '800', fontVariant: ['tabular-nums'] },
  settledRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm },
  settledName: { flex: 1 },
  settledText: { ...type.muted, color: colors.primary },
});
