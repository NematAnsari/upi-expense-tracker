// A row of small equal pills to pick one (what a payment was on the Review
// cards: Spent, Gave, Paid back, Shop...). Equal widths, so 3 or 4 always line up.

import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, fontSize, opacity, radius, spacing } from '../../constants/theme';

/**
 * (Spent)(Gave)(Paid back)(Shop)
 * options: [{ value, label }]. The picked one is forest green.
 */
export function EqualPills({ options, value, onChange }) {
  return (
    <View style={styles.row} accessibilityRole="radiogroup">
      {options.map((option) => {
        const on = option.value === value;
        return (
          <Pressable
            key={option.value}
            onPress={() => onChange(option.value)}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            accessibilityLabel={option.label}
            hitSlop={4}
            style={({ pressed }) => [styles.pill, on && styles.pillOn, pressed && styles.pressed]}
          >
            <Text
              style={[styles.label, on && styles.labelOn]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.xs },
  pill: {
    flex: 1,
    minHeight: 34,
    paddingHorizontal: spacing.xs,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
  pillOn: { backgroundColor: colors.primary },
  pressed: { opacity: opacity.pressed },
  label: { fontSize: fontSize.sm, fontWeight: '600', color: colors.text },
  labelOn: { color: colors.onPrimary },
});
