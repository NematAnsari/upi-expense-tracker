// The app's popup for questions, errors and notes, in place of the plain
// Android dialog: a white card in the middle with an icon in a colored ring,
// the title, the message, then the buttons. A question about one entry shows
// it as a receipt (EntryTicket) in place of the icon ring. Shown by DialogHost
// for askChoice, showError, showProblem and showNotice (src/utils/notify.js).

import Animated, { ReduceMotion, ZoomIn } from 'react-native-reanimated';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, fontSize, opacity, radius, shadow, size, spacing, type } from '../../constants/theme';
import { ICONS, OutlineIcon } from '../icons/icons';
import { EntryTicket } from './EntryTicket';

// The icon for each kind of popup (toneFor in src/utils/dialogQueue.js picks it).
const TONES = {
  danger: { icon: ICONS.trash, color: colors.danger, soft: colors.dangerSoft },
  problem: { icon: ICONS.warning, color: colors.warning, soft: colors.warningSoft },
  info: { icon: ICONS.info, color: colors.primary, soft: colors.primarySoft },
};

const cardIn = ZoomIn.duration(180).reduceMotion(ReduceMotion.System);

/**
 * One answer button. style: 'cancel' (outline), 'destructive' (red) or the main
 * one (green). icon: a name from icons.js shown before the text ('trash').
 */
function DialogButton({ text, style, icon, onPress }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        style === 'cancel' && styles.buttonCancel,
        style === 'destructive' && styles.buttonDanger,
        pressed && styles.pressed,
      ]}
    >
      {icon && ICONS[icon] ? (
        <OutlineIcon
          draw={ICONS[icon]}
          color={style === 'cancel' ? colors.text : colors.onPrimary}
          size={size.icon}
          strokeWidth={2}
        />
      ) : null}
      <Text style={[styles.buttonText, style === 'cancel' && styles.buttonTextCancel]}>{text}</Text>
    </Pressable>
  );
}

/**
 * visible; title; message; tone: 'danger', 'problem' or 'info'. buttons:
 * [{ text, value, style, icon }] as for askChoice, side by side when there are two,
 * else one under another (the main one on top). entry: an entry to show as a
 * receipt under the title, in place of the icon ring (as on "Delete this entry?"). onAnswer(value): a button, or
 * null when closed with Back or a tap outside.
 */
export function AppDialog({ visible, title, message, tone = 'info', entry, buttons, onAnswer }) {
  const look = TONES[tone] ?? TONES.info;
  const sideBySide = buttons.length === 2;
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={() => onAnswer(null)}>
      <Pressable style={styles.backdrop} onPress={() => onAnswer(null)} accessibilityLabel="Close">
        <Animated.View entering={cardIn} style={styles.card}>
          {/* Taps inside the card must not close it. */}
          <Pressable onPress={() => {}} accessible={false}>
            <View style={styles.top}>
              {entry ? null : (
                <View style={[styles.iconRing, { backgroundColor: look.soft }]}>
                  <OutlineIcon draw={look.icon} color={look.color} size={24} strokeWidth={2} />
                </View>
              )}
              <Text style={styles.title} accessibilityRole="header">
                {title}
              </Text>
              {entry ? <EntryTicket entry={entry} /> : null}
              {message ? <Text style={[styles.message, entry && styles.messageSmall]}>{message}</Text> : null}
            </View>
            <View style={[styles.buttons, sideBySide && styles.buttonsRow]}>
              {(sideBySide ? buttons : [...buttons].reverse()).map((button) => (
                <View key={button.text} style={sideBySide && styles.flex}>
                  <DialogButton
                    text={button.text}
                    style={button.style}
                    icon={button.icon}
                    onPress={() => onAnswer(button.value)}
                  />
                </View>
              ))}
            </View>
          </Pressable>
        </Animated.View>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pressed: { opacity: opacity.pressedFilled },
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    backgroundColor: colors.backdrop,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    overflow: 'hidden',
    borderRadius: radius.card + 4,
    backgroundColor: colors.surface,
    ...shadow.raised,
  },
  top: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingTop: spacing.xl,
    paddingHorizontal: spacing.lg,
  },
  iconRing: {
    width: 56,
    height: 56,
    marginBottom: spacing.xs,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { ...type.title, fontSize: fontSize.lg, textAlign: 'center' },
  message: { ...type.body, color: colors.textMuted, textAlign: 'center' },
  messageSmall: { fontSize: fontSize.sm },
  buttons: { gap: spacing.sm, padding: spacing.lg, paddingTop: spacing.xl },
  buttonsRow: { flexDirection: 'row' },
  button: {
    flexDirection: 'row',
    gap: spacing.sm,
    minHeight: size.control,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
  },
  buttonCancel: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  buttonDanger: { backgroundColor: colors.danger },
  buttonText: { ...type.button, color: colors.onPrimary },
  buttonTextCancel: { color: colors.text },
});
