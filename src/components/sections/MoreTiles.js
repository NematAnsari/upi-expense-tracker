// The parts of the More tab.
//   ReviewCard: the mint card on top, with a Review now button while payments wait.
//   MoreTile: one white tile in the grid, with an icon, a name and a live line.

import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, fontSize, opacity, radius, shadow, size, spacing, type } from '../../constants/theme';
import { plural } from '../../utils/text';
import { Button } from '../basics/Button';
import { Chevron, ICONS, OutlineIcon } from '../icons/icons';
import { MINT_CARD } from './HeroCard';

/**
 * (✉) 3 payments to review          or  (✉) All caught up       ›
 *     Detected automatically               No payments waiting
 *     [ Review now ]
 */
export function ReviewCard({ pendingCount, onPress }) {
  const waiting = pendingCount > 0;
  const title = waiting ? `${plural(pendingCount, 'payment', 'payments')} to review` : 'All caught up';
  return (
    <View style={MINT_CARD}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={waiting ? `Review payments, ${pendingCount} waiting` : 'Review payments, all caught up'}
        onPress={onPress}
        style={({ pressed }) => [styles.reviewRow, pressed && styles.pressed]}
      >
        <View style={styles.whiteCircle}>
          <OutlineIcon draw={ICONS.envelope} color={colors.primary} size={size.iconLarge} />
        </View>
        <View style={styles.reviewText}>
          <Text style={styles.reviewTitle}>{title}</Text>
          <Text style={styles.reviewNote}>{waiting ? 'Detected automatically' : 'No payments waiting'}</Text>
        </View>
        {waiting ? null : <Chevron color={colors.primary} />}
      </Pressable>
      {waiting ? <Button label="Review now" onPress={onPress} style={styles.reviewButton} /> : null}
    </View>
  );
}

// The small icon before a green or amber live line.
const TONE_ICONS = { ok: ICONS.tick, warn: ICONS.warning };
const TONE_COLORS = { muted: colors.textMuted, ok: colors.success, warn: colors.warning };

/**
 * (icon)          ›
 * Shop accounts
 * ₹1,200 due
 * line: { text, tone } from domain/moreLines.js. disabled: greyed out, taps do nothing.
 */
export function MoreTile({ icon, title, line, onPress, disabled = false }) {
  const color = TONE_COLORS[line.tone];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${line.text}`}
      accessibilityState={{ disabled }}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [styles.tile, pressed && styles.pressed, disabled && styles.disabled]}
    >
      <View style={styles.tileTop}>
        <View style={styles.iconCircle}>
          <OutlineIcon draw={icon} color={colors.primary} size={size.iconLarge} />
        </View>
        <Chevron />
      </View>
      <Text style={styles.tileTitle} numberOfLines={1}>
        {title}
      </Text>
      <View style={styles.lineRow}>
        {TONE_ICONS[line.tone] ? (
          <OutlineIcon draw={TONE_ICONS[line.tone]} color={color} size={size.iconSmall} strokeWidth={2.2} />
        ) : null}
        <Text style={[styles.lineText, { color }]} numberOfLines={1}>
          {line.text}
        </Text>
      </View>
    </Pressable>
  );
}

const ICON_CIRCLE = 40;

const styles = StyleSheet.create({
  pressed: { opacity: opacity.pressed },
  disabled: { opacity: opacity.disabled },
  reviewRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  whiteCircle: {
    width: ICON_CIRCLE,
    height: ICON_CIRCLE,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  reviewText: { flex: 1, gap: 2 },
  reviewTitle: type.title,
  // Forest green, not grey: grey is too faint on mint.
  reviewNote: { fontSize: fontSize.sm, color: colors.primary },
  reviewButton: { marginTop: spacing.md },
  tile: {
    flex: 1,
    gap: spacing.xs,
    padding: spacing.lg,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
    ...shadow.card,
  },
  tileTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  iconCircle: {
    width: ICON_CIRCLE,
    height: ICON_CIRCLE,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primarySoft,
  },
  tileTitle: type.rowTitle,
  lineRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  lineText: { flexShrink: 1, fontSize: fontSize.sm, fontWeight: '500' },
});
