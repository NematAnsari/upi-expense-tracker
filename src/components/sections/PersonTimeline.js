// The History card on a person's page: every entry as a timeline, oldest
// first like a passbook. A round arrow badge on one unbroken line; the type
// and amount, the date and what was left after it, then short labeled rows for
// the details that were filled in. Tap to edit, long-press to delete.

import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Amount } from '../basics/Amount';
import { Card } from '../basics/Card';
import { colors, fontSize, opacity, radius, size, spacing, type } from '../../constants/theme';
import { LOAN_TYPES, paymentText } from '../../domain/entryTypes';
import { leftText, remainingAfterEach } from '../../domain/people';
import { formatShortDate, formatTime } from '../../utils/dates';
import { formatINR } from '../../utils/money';
import { plural } from '../../utils/text';
import { ICONS, OutlineIcon } from '../icons/icons';

// The badge on the line: an arrow out on soft red for money out, an arrow in on soft green for money in.
const BADGES = {
  debit: { draw: ICONS.arrowOut, color: colors.expense, soft: colors.expenseSoft },
  credit: { draw: ICONS.arrowIn, color: colors.income, soft: colors.incomeSoft },
};

const BADGE_SIZE = 32;

/** The details that were filled in, as [label, value] rows. */
function detailRows(entry) {
  return [
    ['Purpose', entry.purpose?.trim()],
    ['Payment', paymentText(entry)],
    ['Ref no.', entry.reference?.trim()],
    ['Note', entry.notes?.trim()],
  ].filter(([, value]) => value);
}

/**
 *  (↗)  Gave                 −₹59,000.00
 *   │   31 Oct, 3:05 PM    ₹59,000.00 left
 *   │   Purpose   Rent deposit
 *   │   Payment   UPI · HDFC Savings
 *   │   Ref no.   4321 8765 0091
 *   │   Note      For the new flat
 * last: no line under the badge.
 */
function TimelineItem({ entry, leftPaise, last, onEdit, onDelete }) {
  const kind = LOAN_TYPES[entry.loanType];
  const badge = BADGES[entry.direction];
  const when = `${formatShortDate(entry.occurredAt)}, ${formatTime(entry.occurredAt)}`;
  const left = leftText(leftPaise);
  const settled = leftPaise === 0;
  const rows = detailRows(entry);
  const spoken = [
    when,
    kind.label,
    formatINR(entry.amountPaise),
    left,
    ...rows.map(([label, value]) => `${label}: ${value}`),
  ];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={spoken.join(', ')}
      accessibilityHint="Opens the entry to edit. Long press to delete."
      onPress={onEdit}
      onLongPress={onDelete}
      style={({ pressed }) => [styles.item, pressed && styles.pressed]}
    >
      <View style={styles.rail}>
        <View style={[styles.badge, { backgroundColor: badge.soft }]}>
          <OutlineIcon draw={badge.draw} color={badge.color} size={size.icon} strokeWidth={2.4} />
        </View>
        {last ? null : <View style={styles.line} />}
      </View>
      <View style={[styles.body, !last && styles.bodySpaced]}>
        <View style={styles.top}>
          <Text style={styles.what} numberOfLines={1}>
            {kind.short}
          </Text>
          <Amount paise={entry.amountPaise} direction={entry.direction} showSign />
        </View>
        <View style={styles.sub}>
          <Text style={styles.when} numberOfLines={1}>
            {when}
          </Text>
          {settled ? (
            <View style={styles.settled}>
              <OutlineIcon draw={ICONS.tick} color={colors.primary} size={size.iconSmall} />
              <Text style={styles.settledText}>{left}</Text>
            </View>
          ) : (
            <Text style={styles.left} numberOfLines={1}>
              {left}
            </Text>
          )}
        </View>
        {rows.length > 0 ? (
          <View style={styles.rows}>
            {rows.map(([label, value]) => (
              <View key={label} style={styles.row}>
                <Text style={styles.label}>{label}</Text>
                <Text style={styles.value}>{value}</Text>
              </View>
            ))}
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

/**
 * The History card. entries: one person's entries, newest first (as they are
 * loaded); shown oldest first. onEdit(entry), onDelete(entry).
 */
export function PersonTimeline({ entries, onEdit, onDelete }) {
  const remainingAfter = remainingAfterEach(entries);
  const items = [...entries].reverse();
  return (
    <Card title={`History · ${plural(entries.length, 'entry', 'entries')}`}>
      {items.map((entry, index) => (
        <TimelineItem
          key={entry.id}
          entry={entry}
          leftPaise={remainingAfter[entry.id]}
          last={index === items.length - 1}
          onEdit={() => onEdit(entry)}
          onDelete={() => onDelete(entry)}
        />
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: opacity.pressed },
  item: { flexDirection: 'row', gap: spacing.md },
  // The badge, and one unbroken line from it down to the next badge.
  rail: { width: BADGE_SIZE, alignItems: 'center' },
  badge: {
    width: BADGE_SIZE,
    height: BADGE_SIZE,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  line: { flex: 1, width: 2, backgroundColor: colors.border },
  body: { flex: 1 },
  bodySpaced: { paddingBottom: spacing.xl },
  // Type and amount, level with the badge.
  top: {
    minHeight: BADGE_SIZE,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  what: { ...type.rowTitle, fontWeight: '700', flexShrink: 1 },
  // Date and time on the left, what was left on the right, under the amount.
  sub: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  when: { ...type.muted, flexShrink: 1 },
  left: { fontSize: fontSize.sm, fontWeight: '600', color: colors.textMuted, fontVariant: ['tabular-nums'] },
  settled: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  settledText: { fontSize: fontSize.sm, fontWeight: '700', color: colors.primary },
  // Purpose, Payment, Ref no., Note: a fixed label column, the value wraps.
  rows: { gap: spacing.xs, marginTop: spacing.md },
  row: { flexDirection: 'row', gap: spacing.md },
  label: { ...type.muted, width: 64 },
  value: { flex: 1, fontSize: fontSize.sm, color: colors.text },
});
