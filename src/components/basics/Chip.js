import { StyleSheet, Text, View } from 'react-native';
import { colors, fontSize, radius, size, spacing } from '../../constants/theme';
import { AnimatedPressable, usePressAnimation } from '../../hooks/usePressAnimation';

/**
 * A small rounded button used for choices and filters.
 * `accessory` is shown after the label (e.g. an <Amount />).
 */
export function Chip({ label, selected = false, onPress, onLongPress, accessory }) {
  const { animatedStyle, onPressIn, onPressOut } = usePressAnimation();
  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      onLongPress={onLongPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      hitSlop={4}
      style={[styles.chip, selected && styles.selected, animatedStyle]}
    >
      <View style={styles.content}>
        <Text style={[styles.text, selected && styles.selectedText]}>{label}</Text>
        {accessory}
      </View>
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
  content: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  text: { fontSize: fontSize.sm, color: colors.text },
  selectedText: { color: colors.onPrimary, fontWeight: '600' },
});
