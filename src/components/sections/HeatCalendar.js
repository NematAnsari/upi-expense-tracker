// Reports > Days: the month as a calendar for Spent, Received, Given or
// Taken. Bigger days are a deeper shade of that kind's color (red spent, green
// received, blue-grey given and taken). Today's number sits in a forest green
// circle; days still ahead are faded and cannot be tapped; the tapped day has
// a forest green outline (tap it again to close it). Under the grid: a hint
// and a "Less ▢▢▣■ More" scale so the shades make sense.

import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, fontSize, radius, spacing, type } from '../../constants/theme';
import { tint } from '../../utils/colors';
import { formatWeekdayDate } from '../../utils/dates';
import { formatINRShort } from '../../utils/money';
import { plural } from '../../utils/text';
import { Card } from '../basics/Card';

/** The four day totals: name, money color, calendar shade and the word for one entry. */
export const DAY_KINDS = {
  spent: { label: 'Spent', direction: 'debit', shade: colors.expense, one: 'expense', many: 'expenses' },
  received: { label: 'Received', direction: 'credit', shade: colors.income, one: 'payment', many: 'payments' },
  given: { label: 'Given', direction: 'debit', shade: colors.people, one: 'time', many: 'times' },
  taken: { label: 'Taken', direction: 'credit', shade: colors.people, one: 'time', many: 'times' },
};
export const DAY_KIND_OPTIONS = Object.entries(DAY_KINDS).map(([value, { label }]) => ({ value, label }));

/** "18 expenses", "3 payments", "2 times": a count in the words of its kind. */
export const entriesText = (total, kind) => plural(total.count, DAY_KINDS[kind].one, DAY_KINDS[kind].many);

/** The month's total of one kind: { paise, count }. */
export function kindTotal(days, kind) {
  return days.reduce((sum, day) => ({ paise: sum.paise + day[kind].paise, count: sum.count + day[kind].count }), {
    paise: 0,
    count: 0,
  });
}

/** Short amounts for a calendar cell: ₹950, ₹1.2k, ₹1.5L. */
function compactINR(paise) {
  const rupees = paise / 100;
  if (rupees >= 100000) {
    return `₹${(rupees / 100000).toFixed(1).replace(/\.0$/, '')}L`;
  }
  if (rupees >= 1000) {
    return `₹${(rupees / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  }
  return `₹${Math.round(rupees)}`;
}

const WEEKDAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

/** How strong a day's shade is: share is the day over the month's biggest day (0 to 1). */
const heatAlpha = (share) => 0.12 + share * 0.6;

// The four boxes of the scale: nothing, then light to full.
const SCALE = [0, 0.2, 0.6, 1];

/**
 * days: from getDailyTotals. kind: which total the cells show.
 * todayStart: the start of today. selected / onSelect: the tapped day's startMs, or null.
 */
export function HeatCalendar({ days, kind, todayStart, selected, onSelect }) {
  const max = Math.max(1, ...days.map((day) => day[kind].paise));
  // Empty cells before the 1st, so it lands under its weekday.
  const blanks = new Date(days[0].startMs).getDay();
  const shade = DAY_KINDS[kind].shade;
  return (
    <Card>
      <View style={styles.calendar}>
        {WEEKDAY_LETTERS.map((letter, index) => (
          <Text key={`weekday-${index}`} style={[styles.cell, styles.weekday]}>
            {letter}
          </Text>
        ))}
        {Array.from({ length: blanks }, (_, i) => (
          <View key={`blank-${i}`} style={styles.cell} />
        ))}
        {days.map((day) => {
          const paise = day[kind].paise;
          const ahead = day.startMs > todayStart;
          const today = day.startMs === todayStart;
          const picked = day.startMs === selected;
          const share = paise / max;
          // Dark cells get white text so it stays readable.
          const dark = !ahead && share > 0.6;
          return (
            <Pressable
              key={day.startMs}
              accessibilityRole="button"
              accessibilityLabel={`${formatWeekdayDate(day.startMs)}${today ? ', today' : ''}: ${DAY_KINDS[kind].label} ${formatINRShort(paise)}`}
              accessibilityState={{ disabled: ahead, selected: picked }}
              disabled={ahead}
              onPress={() => onSelect(picked ? null : day.startMs)}
              style={styles.cell}
            >
              <View
                style={[
                  styles.day,
                  paise > 0 && !ahead && { backgroundColor: tint(shade, heatAlpha(share)) },
                  ahead && styles.ahead,
                  picked && styles.picked,
                ]}
              >
                <View style={[styles.number, today && styles.today]}>
                  <Text style={[styles.dayNumber, (dark || today) && styles.onDark]}>{day.day}</Text>
                </View>
                {paise > 0 && !ahead ? (
                  <Text style={[styles.dayAmount, dark && styles.onDark]} numberOfLines={1}>
                    {compactINR(paise)}
                  </Text>
                ) : null}
              </View>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.footer}>
        <Text style={styles.hint}>Tap a day to see its entries</Text>
        <View style={styles.scale} accessible accessibilityLabel="Lighter is less, darker is more">
          <Text style={styles.scaleText}>Less</Text>
          {SCALE.map((share) => (
            <View
              key={share}
              style={[styles.swatch, share > 0 && { backgroundColor: tint(shade, heatAlpha(share)) }]}
            />
          ))}
          <Text style={styles.scaleText}>More</Text>
        </View>
      </View>
    </Card>
  );
}

const NUMBER_SIZE = 22;

const styles = StyleSheet.create({
  calendar: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: `${100 / 7}%`, padding: 2 },
  weekday: { textAlign: 'center', ...type.caption, paddingBottom: spacing.xs },
  day: {
    minHeight: 48,
    borderRadius: radius.sm,
    borderWidth: 2,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
    backgroundColor: colors.background,
  },
  ahead: { opacity: 0.4 },
  picked: { borderColor: colors.primary },
  number: {
    minWidth: NUMBER_SIZE,
    height: NUMBER_SIZE,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Today: the number in a forest green circle.
  today: { backgroundColor: colors.primary },
  dayNumber: { fontSize: fontSize.sm, fontWeight: '600', color: colors.text },
  dayAmount: { fontSize: fontSize.xs, color: colors.text },
  onDark: { color: colors.onPrimary },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  hint: { flexShrink: 1, ...type.caption },
  scale: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  scaleText: { ...type.caption, marginHorizontal: 2 },
  swatch: { width: 12, height: 12, borderRadius: 3, backgroundColor: colors.background },
});
