// The buttons under the person's dark card. One big
// button for money coming back (or being paid back) with the amount filled in,
// then small pills: Remind (only when you are to receive), Gave more, Took more.

import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, opacity, radius, shadow, size, spacing, type } from '../../constants/theme';
import { formatINR, formatINRShort } from '../../utils/money';
import { ICONS, OutlineIcon } from '../icons/icons';

// The big button for each open side, and what it does (for screen readers).
const MONEY_BACK = {
  toReceive: { label: 'Got back', spoken: 'Record money received back' },
  toReturn: { label: 'Paid back', spoken: 'Record money returned' },
};

/** A small white pill with an icon. */
function Pill({ label, draw, spokenLabel, onPress }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={spokenLabel}
      onPress={onPress}
      style={({ pressed }) => [styles.pill, pressed && styles.pressed]}
    >
      <OutlineIcon draw={draw} color={colors.primary} size={size.iconSmall} strokeWidth={2} />
      <Text style={styles.pillText} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

/**
 *  [        ↩ Got back ₹57,000          ]
 *  ( ✉ Remind ) ( + Gave more ) ( + Took more )
 * A settled person has no big button, and the pills say Gave money / Took money.
 * onMoneyBack: the big button. onRemind: share a reminder. onNewEntry(loanType): add an entry.
 */
export function PersonActions({ balance, onMoneyBack, onRemind, onNewEntry }) {
  const moneyBack = MONEY_BACK[balance.status];
  const settled = balance.status === 'settled';
  const name = balance.person;
  const pills = [
    balance.status === 'toReceive'
      ? { key: 'remind', label: 'Remind', draw: ICONS.envelope, spoken: `Send ${name} a reminder`, onPress: onRemind }
      : null,
    {
      key: 'gave',
      label: settled ? 'Gave money' : 'Gave more',
      draw: ICONS.plus,
      spoken: `Record money given to ${name}`,
      onPress: () => onNewEntry('lent'),
    },
    {
      key: 'took',
      label: settled ? 'Took money' : 'Took more',
      draw: ICONS.plus,
      spoken: `Record money taken from ${name}`,
      onPress: () => onNewEntry('borrowed'),
    },
  ].filter(Boolean);

  return (
    <View style={styles.actions}>
      {moneyBack ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${moneyBack.spoken} for ${name}, ${formatINR(balance.amountPaise)}`}
          onPress={onMoneyBack}
          style={({ pressed }) => [styles.main, pressed && styles.mainPressed]}
        >
          <OutlineIcon draw={ICONS.back} color={colors.onPrimary} size={size.icon} strokeWidth={2} />
          <Text style={styles.mainText} numberOfLines={1}>
            {`${moneyBack.label} ${formatINRShort(balance.amountPaise)}`}
          </Text>
        </Pressable>
      ) : null}
      <View style={styles.pills}>
        {pills.map((pill) => (
          <Pill key={pill.key} label={pill.label} draw={pill.draw} spokenLabel={pill.spoken} onPress={pill.onPress} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: opacity.pressed },
  actions: { gap: spacing.sm },
  main: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    minHeight: size.control,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
    ...shadow.raised,
  },
  mainPressed: { opacity: opacity.pressedFilled },
  mainText: { ...type.button, color: colors.onPrimary },
  pills: { flexDirection: 'row', gap: spacing.sm },
  pill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    minHeight: size.controlSmall,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    ...shadow.card,
  },
  pillText: { ...type.buttonSmall, color: colors.primary },
});
