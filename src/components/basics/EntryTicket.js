// An entry drawn as a small torn receipt, for questions about one entry
// ("Delete this entry?" in AppDialog):
//
//   ┌──────────────────────────────┐   mint
//   │            (🛍)              │   the category icon
//   │          −₹555.00            │   big, red for money out, green for money in
//   │   Need Online payment nhi…   │   2 lines at most
//   ◖┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈◗   tear line with round notches
//   │ (📅 23 Dec 2026, 4:13 PM) (⚡ UPI) │
//   └╲╱╲╱╲╱╲╱╲╱╲╱╲╱╲╱╲╱╲╱╲╱╲╱╲╱╲╱┘   zigzag edge

import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { amountColor, colors, fontSize, radius, shadow, spacing, type } from '../../constants/theme';
import { activityTitle, paymentText } from '../../domain/entryTypes';
import { formatDateTime } from '../../utils/dates';
import { formatINR } from '../../utils/money';
import { categoryDrawing } from '../icons/CategoryIcon';
import { ICONS, METHOD_ICONS, OutlineIcon } from '../icons/icons';

// Android does not draw a dashed border on one side reliably, so the tear line is
// a row of short dashes; the ones that do not fit are cut off.
const DASHES = Array.from({ length: 48 }, (_, index) => index);

// The zigzag edge: 16 teeth across, stretched to the ticket's width.
const TEETH = 16;
const ZIGZAG = `M0 0 ${Array.from({ length: TEETH }, (_, index) => `L${index * 10 + 5} 8 L${index * 10 + 10} 0`).join(' ')} Z`;

/** A small white chip with an icon: the date, the payment mode. */
function Chip({ draw, text }) {
  return (
    <View style={styles.chip}>
      <OutlineIcon draw={draw} color={colors.textMuted} size={13} strokeWidth={2} />
      <Text style={styles.chipText} numberOfLines={1}>
        {text}
      </Text>
    </View>
  );
}

/** entry: a transaction (amountPaise, direction, merchant, purpose, categoryName, occurredAt, paymentMethod...). */
export function EntryTicket({ entry }) {
  const color = amountColor(entry.direction);
  const sign = entry.direction === 'credit' ? '+' : '−';
  // With a name ("Paid to Swiggy") the purpose is one more small line.
  const note = entry.merchant && entry.purpose ? entry.purpose : null;
  const paidWith = paymentText(entry);
  return (
    <View style={styles.wrap}>
      <View style={styles.ticket}>
        <View style={styles.head}>
          <View style={styles.icon}>
            <OutlineIcon draw={categoryDrawing(entry.categoryName)} color={color} size={24} strokeWidth={1.8} />
          </View>
          <Text style={[styles.amount, { color }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
            {sign}
            {formatINR(entry.amountPaise)}
          </Text>
          <Text style={styles.name} numberOfLines={2}>
            {activityTitle(entry) || 'Entry'}
          </Text>
          {note ? (
            <Text style={styles.note} numberOfLines={1}>
              {note}
            </Text>
          ) : null}
        </View>

        <View style={styles.tear}>
          <View style={[styles.notch, styles.notchLeft]} />
          <View style={styles.dashes}>
            {DASHES.map((dash) => (
              <View key={dash} style={styles.dash} />
            ))}
          </View>
          <View style={[styles.notch, styles.notchRight]} />
        </View>

        <View style={styles.chips}>
          <Chip draw={ICONS.date} text={formatDateTime(entry.occurredAt)} />
          {paidWith ? <Chip draw={METHOD_ICONS[entry.paymentMethod] ?? ICONS.card} text={paidWith} /> : null}
        </View>
      </View>
      <Svg width="100%" height={8} viewBox={`0 0 ${TEETH * 10} 8`} preserveAspectRatio="none" accessible={false}>
        <Path d={ZIGZAG} fill={colors.background} />
      </Svg>
    </View>
  );
}

const NOTCH = 18;

const styles = StyleSheet.create({
  wrap: { alignSelf: 'stretch', marginVertical: spacing.sm },
  ticket: {
    overflow: 'hidden',
    borderTopLeftRadius: radius.md + 2,
    borderTopRightRadius: radius.md + 2,
    backgroundColor: colors.background,
  },
  head: {
    alignItems: 'center',
    gap: spacing.xs,
    paddingTop: spacing.lg,
    paddingBottom: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  icon: {
    width: 52,
    height: 52,
    marginBottom: spacing.xs,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    ...shadow.card,
  },
  amount: { fontSize: fontSize.xxl, fontWeight: '800', letterSpacing: -0.5 },
  name: { ...type.rowTitle, textAlign: 'center' },
  note: { fontSize: fontSize.sm, color: colors.textMuted, textAlign: 'center' },
  tear: { height: NOTCH, justifyContent: 'center' },
  // Circles in the dialog's white, half outside the ticket, look like cut-outs.
  notch: {
    position: 'absolute',
    width: NOTCH,
    height: NOTCH,
    borderRadius: NOTCH / 2,
    backgroundColor: colors.surface,
  },
  notchLeft: { left: -NOTCH / 2 },
  notchRight: { right: -NOTCH / 2 },
  dashes: {
    flexDirection: 'row',
    gap: 4,
    overflow: 'hidden',
    marginHorizontal: NOTCH / 2 + spacing.xs,
  },
  dash: { width: 6, height: 1.5, borderRadius: 1, backgroundColor: colors.border },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingTop: spacing.md,
    paddingBottom: spacing.md + 2,
    paddingHorizontal: spacing.md,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    maxWidth: '100%',
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xs + 1,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
  },
  chipText: { flexShrink: 1, fontSize: fontSize.xs, fontWeight: '600', color: colors.text },
});
