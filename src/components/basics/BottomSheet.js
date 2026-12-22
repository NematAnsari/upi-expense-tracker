import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { sheetEnter } from '../../constants/motion';
import { colors, radius, spacing, type } from '../../constants/theme';
import { AnimatedPressable } from '../../hooks/usePressAnimation';

/**
 * A sheet that slides up from the bottom while the screen behind dims (fades), with a handle
 * and a title. Tapping the dimmed part closes it.
 * closeLabel: what screen readers hear for the dimmed part.
 * aboveKeyboard: keep the sheet above the keyboard (for sheets you type in).
 * style: extra sheet style, such as a wider gap.
 */
export function BottomSheet({ visible, title, onClose, closeLabel = 'Close', aboveKeyboard = false, style, children }) {
  const backdrop = (
    <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel={closeLabel}>
      {/* Taps inside the sheet must not close it. */}
      <AnimatedPressable entering={sheetEnter} style={[styles.sheet, style]} onPress={() => {}}>
        <View style={styles.handle} />
        <Text style={styles.title}>{title}</Text>
        {children}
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
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.md * 2,
    borderTopRightRadius: radius.md * 2,
    padding: spacing.lg,
    gap: spacing.md,
  },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border },
  title: type.title,
});
