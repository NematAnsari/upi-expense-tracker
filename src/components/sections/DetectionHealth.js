// The Payment detection screen's cards (the "Tiles" design). The screen does
// the checking; these only show it.
//   (✓) Payment detection is working          ← mint card (amber bell with
//       Last bank message: 28 Dec, 10:42 AM        a fix, or "No bank message for 5 days")
//       [ Review 3 waiting payments ]           (only while payments wait)
//   [ Access  ✓ On ]  [ Battery  ✓ Unrestricted ]   ← two tiles
//   (✉) Payment alerts / On: tap the alert to review   [switch] (blocked: amber text, Fix below)
//   How to fix                                   ← only when something is off
//     Notification access                [Fix]
//     Tap Fix, find RozPay and switch it on. ...
//   (i) Only payment notifications are kept, never OTPs. Nothing leaves your phone.

import { StyleSheet, Switch, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { cardEnter } from '../../constants/motion';
import { colors, fontSize, opacity, radius, shadow, size, spacing, type } from '../../constants/theme';
import { detectionHeadline, tileLine } from '../../domain/detectionHealth';
import { AnimatedPressable, usePressAnimation } from '../../hooks/usePressAnimation';
import { formatDateTime } from '../../utils/dates';
import { plural } from '../../utils/text';
import { Button } from '../basics/Button';
import { TextLink } from '../basics/TextLink';
import { ICONS, OutlineIcon } from '../icons/icons';
import { MINT_CARD } from './HeroCard';
import { MoreTile } from './MoreTiles';

const ICON_CIRCLE = 40;

function FixButton({ title, onPress }) {
  const { animatedStyle, onPressIn, onPressOut } = usePressAnimation({ pressedOpacity: opacity.pressedFilled });
  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={`Fix ${title}`}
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
        <Text style={styles.step}>Tap Fix, find RozPay and switch it on.</Text>
        <Text style={styles.step}>
          If Android says Restricted: open app info, ⋮, Allow restricted settings, then Fix.
        </Text>
        <TextLink label="Open app info" onPress={onOpenAppInfo} />
      </View>
    );
  }
  if (lineKey === 'battery') {
    return <Text style={styles.step}>In app info, open Battery and choose “Unrestricted”.</Text>;
  }
  return <Text style={styles.step}>In app info, open Notifications and allow them.</Text>;
}

/** The mint card: whether detection works, the newest bank message, and Review while payments wait. */
function StatusCard({ lines, lastMessageAt, quietDays, pendingCount, onReview }) {
  const problem = quietDays != null || lines.some((line) => line.status === 'fix');
  return (
    <Animated.View entering={cardEnter} style={[MINT_CARD, styles.statusCard]}>
      <View style={styles.row}>
        <View style={styles.whiteCircle}>
          <OutlineIcon
            draw={problem ? ICONS.bell : ICONS.settled}
            color={problem ? colors.warning : colors.success}
            size={size.iconLarge}
          />
        </View>
        <View style={styles.flex}>
          <Text style={styles.cardTitle} accessibilityRole="header">
            {detectionHeadline(lines, quietDays)}
          </Text>
          <Text style={styles.mintNote}>
            {lastMessageAt ? `Last bank message: ${formatDateTime(lastMessageAt)}` : 'No bank messages yet'}
          </Text>
        </View>
      </View>
      {pendingCount > 0 ? (
        <Button label={`Review ${plural(pendingCount, 'waiting payment', 'waiting payments')}`} onPress={onReview} />
      ) : null}
    </Animated.View>
  );
}

/**
 * Payment alerts with their switch (none on an old app build). The switch stays
 * while Android blocks them, so they can always be turned off; the Fix is in
 * How to fix below.
 */
function AlertsRow({ line, alertsOn, onAlertsChange }) {
  const action = onAlertsChange ? (
    <Switch
      value={alertsOn}
      onValueChange={onAlertsChange}
      trackColor={{ false: colors.border, true: colors.primary }}
      accessibilityLabel="Notify me when a payment is detected"
    />
  ) : null;
  return (
    <View style={[styles.card, styles.row]}>
      <View style={styles.softCircle}>
        <OutlineIcon draw={ICONS.envelope} color={colors.primary} size={size.iconLarge} />
      </View>
      <View style={styles.flex}>
        <Text style={styles.lineTitle}>{line.title}</Text>
        <Text style={[styles.muted, line.status === 'fix' && styles.warnText]}>{line.text}</Text>
      </View>
      {action}
    </View>
  );
}

