// A popup that slides up: a white header (handle, optional icon, title, a line
// under it, a round ✕), then a mint body, then an optional footer that stays
// put. Used by the Filters sheets. BottomSheet.js shares the header.

import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { sheetEnter } from '../../constants/motion';
import { colors, fontSize, opacity, radius, size, spacing, type } from '../../constants/theme';
import { AnimatedPressable } from '../../hooks/usePressAnimation';
import { ICONS, OutlineIcon } from '../icons/icons';

/**
 * The sheet's white header: a handle, an optional icon in a mint circle, the
 * title and a short subtitle, titleExtra (such as Reset), and a round ✕.
 */
export function SheetHeader({ title, subtitle, icon, titleExtra, onClose, closeLabel = 'Close' }) {
  return (
    <View style={styles.header}>
      <View style={styles.handle} />
      <View style={styles.titleRow}>
        {icon ? (
          <View style={styles.icon}>
            <OutlineIcon draw={icon} color={colors.primary} size={size.icon} strokeWidth={1.9} />
          </View>
        ) : null}
        <View style={styles.titleTexts}>
          <Text style={styles.title} accessibilityRole="header">
            {title}
          </Text>
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        </View>
        {titleExtra}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={closeLabel}
          onPress={onClose}
          hitSlop={8}
          style={({ pressed }) => [styles.close, pressed && styles.pressed]}
        >
          {/* The plus turned 45 degrees reads as ×. */}
          <View style={styles.cross}>
            <OutlineIcon draw={ICONS.plus} color={colors.text} size={size.icon} strokeWidth={2} />
          </View>
        </Pressable>
      </View>
    </View>
  );
}

/**
 * visible, onClose: open and close (✕, tapping the dimmed part or Back closes it).
 * title; subtitle: a short line under it; icon: a drawing from icons.js shown
 * in a circle before the title; titleExtra: next to the title (Reset).
 * footer: stays at the bottom (a button). closeLabel: what screen readers hear.
 * bodyHeight: a fixed body height with no scrolling of its own (the body lays
 * itself out, as the side menu Filters do); left out, the body scrolls.
 */
export function StyledSheet({
  visible,
  onClose,
  title,
  subtitle,
  icon,
  titleExtra,
  footer,
  closeLabel = 'Close',
  bodyHeight,
  children,
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior="padding" style={styles.flex}>
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel={closeLabel}>
          {/* Taps inside the sheet must not close it. */}
          <AnimatedPressable entering={sheetEnter} style={styles.sheet} onPress={() => {}}>
            <SheetHeader
              title={title}
              subtitle={subtitle}
              icon={icon}
              titleExtra={titleExtra}
              onClose={onClose}
              closeLabel={closeLabel}
            />
            {bodyHeight ? (
              <View style={{ height: bodyHeight }}>{children}</View>
            ) : (
              <ScrollView
                style={styles.body}
                contentContainerStyle={styles.bodyContent}
                keyboardShouldPersistTaps="handled"
              >
                {children}
              </ScrollView>
            )}
            {footer ? <View style={styles.footer}>{footer}</View> : null}
          </AnimatedPressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pressed: { opacity: opacity.pressed },
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.backdrop },
  sheet: {
    maxHeight: '90%',
    borderTopLeftRadius: radius.card + 8,
    borderTopRightRadius: radius.card + 8,
    overflow: 'hidden',
    backgroundColor: colors.background,
  },
  header: {
    gap: spacing.md,
    padding: spacing.lg,
    paddingTop: spacing.sm,
    backgroundColor: colors.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  icon: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primarySoft,
  },
  titleTexts: { flex: 1, gap: 2 },
  title: { ...type.title, fontSize: fontSize.xl },
  subtitle: { fontSize: fontSize.sm, color: colors.textMuted },
  close: {
    width: 34,
    height: 34,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
  cross: { transform: [{ rotate: '45deg' }] },
  body: { flexGrow: 0 },
  bodyContent: { gap: spacing.lg, padding: spacing.lg },
  footer: {
    padding: spacing.lg,
    paddingTop: spacing.md,
    backgroundColor: colors.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
});
