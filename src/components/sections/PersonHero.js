// The soft mint card on top of a person's page: the name and status, the
// amount still open, a bar for how much came back, three labeled numbers, and
// one short line when money went both ways. Same look as the tabs' HeroCard:
// dark and forest green words, a red or green amount, white circles.

import { Fragment } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { cardEnter } from '../../constants/motion';
import { amountColor, colors, fontSize, opacity, radius, size, spacing, type } from '../../constants/theme';
import { personFigures, timelineText } from '../../domain/people';
import { formatINR, formatINRShort } from '../../utils/money';
import { initials } from '../../utils/text';
import { ICONS, OutlineIcon } from '../icons/icons';
import { MINT_CARD, MINT_LINE, WayArrow } from './HeroCard';

// Each open side: the label over the amount, its arrow (money coming in or
// going out) and the amount's money color.
const SIDES = {
  toReceive: { label: 'To receive', way: 'in', direction: 'credit' },
  toReturn: { label: 'To return', way: 'out', direction: 'debit' },
};

/** "Pending · since 31st Oct 2026", "Settled on 2nd Nov 2026", or the word alone with no dates. */
function statusText(settled, timeline) {
  if (!timeline) {
    return settled ? 'Settled' : 'Pending';
  }
  return settled ? `Settled on ${timeline.date}` : `Pending · since ${timeline.date}`;
}

/** The third number: how long it has been open, or how long it took. null with no dates. */
function timeNumber(settled, timeline) {
  if (!timeline) {
    return null;
  }
  const sameDay = timeline.duration === '0 days';
  return settled
    ? { label: 'Settled in', value: sameDay ? 'Same day' : timeline.duration }
    : { label: 'Open for', value: sameDay ? 'Today' : timeline.duration };
}

/** The % that came back, never 100% before all of it is back. */
function percentBack(share) {
  const percent = Math.round(share * 100);
  return share < 1 ? Math.min(percent, 99) : 100;
}

/**
 *  (RK) Rahul Kumar                       (✎)
 *       ⏱ Pending · since 31st Oct 2026
 *  (↙) To receive
 *  ₹57,000.00
 *  ▓▓░░░░░░░░░░░░░░░░░░░░  3% back
 *  Gave      │ Got back  │ Open for
 *  ₹59,000   │ ₹2,000    │ 4 days
 *  Also took ₹3,000
 * balance: one person from getPeopleBalances. onRename: the pencil.
 */
export function PersonHero({ balance, onRename }) {
  const settled = balance.status === 'settled';
  const side = SIDES[balance.status];
  const timeline = timelineText(balance);
  const { numbers, share, backWord, also } = personFigures(balance);
  const percent = percentBack(share);
  const cells = [
    ...numbers.map((number) => ({ label: number.label, value: formatINRShort(number.paise) })),
    timeNumber(settled, timeline),
  ].filter(Boolean);

  return (
    <Animated.View entering={cardEnter} style={styles.card}>
      <View style={styles.nameRow}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{initials(balance.person, '?')}</Text>
        </View>
        <View style={styles.nameBlock}>
          <Text style={styles.name} numberOfLines={2}>
            {balance.person}
          </Text>
          <View style={styles.status}>
            <OutlineIcon
              draw={settled ? ICONS.tick : ICONS.clock}
              color={colors.primary}
              size={size.iconSmall}
              strokeWidth={2}
            />
            <Text style={styles.statusText} numberOfLines={1}>
              {statusText(settled, timeline)}
            </Text>
          </View>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Rename"
          onPress={onRename}
          hitSlop={8}
          style={({ pressed }) => [styles.pencil, pressed && styles.pressed]}
        >
          <OutlineIcon draw={ICONS.pencil} color={colors.text} size={size.icon} strokeWidth={1.8} />
        </Pressable>
      </View>

      {settled ? (
        <Text style={[styles.amount, styles.allSettled]}>All settled</Text>
      ) : (
        <View style={styles.open} accessible accessibilityLabel={`${side.label} ${formatINR(balance.amountPaise)}`}>
          <View style={styles.sideHead}>
            <WayArrow way={side.way} />
            <Text style={styles.sideLabel}>{side.label}</Text>
          </View>
          <Text
            style={[styles.amount, { color: amountColor(side.direction) }]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.6}
          >
            {formatINR(balance.amountPaise)}
          </Text>
        </View>
      )}

      <View style={styles.barRow} accessible accessibilityLabel={`${percent}% ${backWord}`}>
        <View style={styles.track}>
          {/* A small sliver as soon as anything came back, so 0% and a little look different. */}
          {share > 0 ? <View style={[styles.fill, { width: `${Math.max(percent, 2)}%` }]} /> : null}
        </View>
        <Text style={styles.barText}>{`${percent}% ${backWord}`}</Text>
      </View>

      <View style={styles.numbers}>
        {cells.map((cell, index) => (
          <Fragment key={cell.label}>
            {index > 0 ? <View style={styles.split} /> : null}
            <View style={styles.number} accessible accessibilityLabel={`${cell.label} ${cell.value}`}>
              <Text style={styles.numberLabel} numberOfLines={1}>
                {cell.label}
              </Text>
              <Text style={styles.numberValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
                {cell.value}
              </Text>
            </View>
          </Fragment>
        ))}
      </View>

      {also ? <Text style={styles.also}>{also}</Text> : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: opacity.pressed },
  card: { ...MINT_CARD, gap: spacing.md },
  // Name, status and the pencil.
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  avatarText: { fontSize: fontSize.md, fontWeight: '700', color: colors.primary },
  nameBlock: { flex: 1, gap: 2 },
  name: type.title,
  status: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  statusText: { flexShrink: 1, fontSize: fontSize.sm, color: colors.primary },
  pencil: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  // The amount still open.
  open: { gap: spacing.xs },
  sideHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  sideLabel: { ...type.buttonSmall, color: colors.text },
  amount: { fontSize: fontSize.xxl, fontWeight: '800', fontVariant: ['tabular-nums'] },
  allSettled: { color: colors.primary },
  // How much came back.
  barRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  track: { flex: 1, height: 8, borderRadius: radius.pill, backgroundColor: colors.surface, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radius.pill, backgroundColor: colors.primary },
  barText: { fontSize: fontSize.xs, fontWeight: '700', color: colors.primary },
  // Three labeled numbers.
  numbers: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: MINT_LINE,
  },
  split: { width: StyleSheet.hairlineWidth, backgroundColor: MINT_LINE },
  number: { flex: 1, gap: 2 },
  numberLabel: { fontSize: fontSize.xs, color: colors.primary },
  numberValue: { fontSize: fontSize.md, fontWeight: '700', color: colors.text, fontVariant: ['tabular-nums'] },
  also: { fontSize: fontSize.xs, color: colors.primary },
});
