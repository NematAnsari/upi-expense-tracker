import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, fontSize, radius, spacing } from '../../constants/theme';
import { OutlineIcon } from '../icons/icons';

/**
 * A plain tappable row: optional round icon, title, optional subtitle (text or
 * element), optional teal count badge and a chevron.
 *   (icon) Review payments            (3)  ›
 * icon: a drawing from ICONS; iconOff draws it grey instead of teal.
 * count: shown as a teal badge when above 0.
 */
export function ListRow({ title, subtitle, onPress, icon, iconOff = false, count = 0, accessibilityLabel }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      {icon ? (
        <View style={[styles.iconCircle, iconOff && styles.iconCircleOff]}>
          <OutlineIcon draw={icon} color={iconOff ? colors.textMuted : colors.primary} size={18} />
        </View>
      ) : null}
      <View style={styles.main}>
        <Text style={styles.title}>{title}</Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
      {count > 0 ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{count}</Text>
        </View>
      ) : null}
      <Text style={styles.chevron}>›</Text>
    </Pressable>
  );
}

// Width of the round icon, so a divider can start at the text.
export const LIST_ROW_ICON_SIZE = 36;

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 56,
    paddingVertical: spacing.md,
  },
  pressed: { opacity: 0.6 },
  iconCircle: {
    width: LIST_ROW_ICON_SIZE,
    height: LIST_ROW_ICON_SIZE,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primarySoft,
  },
  iconCircleOff: { backgroundColor: colors.background },
  main: { flex: 1, gap: 2 },
  title: { fontSize: fontSize.md, fontWeight: '600', color: colors.text },
  subtitle: { fontSize: fontSize.sm, color: colors.textMuted },
  badge: {
    minWidth: 24,
    height: 22,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
  },
  badgeText: { fontSize: fontSize.sm, fontWeight: '700', color: colors.onPrimary, fontVariant: ['tabular-nums'] },
  chevron: { fontSize: fontSize.lg, color: colors.textMuted },
});
