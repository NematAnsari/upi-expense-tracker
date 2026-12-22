import { ActivityIndicator, StyleSheet, Text } from 'react-native';
import { colors, opacity, radius, shadow, size, spacing, type } from '../../constants/theme';
import { AnimatedPressable, usePressAnimation } from '../../hooks/usePressAnimation';

/** variant: 'primary' | 'secondary' | 'danger' */
export function Button({ label, onPress, variant = 'primary', disabled = false, loading = false, style }) {
  const isDisabled = disabled || loading;
  const variantStyle = styles[variant];
  const textStyle = styles[`${variant}Text`];
  const { animatedStyle, onPressIn, onPressOut } = usePressAnimation({
    dimmed: isDisabled,
    pressedOpacity: opacity.pressedFilled,
  });

  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      onPress={onPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      disabled={isDisabled}
      style={[styles.base, variantStyle, style, animatedStyle]}
    >
      {loading ? (
        <ActivityIndicator color={variant === 'primary' ? colors.onPrimary : colors.primary} />
      ) : (
        <Text style={[styles.text, textStyle]}>{label}</Text>
      )}
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: size.control,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primary: { backgroundColor: colors.primary },
  // A quiet white pill with a thin edge and soft shadow: reads on a white card and on the mint background.
  secondary: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, ...shadow.card },
  danger: { backgroundColor: colors.dangerSoft },
  text: type.button,
  primaryText: { color: colors.onPrimary },
  secondaryText: { color: colors.text },
  dangerText: { color: colors.danger },
});
