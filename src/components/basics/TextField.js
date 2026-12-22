import { StyleSheet, TextInput } from 'react-native';
import { colors, radius, size, spacing, type } from '../../constants/theme';

/** The app's standard text box. Pass `error` to show a red border. */
export function TextField({ error, style, ...props }) {
  return (
    <TextInput
      placeholderTextColor={colors.textMuted}
      style={[styles.input, error && styles.inputError, style]}
      {...props}
    />
  );
}

const styles = StyleSheet.create({
  input: {
    minHeight: size.field,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.field,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    ...type.body,
  },
  inputError: { borderColor: colors.danger },
});
