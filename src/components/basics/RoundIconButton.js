import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, fontSize, opacity, radius } from '../../constants/theme';
import { OutlineIcon } from '../icons/icons';

/**
 * A round white icon button, used next to a row of chips (Search, Filters).
 * on: green; count: a small green badge on its corner (0 or left out: none).
 * spokenLabel: what screen readers hear.
 */
export function RoundIconButton({ draw, spokenLabel, on = false, count = 0, onPress }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={spokenLabel}
      onPress={onPress}
      // 40 wide on screen, 48 to the finger.
      hitSlop={4}
      style={({ pressed }) => [styles.button, on && styles.buttonOn, pressed && styles.pressed]}
    >
      <OutlineIcon draw={draw} color={on ? colors.primary : colors.text} size={18} strokeWidth={1.9} />
      {count > 0 ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{count}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: opacity.pressed },
  button: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  buttonOn: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  badge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
  },
  badgeText: { fontSize: fontSize.xs, fontWeight: '700', color: colors.onPrimary },
});
