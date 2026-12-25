// Reports > Days, the tapped day under the calendar.
// The date and how many entries, that day's totals in words, then up to five
// of its entries (tap one to open it) and "See all 8 in History ›" when there
// are more.

import { StyleSheet, Text, View } from 'react-native';
import { amountColor, colors, fontSize, spacing, type } from '../../constants/theme';
import { formatWeekdayDate } from '../../utils/dates';
import { formatINRShort } from '../../utils/money';
import { plural } from '../../utils/text';
import { Card } from '../basics/Card';
import { TextLink } from '../basics/TextLink';
import { TransactionRow } from '../rows/TransactionRow';
import { DAY_KINDS } from './HeatCalendar';

// How many of the day's entries show here.
const SHOWN = 5;

/**
 *  Sat, 12 Dec                     3 entries
 *  Spent ₹3,200 · Received ₹500
 *  (🍔) Swiggy                     −₹450.00
 *  (🛍) Myntra                   −₹2,500.00
 * day: one day from getDailyTotals. entries: that day's entries, newest first,
 * or null while they load. onOpenEntry(entry): open it. onOpenDay(startMs): the day in History.
 */
export function DayEntriesCard({ day, entries, onOpenEntry, onOpenDay }) {
  const kinds = Object.keys(DAY_KINDS).filter((kind) => day[kind].paise > 0);
  return (
    <Card>
      <View style={styles.header}>
        <Text style={styles.date}>{formatWeekdayDate(day.startMs)}</Text>
        {entries ? <Text style={styles.count}>{plural(entries.length, 'entry', 'entries')}</Text> : null}
      </View>
      {kinds.length > 0 ? (
        <Text style={styles.totals}>
          {kinds.map((kind, index) => (
            <Text key={kind}>
              {index > 0 ? ' · ' : ''}
              {`${DAY_KINDS[kind].label} `}
              <Text style={[styles.totalAmount, { color: amountColor(DAY_KINDS[kind].direction) }]}>
                {formatINRShort(day[kind].paise)}
              </Text>
            </Text>
          ))}
        </Text>
      ) : null}
      {entries && entries.length === 0 ? <Text style={styles.empty}>Nothing on this day</Text> : null}
      {entries?.slice(0, SHOWN).map((entry) => (
        <View key={entry.id} style={styles.divider}>
          <TransactionRow transaction={entry} onPress={() => onOpenEntry(entry)} />
        </View>
      ))}
      {entries && entries.length > SHOWN ? (
        <View style={[styles.divider, styles.more]}>
          <TextLink label={`See all ${entries.length} in History ›`} onPress={() => onOpenDay(day.startMs)} />
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  date: { fontSize: fontSize.md, fontWeight: '700', color: colors.text },
  count: type.muted,
  totals: { fontSize: fontSize.sm, color: colors.text, marginTop: 2, marginBottom: spacing.xs },
  totalAmount: { fontWeight: '700' },
  empty: { ...type.muted, paddingTop: spacing.sm },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  more: { alignItems: 'center' },
});
