// One row in the Type sheet of the add/edit form: an icon in a soft colored
// circle, the name, a short hint and a tick on the selected one.

import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Path } from 'react-native-svg';
import { colors, opacity, radius, size, spacing, type } from '../../constants/theme';
import { ICONS, line, OutlineIcon } from '../icons/icons';

// Arrows for money out (up) and money in (down).
const ARROW_OUT = (c, w) => <Path d="M7 17L17 7M9 7h8v8" {...line(c, w)} />;
const ARROW_IN = (c, w) => <Path d="M17 7L7 17M15 17H7V9" {...line(c, w)} />;

// Icon colors: red money out, green money in, blue-grey for a person.
const TONES = {
  out: { color: colors.expense, soft: colors.expenseSoft },
  in: { color: colors.income, soft: colors.incomeSoft },
  person: { color: colors.people, soft: colors.peopleSoft },
};

// The icon of each type (ACTIVITIES keys).
export const TYPE_ICONS = {
  paid: { draw: ARROW_OUT, ...TONES.out },
  gave: { draw: ICONS.people, ...TONES.person },
  returned: { draw: ICONS.people, ...TONES.person },
  received: { draw: ARROW_IN, ...TONES.in },
  took: { draw: ICONS.people, ...TONES.person },
  back: { draw: ICONS.people, ...TONES.person },
};

/**
 * A choice row: an icon in a soft colored circle, the name, a short hint, and a
 * ✓ on the selected one. icon: { draw, color, soft }.
 */
export function TypeRow({ icon, label, hint, selected, onPress }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={hint ? `${label}, ${hint}` : label}
      onPress={onPress}
      style={({ pressed }) => [styles.row, selected && styles.rowOn, pressed && styles.pressed]}
    >
      <View style={[styles.circle, { backgroundColor: icon.soft }]}>
        <OutlineIcon draw={icon.draw} color={icon.color} size={size.icon} strokeWidth={2} />
      </View>
      <View style={styles.texts}>
        <Text style={[styles.title, selected && styles.titleOn]}>{label}</Text>
        {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      </View>
      {selected ? <OutlineIcon draw={ICONS.tick} color={colors.primary} size={size.icon} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: opacity.pressed },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.md,
  },
  rowOn: { backgroundColor: colors.primarySoft },
  circle: { width: 36, height: 36, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  texts: { flex: 1, gap: 2 },
  title: type.rowTitle,
  titleOn: { color: colors.primary },
  hint: type.caption,
});
