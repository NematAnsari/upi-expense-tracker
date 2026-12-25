// Reports > Days "Week by week". One line per week of
// the month (1 to 7, 8 to 14, 15 to 21, 22 to the end) with a bar and its
// total, so the costly week stands out. The biggest week's bar is solid, the
// others lighter; weeks that have not started say "Not yet".

import { StyleSheet, Text, View } from 'react-native';
import { colors, fontSize, radius, spacing, type } from '../../constants/theme';
import { weekTotals } from '../../domain/dayStats';
import { tint } from '../../utils/colors';
import { formatINR } from '../../utils/money';
import { Amount } from '../basics/Amount';
import { Card } from '../basics/Card';
import { DAY_KINDS, entriesText } from './HeatCalendar';

/**
 *  1 to 7 Dec    ▓▓▓▓▓░░░░░   ₹2,100.00
 *  8 to 14 Dec   ▓▓▓▓▓▓▓▓▓▓   ₹4,800.00
 *  22 to 31 Dec  Not yet
 * Under the title "Week by week". Shows nothing when the month has none of this kind yet.
 */
export function WeekByWeek({ days, kind, todayStart }) {
  const weeks = weekTotals(days, kind, todayStart);
  const highest = Math.max(...weeks.map((week) => week.paise));
  if (highest === 0) {
    return null;
  }
  const shade = DAY_KINDS[kind].shade;
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle} accessibilityRole="header">
        Week by week
      </Text>
      <Card>
        {weeks.map((week, index) => (
          <View
            key={week.startMs}
            style={[styles.row, index > 0 && styles.divider]}
            accessible
            accessibilityLabel={
              week.ahead
                ? `${week.label}: not yet`
                : `${week.label}: ${formatINR(week.paise)}, ${entriesText(week, kind)}`
            }
          >
            <Text style={styles.label}>{week.label}</Text>
            {week.ahead ? (
              <Text style={styles.notYet}>Not yet</Text>
            ) : (
              <>
                <View style={styles.track}>
                  {week.paise > 0 ? (
                    <View
                      style={[
                        styles.fill,
                        {
                          width: `${Math.max((week.paise / highest) * 100, 3)}%`,
                          backgroundColor: week.paise === highest ? shade : tint(shade, 0.35),
                        },
                      ]}
                    />
                  ) : null}
                </View>
                <View style={styles.amount}>
                  <Amount paise={week.paise} direction={DAY_KINDS[kind].direction} />
                </View>
              </>
            )}
          </View>
        ))}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.sm },
  sectionTitle: type.sectionLabel,
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 48, paddingVertical: spacing.sm },
  label: { width: 92, fontSize: fontSize.sm, fontWeight: '600', color: colors.text },
  notYet: { flex: 1, ...type.muted },
  track: { flex: 1, height: 8, borderRadius: radius.pill, backgroundColor: colors.background, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radius.pill },
  // Amounts right-aligned in a steady width so the bars line up.
  amount: { minWidth: 84, alignItems: 'flex-end' },
});
