import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, fontSize, opacity, spacing } from '../../constants/theme';
import { OutlineIcon } from '../icons/icons';

/**
 * One choice in a bottom sheet menu: an outline icon and a label. danger
 * draws it red (Delete). turnIcon turns the icon 45 degrees, so a plus reads as a cross.
 */
export function MenuLine({ icon, label, danger = false, turnIcon = false, onPress }) {
  const color = danger ? colors.danger : colors.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.line, pressed && styles.pressed]}
    >
      <View style={turnIcon && styles.turned}>
        <OutlineIcon draw={icon} color={color} size={18} />
      </View>
      <Text style={[styles.text, { color }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
  pressed: { opacity: opacity.pressed },
  turned: { transform: [{ rotate: '45deg' }] },
  text: { flex: 1, fontSize: fontSize.md },
});
