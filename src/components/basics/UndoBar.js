import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, fontSize, radius, shadow, spacing, type } from '../../constants/theme';

const VISIBLE_MS = 6000;

/**
 * A bar at the bottom of the screen: "Added ₹1.00   Undo".
 * Shown while `action` is set (only action.message is used); it hides itself after a few seconds.
 */
export function UndoBar({ action, onUndo, onHide }) {
  useEffect(() => {
    if (!action) {
      return undefined;
    }
    const timer = setTimeout(onHide, VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [action, onHide]);

  if (!action) {
    return null;
  }
  return (
    <View style={styles.bar} accessibilityLiveRegion="polite">
      <Text style={styles.message} numberOfLines={2}>
        {action.message}
      </Text>
      <Pressable accessibilityRole="button" onPress={onUndo} hitSlop={12} style={styles.undo}>
        <Text style={styles.undoText}>Undo</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    bottom: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    // A dark green rounded bar, like the selected chips.
    borderRadius: radius.card,
    backgroundColor: colors.dark,
    ...shadow.raised,
  },
  message: { flex: 1, fontSize: fontSize.md, color: colors.surface },
  undo: { minHeight: 44, justifyContent: 'center' },
  undoText: { ...type.button, color: colors.primaryOnDark },
});