/** One card with each problem: its name, a Fix button and the steps. */
function HowToFix({ problems, onFix, onOpenAppInfo }) {
  return (
    <Animated.View entering={cardEnter} style={[styles.card, styles.howToFix]}>
      <Text style={styles.cardTitle}>How to fix</Text>
      {problems.map((line, index) => (
        <View key={line.key} style={[styles.problem, index > 0 && styles.divider]}>
          <View style={styles.row}>
            <Text style={[styles.lineTitle, styles.flex]}>{line.title}</Text>
            <FixButton title={line.title} onPress={() => onFix(line.key)} />
          </View>
          <FixSteps lineKey={line.key} onOpenAppInfo={onOpenAppInfo} />
        </View>
      ))}
    </Animated.View>
  );
}

/**
 * lines: from detectionSetupLines (access, battery, alerts). lastMessageAt: when the
 * newest bank message came, or null. quietDays: days without one while all is set
 * up, or null. pendingCount: payments waiting on Review.
 * alertsOn: the alerts switch (your choice, even while Android blocks them). onFix(key): what Fix does. onTilePress(line): a tile
 * tapped. onAlertsChange: null on an old app build (no switch). onReview: opens Review.
 */
export function DetectionHealth({
  lines,
  lastMessageAt,
  quietDays = null,
  pendingCount,
  alertsOn,
  onFix,
  onTilePress,
  onAlertsChange,
  onOpenAppInfo,
  onReview,
}) {
  const [access, battery, alerts] = lines;
  const problems = lines.filter((line) => line.status === 'fix');
  return (
    <>
      <StatusCard
        lines={lines}
        lastMessageAt={lastMessageAt}
        quietDays={quietDays}
        pendingCount={pendingCount}
        onReview={onReview}
      />
      <Animated.View entering={cardEnter} style={styles.tiles}>
        <MoreTile icon={ICONS.bell} title="Access" line={tileLine(access)} onPress={() => onTilePress(access)} />
        <MoreTile icon={ICONS.clock} title="Battery" line={tileLine(battery)} onPress={() => onTilePress(battery)} />
      </Animated.View>
      <AlertsRow line={alerts} alertsOn={alertsOn} onAlertsChange={onAlertsChange} />
      {problems.length > 0 ? <HowToFix problems={problems} onFix={onFix} onOpenAppInfo={onOpenAppInfo} /> : null}
      <View style={styles.privacy}>
        <OutlineIcon draw={ICONS.info} color={colors.textMuted} size={size.iconSmall} />
        <Text style={styles.privacyText}>
          Only payment notifications are kept, never OTPs. Nothing leaves your phone.
        </Text>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  card: { backgroundColor: colors.surface, borderRadius: radius.card, padding: spacing.lg, ...shadow.card },
  statusCard: { gap: spacing.md },
  cardTitle: type.title,
  lineTitle: type.rowTitle,
  muted: type.muted,
  warnText: { color: colors.warning },
  // Forest green, not grey: grey is too faint on mint.
  mintNote: { fontSize: fontSize.sm, color: colors.primary },
  whiteCircle: {
    width: ICON_CIRCLE,
    height: ICON_CIRCLE,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  softCircle: {
    width: ICON_CIRCLE,
    height: ICON_CIRCLE,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primarySoft,
  },
  tiles: { flexDirection: 'row', gap: spacing.md },
  howToFix: { gap: spacing.xs },
  problem: { gap: spacing.sm, paddingVertical: spacing.sm },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, paddingTop: spacing.md },
  steps: { gap: spacing.xs },
  step: { fontSize: fontSize.sm, color: colors.text },
  fixButton: {
    minHeight: size.controlSmall,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
  },
  fixText: { ...type.buttonSmall, color: colors.onPrimary },
  privacy: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs },
  privacyText: { ...type.muted, flexShrink: 1, textAlign: 'center' },
});
