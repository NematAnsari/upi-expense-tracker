// Reports > Days: plain facts worked out from a month's day totals (the list
// from getDailyTotals). Only days up to today count, so this month's average
// is not pulled down by days that have not happened yet.

import { formatShortMonth, getMonthKey } from '../utils/dates.js';

export const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** The days that have started by todayStart (every day of a past month). */
const daysSoFar = (days, todayStart) => days.filter((day) => day.startMs <= todayStart);

/** An average to the nearest rupee, so it reads "₹520", not "₹519.67". */
const averageRupees = (totalPaise, count) => (count > 0 ? Math.round(totalPaise / count / 100) * 100 : 0);

/**
 * The three quick facts for one kind (spent, received, given or taken):
 * { perDayPaise, biggest: { startMs, paise } | null, emptyDays, dayCount }.
 * perDayPaise: the total so far over the days so far, to the rupee.
 * emptyDays: days so far with nothing. dayCount: the days so far.
 */
export function quickFacts(days, kind, todayStart) {
  const counted = daysSoFar(days, todayStart);
  const totalPaise = counted.reduce((sum, day) => sum + day[kind].paise, 0);
  let biggest = null;
  for (const day of counted) {
    if (day[kind].paise > (biggest?.paise ?? 0)) {
      biggest = { startMs: day.startMs, paise: day[kind].paise };
    }
  }
  return {
    perDayPaise: averageRupees(totalPaise, counted.length),
    biggest,
    emptyDays: counted.filter((day) => day[kind].paise === 0).length,
    dayCount: counted.length,
  };
}

/**
 * The average on each weekday so far (to the rupee), Sunday first: { averages: [7 paise], top }.
 * top: the weekday (0 Sunday to 6 Saturday) with the highest average, or null if all are 0.
 */
export function weekdayAverages(days, kind, todayStart) {
  const sums = Array(7).fill(0);
  const counts = Array(7).fill(0);
  for (const day of daysSoFar(days, todayStart)) {
    const weekday = new Date(day.startMs).getDay();
    sums[weekday] += day[kind].paise;
    counts[weekday] += 1;
  }
  const averages = sums.map((sum, weekday) => averageRupees(sum, counts[weekday]));
  const highest = Math.max(...averages);
  return { averages, top: highest > 0 ? averages.indexOf(highest) : null };
}

// The first day of each week; the last week runs to the end of the month.
const WEEK_STARTS = [1, 8, 15, 22];

/**
 * The month in four weeks: 1 to 7, 8 to 14, 15 to 21, 22 to the end.
 * Each: { label: '1 to 7 Dec', startMs, paise, count, ahead }. ahead: the week has not started.
 */
export function weekTotals(days, kind, todayStart) {
  const month = formatShortMonth(getMonthKey(new Date(days[0].startMs)));
  return WEEK_STARTS.map((firstDay, index) => {
    const lastDay = index < WEEK_STARTS.length - 1 ? WEEK_STARTS[index + 1] - 1 : days.length;
    const inWeek = days.filter((day) => day.day >= firstDay && day.day <= lastDay);
    return {
      label: `${firstDay} to ${lastDay} ${month}`,
      startMs: inWeek[0].startMs,
      paise: inWeek.reduce((sum, day) => sum + day[kind].paise, 0),
      count: inWeek.reduce((sum, day) => sum + day[kind].count, 0),
      ahead: inWeek[0].startMs > todayStart,
    };
  });
}
