// More: the less frequent screens, kept off the main tabs so they stay simple.
//   The mint Review card on top (Review now while payments wait), then six
//   white tiles, two a row, each with a live line: shop dues, bank accounts,
//   detection health, backup age, categories in use.

import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { isAvailable, supportsReminders } from '../../../modules/upi-notification-listener';
import { ICONS } from '../../components/icons/icons';
import { MoreTile, ReviewCard } from '../../components/sections/MoreTiles';
import { cardEnter } from '../../constants/motion';
import { colors, layout, spacing } from '../../constants/theme';
import { listAccounts } from '../../db/accounts';
import { countTransactions, getLastBackupAt } from '../../db/backup';
import { listCategoriesToManage } from '../../db/categories';
import { countPendingDetected } from '../../db/detected';
import { listShopAccounts } from '../../db/shopAccounts';
import { detectionSetupLines } from '../../domain/detectionHealth';
import { backupLine, bankLine, categoryLine, detectionLine, shopLine } from '../../domain/moreLines';
import { useFocusQuery } from '../../hooks/useFocusQuery';
import { getDaysSinceLastMessage, readDetectionSettings } from '../../services/detection';

// The tiles in order, two a row. `fallback` shows until the live line loads
// (or if it could not load), so the menu always works.
const TILES = [
  { key: 'history', icon: ICONS.oldest, title: 'History', route: '/history', fallback: 'Search past entries' },
  { key: 'shops', icon: ICONS.cup, title: 'Shop accounts', route: '/shops', fallback: 'Pay-later shops' },
  { key: 'banks', icon: ICONS.bank, title: 'Bank accounts', route: '/bank-accounts', fallback: 'Name your accounts' },
  { key: 'detection', icon: ICONS.bell, title: 'Detection', route: '/payment-detection', fallback: 'Bank messages' },
  { key: 'backup', icon: ICONS.download, title: 'Backup', route: '/backup', fallback: 'Save or restore' },
  { key: 'categories', icon: ICONS.reference, title: 'Categories', route: '/categories', fallback: 'Rename or hide' },
];

const ROWS = [TILES.slice(0, 2), TILES.slice(2, 4), TILES.slice(4, 6)];

/** A tile's line from its reads (Promise.allSettled results), or null when one failed: its fallback then shows. */
function lineFrom(results, makeLine) {
  if (results.some((result) => result.status === 'rejected')) {
    return null;
  }
  return makeLine(...results.map((result) => result.value));
}

/**
 * The Detection tile's line, or null when the phone's settings could not be read.
 * quietDays: days without a bank message (null when recent or not known).
 */
function readDetectionLine(quietDays) {
  try {
    return detectionLine(
      isAvailable ? detectionSetupLines(readDetectionSettings(), supportsReminders) : null,
      quietDays,
    );
  } catch (error) {
    console.error(error);
    return null;
  }
}

export default function MoreScreen() {
  const db = useSQLiteContext();
  const router = useRouter();

  const loader = useCallback(async () => {
    // The count on its own: if it cannot be read, the Review card is left out
    // rather than saying "All caught up" while payments wait.
    const pendingCount = await countPendingDetected(db);
    // Each line on its own: one that cannot be read keeps its fallback.
    const [shops, accounts, categories, entryCount, lastBackupAt, quietDays] = await Promise.allSettled([
      listShopAccounts(db),
      listAccounts(db),
      listCategoriesToManage(db),
      countTransactions(db),
      getLastBackupAt(db),
      getDaysSinceLastMessage(db),
    ]);
    const now = Date.now();
    return {
      pendingCount,
      // History has no live line: its fallback stays.
      lines: {
        shops: lineFrom([shops], shopLine),
        banks: lineFrom([accounts], bankLine),
        // Days without a bank message only add a warning: if they cannot be read, the settings still decide.
        detection: readDetectionLine(quietDays.status === 'fulfilled' ? quietDays.value : null),
        backup: lineFrom([entryCount, lastBackupAt], (count, lastAt) => backupLine(count, lastAt, now)),
        categories: lineFrom([categories], categoryLine),
      },
    };
  }, [db]);
  const { data, error } = useFocusQuery(loader);

  if (!data && !error) {
    // A moment while the count loads, so the Review card never shows the wrong state.
    return <View style={styles.screen} />;
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      {data ? (
        <Animated.View entering={cardEnter}>
          <ReviewCard pendingCount={data.pendingCount} onPress={() => router.push('/review-payments')} />
        </Animated.View>
      ) : null}

      <Animated.View entering={cardEnter} style={styles.grid}>
        {ROWS.map((row) => (
          <View key={row[0].key} style={styles.gridRow}>
            {row.map((tile) => (
              <MoreTile
                key={tile.key}
                icon={tile.icon}
                title={tile.title}
                line={data?.lines[tile.key] ?? { text: tile.fallback, tone: 'muted' }}
                onPress={() => router.push(tile.route)}
              />
            ))}
          </View>
        ))}
      </Animated.View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: layout.screen,
  grid: { gap: spacing.md },
  gridRow: { flexDirection: 'row', gap: spacing.md },
});
