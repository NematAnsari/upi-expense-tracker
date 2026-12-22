// More: the less frequent screens, kept off the main tabs so they stay simple.
//   Review payments sits on top in its own white card: green icon and a green
//   count while payments wait, plain "All caught up" otherwise.
//   Below it, one card of rows: round icon, title and a short description.

import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { ICONS } from '../../components/icons/icons';
import { LIST_ROW_ICON_SIZE, ListRow } from '../../components/basics/ListRow';
import Animated from 'react-native-reanimated';
import { cardEnter } from '../../constants/motion';
import { colors, layout, radius, shadow, spacing } from '../../constants/theme';
import { countPendingDetected } from '../../db/detected';
import { useFocusQuery } from '../../hooks/useFocusQuery';

// The rows under Review payments, in order, with their icons (shared drawings from icons.js).
const MENU_ROWS = [
  { key: 'history', icon: ICONS.oldest, title: 'History', subtitle: 'Search past entries', route: '/history' },
  { key: 'shops', icon: ICONS.cup, title: 'Shop accounts', subtitle: 'Pay-later shops', route: '/shops' },
  { key: 'banks', icon: ICONS.bank, title: 'Bank accounts', subtitle: 'Name your accounts', route: '/bank-accounts' },
  {
    key: 'detection',
    icon: ICONS.bell,
    title: 'Payment detection',
    subtitle: 'Notification access, battery, alerts',
    route: '/payment-detection',
  },
  { key: 'backup', icon: ICONS.download, title: 'Backup & restore', subtitle: 'Save or restore', route: '/backup' },
  {
    key: 'categories',
    icon: ICONS.reference,
    title: 'Categories',
    subtitle: 'Rename, hide, merge or delete',
    route: '/categories',
  },
];

export default function MoreScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const loader = useCallback(async () => ({ pendingCount: await countPendingDetected(db) }), [db]);
  const { data } = useFocusQuery(loader);

  const pendingCount = data?.pendingCount ?? 0;
  const waiting = pendingCount > 0;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Animated.View entering={cardEnter} style={styles.card}>
        <ListRow
          icon={ICONS.envelope}
          iconOff={!waiting}
          title="Review payments"
          subtitle={waiting ? null : 'All caught up'}
          count={pendingCount}
          accessibilityLabel={`Review payments, ${waiting ? `${pendingCount} waiting` : 'all caught up'}`}
          onPress={() => router.push('/review-payments')}
        />
      </Animated.View>

      <Animated.View entering={cardEnter} style={styles.card}>
        {MENU_ROWS.map((row, index) => (
          <View key={row.key}>
            {/* The line starts at the text, not under the icon. */}
            {index > 0 ? <View style={styles.divider} /> : null}
            <ListRow icon={row.icon} title={row.title} subtitle={row.subtitle} onPress={() => router.push(row.route)} />
          </View>
        ))}
      </Animated.View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: layout.screen,
  card: { backgroundColor: colors.surface, borderRadius: radius.card, ...shadow.card, paddingHorizontal: spacing.md },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: LIST_ROW_ICON_SIZE + spacing.md,
    backgroundColor: colors.border,
  },
});
