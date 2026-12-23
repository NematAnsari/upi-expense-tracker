import { Pressable, StyleSheet, Text } from 'react-native';
import { colors, opacity, radius, size, spacing, type } from '../../constants/theme';
import { ICONS, OutlineIcon } from '../icons/icons';

/** History's "Filters" button that opens the Filters sheet; green with a count while filters are on. */
export function FilterButton({ count = 0, onPress }) {
  const on = count > 0;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={on ? `Filters, ${count} on` : 'Filters'}
      onPress={onPress}
      style={({ pressed }) => [styles.button, on && styles.buttonOn, pressed && styles.pressed]}
    >
      <OutlineIcon draw={ICONS.filter} color={on ? colors.primary : colors.textMuted} />
      <Text style={[styles.buttonText, on && styles.buttonTextOn]}>{on ? `Filters (${count})` : 'Filters'}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: opacity.pressed },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: size.controlSmall,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  buttonOn: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  buttonText: { ...type.buttonSmall, color: colors.text },
  buttonTextOn: { color: colors.primary },
});
