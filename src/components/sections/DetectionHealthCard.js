// The top of the Payment detection screen: one card saying whether detection
// works, with access, battery and alerts as short lines. Only a problem shows
// a Fix button and its steps. The screen does the checking.

import { StyleSheet, Switch, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { cardEnter } from '../../constants/motion';
import { colors, fontSize, opacity, radius, shadow, size, spacing, type } from '../../constants/theme';
import { detectionHeadline } from '../../domain/detectionHealth';
import { formatDateTime } from '../../utils/dates';
import { AnimatedPressable, usePressAnimation } from '../../hooks/usePressAnimation';
import { TextLink } from '../basics/TextLink';
import { ICONS, OutlineIcon } from '../icons/icons';

const LINE_LOOK = {
  ok: { icon: ICONS.tick, color: colors.success, soft: colors.incomeSoft },
  fix: { icon: ICONS.clock, color: colors.warning, soft: colors.warningSoft },
  off: { icon: ICONS.more, color: colors.textMuted, soft: colors.background },
};

function FixButton({ label, onPress }) {
  const { animatedStyle, onPressIn, onPressOut } = usePressAnimation({ pressedOpacity: opacity.pressedFilled });
  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      hitSlop={8}
      style={[styles.fixButton, animatedStyle]}
    >
      <Text style={styles.fixText}>Fix</Text>
    </AnimatedPressable>
  );
}

/** What to do for a line that needs fixing. */
function FixSteps({ lineKey, onOpenAppInfo }) {
  if (lineKey === 'access') {
    return (
      <View style={styles.steps}>
        <Text style={styles.step}>Tap Fix, find Expense Tracker and switch it on.</Text>
        <Text style={styles.step}>
          If Android says Restricted: open app info, ⋮, Allow restricted settings, then Fix.
        </Text>
        <TextLink label="Open app info" onPress={onOpenAppInfo} />
      </View>
    );
  }
  if (lineKey === 'battery') {
    return <Text style={[styles.step, styles.steps]}>In app info, open Battery and choose “Unrestricted”.</Text>;
  }
  return <Text style={[styles.step, styles.steps]}>In app info, open Notifications and allow them.</Text>;
}

function SetupLine({ line, first, alertsOn, onFix, onAlertsChange, onOpenAppInfo }) {
  const look = LINE_LOOK[line.status];
  // Payment alerts is a switch, unless Android blocks them (then Fix).
  const isSwitch = line.key === 'alerts' && line.status !== 'fix' && onAlertsChange;
  return (
    <View style={[styles.line, !first && styles.divider]}>
      <View style={styles.lineTop}>
        <View style={[styles.round, styles.small, { backgroundColor: look.soft }]}>
          <OutlineIcon draw={look.icon} color={look.color} size={14} strokeWidth={2} />
        </View>
        <View style={styles.flex}>
          <Text style={styles.lineTitle}>{line.title}</Text>
          <Text style={[styles.muted, line.status === 'fix' && { color: colors.warning }]}>{line.text}</Text>
        </View>
        {isSwitch ? (
          <Switch
            value={alertsOn}
            onValueChange={onAlertsChange}
            trackColor={{ false: colors.border, true: colors.primary }}
            accessibilityLabel="Notify me when a payment is detected"
          />
        ) : line.status === 'fix' ? (
          <FixButton label={`Fix ${line.title}`} onPress={() => onFix(line.key)} />
        ) : null}
      </View>
      {line.status === 'fix' ? <FixSteps lineKey={line.key} onOpenAppInfo={onOpenAppInfo} /> : null}
    </View>
  );
}

/**
 * lines: from detectionSetupLines. lastMessageAt: when the newest bank message came, or null.
 * alertsOn: the alerts switch. onFix(key): opens the right Android settings.
 * onAlertsChange: null on an old app build (no switch).
 */
export function DetectionHealthCard({ lines, lastMessageAt, alertsOn, onFix, onAlertsChange, onOpenAppInfo }) {
  const problem = lines.some((line) => line.status === 'fix');
  return (
    <Animated.View entering={cardEnter} style={styles.card}>
      <View style={styles.top}>
        <View style={[styles.round, styles.big, { backgroundColor: problem ? colors.warningSoft : colors.incomeSoft }]}>
          <OutlineIcon
            draw={problem ? ICONS.bell : ICONS.settled}
            color={problem ? colors.warning : colors.success}
            size={22}
          />
        </View>
        <View style={styles.flex}>
          <Text style={styles.headline} accessibilityRole="header">
            {detectionHeadline(lines)}
          </Text>
          <Text style={styles.muted}>
            {lastMessageAt ? `Last bank message: ${formatDateTime(lastMessageAt)}` : 'No bank messages yet'}
          </Text>
        </View>
      </View>
      {lines.map((line, index) => (
        <SetupLine
          key={line.key}
          line={line}
          first={index === 0}
          alertsOn={alertsOn}
          onFix={onFix}
          onAlertsChange={onAlertsChange}
          onOpenAppInfo={onOpenAppInfo}
        />
      ))}
      <Text style={[styles.muted, styles.privacy]}>
        Only payment notifications are kept, never OTPs. Nothing leaves your phone.
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.card, ...shadow.card, padding: spacing.lg },
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingBottom: spacing.md },
  headline: { fontSize: fontSize.md, fontWeight: '700', color: colors.text },
  flex: { flex: 1, gap: 2 },
  muted: type.muted,
  round: { alignItems: 'center', justifyContent: 'center' },
  small: { width: 28, height: 28, borderRadius: 14 },
  big: { width: 44, height: 44, borderRadius: 22 },
  line: { paddingVertical: spacing.md },
  lineTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  lineTitle: type.rowTitle,
  steps: { gap: spacing.xs, marginTop: spacing.sm, paddingLeft: 28 + spacing.md },
  step: { fontSize: fontSize.sm, color: colors.text },
  fixButton: {
    minHeight: size.controlSmall,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
  },
  fixText: { ...type.buttonSmall, color: colors.onPrimary },
  privacy: { marginTop: spacing.sm },
});
