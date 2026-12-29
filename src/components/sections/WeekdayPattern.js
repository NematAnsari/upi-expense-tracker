// Reports > Days "By weekday". One plain line on top
// ("You spend most on Saturdays"), then seven bars, Sunday to Saturday, for
// the average on each weekday so far this month. The top day is solid, the
// rest a lighter shade of the same color.

import { StyleSheet, Text, View } from 'react-native';
import { colors, fontSize, radius, spacing, type } from '../../constants/theme';
import { weekdayAverages } from '../../domain/dayStats';
import { tint } from '../../utils/colors';
import { WEEKDAY_NAMES } from '../../utils/dates';
import { formatINRShort } from '../../utils/money';
import { Card } from '../basics/Card';
import { DAY_KINDS } from './HeatCalendar';

const VERBS = { spent: 'spend', received: 'receive', given: 'give', taken: 'take' };
const CHART_HEIGHT = 80;

/**
 *  You spend most on Saturdays
 *  About ₹1,200 on an average Saturday
 *                               █
 *   ▃     ▂     ▃     ▂    ▅    █
 *  Sun   Mon   Tue   Wed  Thu  Fri  Sat
 * Under the title "By weekday". Shows nothing when the month has none of this kind yet.
 */
export function WeekdayPattern({ days, kind, todayStart }) {
  const { averages, top } = weekdayAverages(days, kind, todayStart);
  if (top == null) {
    return null;
  }
  const shade = DAY_KINDS[kind].shade;
  const highest = averages[top];
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle} accessibilityRole="header">
        By weekday
      </Text>
      <Card style={styles.body}>
        <View>
          <Text style={styles.headline}>{`You ${VERBS[kind]} most on ${WEEKDAY_NAMES[top]}s`}</Text>
          <Text style={styles.note}>{`About ${formatINRShort(highest)} on an average ${WEEKDAY_NAMES[top]}`}</Text>
        </View>
        <View style={styles.chart}>
          {averages.map((paise, weekday) => (
            <View
              key={WEEKDAY_NAMES[weekday]}
              style={styles.column}
              accessible
              accessibilityLabel={`${WEEKDAY_NAMES[weekday]}: ${formatINRShort(paise)} on average`}
            >
              <View style={styles.barArea}>
                {paise > 0 ? (
                  <View
                    style={[
                      styles.bar,
                      {
                        height: `${Math.max((paise / highest) * 100, 6)}%`,
                        backgroundColor: weekday === top ? shade : tint(shade, 0.3),
                      },
                    ]}
                  />
                ) : (
                  <View style={styles.emptyBar} />
                )}
              </View>
              <Text style={[styles.dayName, weekday === top && styles.topName]}>
                {WEEKDAY_NAMES[weekday].slice(0, 3)}
              </Text>
            </View>
          ))}
        </View>
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.sm },
  sectionTitle: type.sectionLabel,
  body: { gap: spacing.lg },
  headline: { ...type.rowTitle },
  note: { ...type.muted, marginTop: 2 },
  chart: { flexDirection: 'row', gap: spacing.sm },
  column: { flex: 1, alignItems: 'center', gap: spacing.xs },
  barArea: { width: '100%', height: CHART_HEIGHT, justifyContent: 'flex-end', alignItems: 'center' },
  bar: { width: '70%', borderRadius: radius.sm },
  // A thin mark so a weekday with nothing still shows on the chart.
  emptyBar: { width: '70%', height: 3, borderRadius: radius.pill, backgroundColor: colors.border },
  dayName: { fontSize: fontSize.xs, color: colors.textMuted },
  topName: { fontWeight: '700', color: colors.text },
});
