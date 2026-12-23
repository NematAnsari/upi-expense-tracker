// The Expenses tab's to-do reminders as one slim row of pills: payments to
// review, bank messages that stopped, expenses with no purpose, a backup due.

import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, opacity, radius, shadow, size, spacing, type } from '../../constants/theme';
import { SideScrollRow } from '../basics/SideScrollRow';
import { ICONS, OutlineIcon } from '../icons/icons';

const TODO_ICONS = {
  review: ICONS.envelope,
  purpose: ICONS.pencil,
  detection: ICONS.bell,
  backup: ICONS.download,
};

/**
 * (✉ 3 to review) (✎ 2 need a purpose) (🔔 No SMS for 5 days) (⤓ Backup due)
 * Review is green, the rest amber. Scrolls sideways when they do not fit;
 * nothing shows when there is nothing to do.
 * items: [{ key, icon: 'review' | 'detection' | 'purpose' | 'backup', text, message, onPress }].
 */
export function TodoPills({ items }) {
  if (items.length === 0) {
    return null;
  }
  return (
    <SideScrollRow style={styles.row}>
      {items.map((item) => {
        const review = item.icon === 'review';
        return (
          <Pressable
            key={item.key}
            accessibilityRole="button"
            accessibilityLabel={item.message}
            onPress={item.onPress}
            style={({ pressed }) => [styles.pill, pressed && styles.pressed]}
          >
            <View style={[styles.icon, review ? styles.iconReview : styles.iconAmber]}>
              <OutlineIcon
                draw={TODO_ICONS[item.icon]}
                color={review ? colors.primary : colors.warning}
                size={size.iconSmall}
                strokeWidth={1.9}
              />
            </View>
            <Text style={styles.text} numberOfLines={1}>
              {item.text}
            </Text>
          </Pressable>
        );
      })}
    </SideScrollRow>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: opacity.pressed },
  // Room for the pills' soft shadow.
  row: { gap: spacing.sm, paddingVertical: spacing.xs, paddingHorizontal: 2 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: size.chip,
    paddingLeft: spacing.xs,
    paddingRight: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    ...shadow.card,
  },
  icon: { width: 26, height: 26, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  iconReview: { backgroundColor: colors.primarySoft },
  iconAmber: { backgroundColor: colors.warningSoft },
  text: { ...type.buttonSmall, color: colors.text },
});
