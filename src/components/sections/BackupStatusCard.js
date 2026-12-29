// The mint card on top of the Backup screen: how safe your data is.
//   (✓) Your data is backed up        (or "Backup due" / "No backup yet", amber)
//       Last backup: 28th Dec, 10:42 AM
//       1,234 entries on this phone

import { StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { cardEnter } from '../../constants/motion';
import { colors, fontSize, radius, size, spacing, type } from '../../constants/theme';
import { backupStatus } from '../../domain/autoBackupSchedule';
import { formatOrdinalDate, formatTime } from '../../utils/dates';
import { plural } from '../../utils/text';
import { ICONS, OutlineIcon } from '../icons/icons';
import { MINT_CARD } from './HeroCard';

// The icon in the white circle for each tone of backupStatus.
const TONE_ICONS = {
  ok: { draw: ICONS.settled, color: colors.success },
  due: { draw: ICONS.warning, color: colors.warning },
  empty: { draw: ICONS.download, color: colors.primary },
};

/** entries: how many entries the phone has. lastBackupAt: the last saved backup (ms), or null. */
export function BackupStatusCard({ entries, lastBackupAt }) {
  const status = backupStatus(entries, lastBackupAt);
  const icon = TONE_ICONS[status.tone];
  const lastText = lastBackupAt
    ? `Last backup: ${formatOrdinalDate(lastBackupAt)}, ${formatTime(lastBackupAt)}`
    : 'No backup saved yet.';
  const countText = `${plural(entries, 'entry', 'entries')} on this phone`;
  return (
    <Animated.View entering={cardEnter} style={MINT_CARD}>
      <View style={styles.row} accessible accessibilityLabel={`${status.title}. ${lastText}. ${countText}`}>
        <View style={styles.whiteCircle}>
          <OutlineIcon draw={icon.draw} color={icon.color} size={size.iconLarge} />
        </View>
        <View style={styles.text}>
          <Text style={styles.title} accessibilityRole="header">
            {status.title}
          </Text>
          <Text style={styles.note}>{lastText}</Text>
          <Text style={styles.note}>{countText}</Text>
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  whiteCircle: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  text: { flex: 1, gap: 2 },
  title: type.title,
  // Forest green, not grey: grey is too faint on mint.
  note: { fontSize: fontSize.sm, color: colors.primary },
});
