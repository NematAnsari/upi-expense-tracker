import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, fontSize, radius, shadow, size, spacing } from '../../constants/theme';

/**
 * Tabs inside a screen, side by side ("Money given | Money taken").
 * options: [{ value, label }]. The selected one is white on a pale green track.
 */
export function SegmentedControl({ options, value, onChange }) {
  return (
    <View style={styles.track} accessibilityRole="tablist">
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={option.label}
            onPress={() => onChange(option.value)}
            style={[styles.segment, selected && styles.selected]}
          >
            <Text style={[styles.label, selected && styles.selectedLabel]} numberOfLines={1}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    padding: spacing.xs,
    gap: spacing.xs,
    borderRadius: radius.pill,
    backgroundColor: colors.primarySoft,
  },
  segment: {
    flex: 1,
    minHeight: size.controlSmall,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
    borderRadius: radius.pill,
  },
  selected: { backgroundColor: colors.surface, ...shadow.card },
  label: { fontSize: fontSize.md, fontWeight: '600', color: colors.textMuted },
  selectedLabel: { color: colors.text },
});
