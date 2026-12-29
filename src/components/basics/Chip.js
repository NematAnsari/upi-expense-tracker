import { StyleSheet, Text } from 'react-native';
import { colors, fontSize, radius, size, spacing } from '../../constants/theme';
import { AnimatedPressable, usePressAnimation } from '../../hooks/usePressAnimation';

/**
 * A small rounded button used for choices and filters. spokenLabel: what
 * screen readers hear instead of the label (for a label with "✕" in it).
 */
export function Chip({ label, spokenLabel, selected = false, onPress }) {
  const { animatedStyle, onPressIn, onPressOut } = usePressAnimation();
  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={spokenLabel}
      accessibilityState={{ selected }}
      onPress={onPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      hitSlop={4}
      style={[styles.chip, selected && styles.selected, animatedStyle]}
    >
      <Text style={[styles.text, selected && styles.selectedText]}>{label}</Text>
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  // White pill; forest green when selected.
  chip: {
    minHeight: size.chip,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    justifyContent: 'center',
  },
  selected: {
    borderColor: colors.primary,
    backgroundColor: colors.primary,
  },
  text: { fontSize: fontSize.sm, color: colors.text },
  selectedText: { color: colors.onPrimary, fontWeight: '600' },
});
