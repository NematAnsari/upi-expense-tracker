import { Pressable, StyleSheet, Text, View } from 'react-native';
import { opacity, spacing, type } from '../../constants/theme';
import { Chevron } from '../icons/icons';

/**
 * A plain tappable row: title, optional subtitle (text or element) and a chevron.
 *   Ramu Tea Stall
 *   ₹1,200.00 due                      ›
 */
export function ListRow({ title, subtitle, onPress }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <View style={styles.main}>
        <Text style={styles.title}>{title}</Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
      <Chevron />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 56,
    paddingVertical: spacing.md,
  },
  pressed: { opacity: opacity.pressed },
  main: { flex: 1, gap: 2 },
  title: type.rowTitle,
  subtitle: type.muted,
});
