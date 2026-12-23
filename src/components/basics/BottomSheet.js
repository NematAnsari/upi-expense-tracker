import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { sheetEnter } from '../../constants/motion';
import { colors, radius, spacing } from '../../constants/theme';
import { AnimatedPressable } from '../../hooks/usePressAnimation';
import { SheetHeader } from './StyledSheet';

/**
 * A sheet that slides up from the bottom while the screen behind dims (fades):
 * the white header (handle, title, a round ✕) shared with StyledSheet, then a
 * white body laid out by its children. Tapping the dimmed part, ✕ or Back closes it.
 * closeLabel: what screen readers hear for ✕ and the dimmed part.
 * aboveKeyboard: keep the sheet above the keyboard (for sheets you type in).
 * style: extra body style, such as a wider gap.
 * At most 90% of the screen tall; a body that can be taller scrolls itself.
 */
export function BottomSheet({ visible, title, onClose, closeLabel = 'Close', aboveKeyboard = false, style, children }) {
  const backdrop = (
    <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel={closeLabel}>
      {/* Taps inside the sheet must not close it. */}
      <AnimatedPressable entering={sheetEnter} style={styles.sheet} onPress={() => {}}>
        <SheetHeader title={title} onClose={onClose} closeLabel={closeLabel} />
        <View style={[styles.body, style]}>{children}</View>
      </AnimatedPressable>
    </Pressable>
  );
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      {aboveKeyboard ? (
        <KeyboardAvoidingView behavior="padding" style={styles.flex}>
          {backdrop}
        </KeyboardAvoidingView>
      ) : (
        backdrop
      )}
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.backdrop },
  // Same corners as StyledSheet.
  sheet: {
    maxHeight: '90%',
    borderTopLeftRadius: radius.card + 8,
    borderTopRightRadius: radius.card + 8,
    overflow: 'hidden',
    backgroundColor: colors.surface,
  },
  body: { flexShrink: 1, padding: spacing.lg, gap: spacing.md },
});
