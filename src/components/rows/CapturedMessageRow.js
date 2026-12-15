import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, fontSize, spacing } from '../../constants/theme';
import { formatDateTime } from '../../utils/dates';
import { formatINR } from '../../utils/money';
import { ICONS, OutlineIcon } from '../icons/icons';

const STATUS_LOOK = {
  pending: { label: 'Waiting', color: colors.primary, soft: colors.primarySoft, icon: ICONS.envelope },
  added: { label: 'Added', color: colors.success, soft: colors.incomeSoft, icon: ICONS.tick },
  ignored: { label: 'Ignored', color: colors.textMuted, soft: colors.background, icon: ICONS.more },
  duplicate: { label: 'Duplicate', color: colors.textMuted, soft: colors.background, icon: ICONS.oldest },
  unrecognized: { label: 'Not a payment', color: colors.warning, soft: colors.warningSoft, icon: ICONS.notes },
};

/** The name on the payment; "Money paid" when the bank gave none; a message's first line when it is not a payment. */
function rowTitle(item) {
  if (item.amountPaise && item.direction) {
    return item.counterparty || (item.direction === 'credit' ? 'Money received' : 'Money paid');
  }
  return item.title || String(item.rawText ?? '').split('\n')[0];
}

/**
 * A bank message that is not waiting any more, as one quiet line: a small
 * status icon, the name, "Added · 30 Nov, 11:20 AM", the amount and ›.
 * Tapping it opens its sheet.
 */
export function CapturedMessageRow({ item, first, onPress }) {
  const look = STATUS_LOOK[item.status] ?? STATUS_LOOK.unrecognized;
  const hasAmount = Boolean(item.amountPaise && item.direction);
  return (
    <Pressable
      onPress={() => onPress(item)}
      accessibilityRole="button"
      accessibilityHint="Shows the details and what you can do"
      style={({ pressed }) => [styles.row, !first && styles.divider, pressed && styles.pressed]}
    >
      <View style={[styles.icon, { backgroundColor: look.soft }]}>
        <OutlineIcon draw={look.icon} color={look.color} size={14} strokeWidth={2} />
      </View>
      <View style={styles.flex}>
        <Text style={styles.name} numberOfLines={1}>
          {rowTitle(item)}
        </Text>
        <Text style={[styles.status, { color: look.color }]} numberOfLines={1}>
          {`${look.label} · ${formatDateTime(item.postedAt)}`}
        </Text>
      </View>
      {hasAmount ? (
        <Text style={[styles.amount, { color: item.direction === 'credit' ? colors.income : colors.expense }]}>
          {formatINR(item.amountPaise)}
        </Text>
      ) : null}
      <Text style={styles.chevron}>›</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  pressed: { backgroundColor: colors.background },
  icon: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1, gap: 2 },
  name: { fontSize: fontSize.md, fontWeight: '600', color: colors.text },
  status: { fontSize: fontSize.sm },
  amount: { fontSize: fontSize.md, fontWeight: '600' },
  chevron: { fontSize: fontSize.lg, color: colors.textMuted },
});
