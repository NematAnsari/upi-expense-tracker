// Reports tab. Month / Days / Year as chips, then the month or year arrows.
//   Month: the mint card read in one go ("You spent", the change from last
//   month, a bar split by category, Received and Saved; see MonthStoryCard),
//   Where it went as bars (top 5 first; tap one for its entries in History),
//   then Given & Taken (all time, never part of spending).
//   Days: kind chips, the mint card with the total and three quick facts, the
//   heat calendar, the tapped day's entries, then By weekday and Week by week.
//   Year: the mint card with the 12 bars, then the month lines; tap a month to
//   open it in Month (see YearReport).
// Amounts: red paid, green received.

import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Amount } from '../../components/basics/Amount';
import { Card } from '../../components/basics/Card';
import { Chip } from '../../components/basics/Chip';
import { EmptyState, ErrorState, LoadingState } from '../../components/basics/ScreenStates';
import { SideScrollRow } from '../../components/basics/SideScrollRow';
import { TextLink } from '../../components/basics/TextLink';
import { ICONS, OutlineIcon } from '../../components/icons/icons';
import { CategoryBars } from '../../components/sections/CategoryBars';
import { DayEntriesCard } from '../../components/sections/DayEntriesCard';
import { DayTotalCard } from '../../components/sections/DayTotalCard';
import { DAY_KIND_OPTIONS, HeatCalendar } from '../../components/sections/HeatCalendar';
import { MonthSelector } from '../../components/sections/MonthSelector';
import { MonthStoryCard } from '../../components/sections/MonthStoryCard';
import { WeekByWeek } from '../../components/sections/WeekByWeek';
import { WeekdayPattern } from '../../components/sections/WeekdayPattern';
import { YearReport, YearSelector } from '../../components/sections/YearReport';
import { colors, layout, radius, size, spacing, type } from '../../constants/theme';
import { getPeopleBalances } from '../../db/people';
import { getDailyTotals, getMonthlyReport, getYearTotals } from '../../db/reports';
import { listTransactions } from '../../db/transactions';
import { BALANCE_TEXT } from '../../domain/people';
import { useFocusQuery } from '../../hooks/useFocusQuery';
import { formatMonthLabel, getDayRange, getMonthKey, parseMonthKey } from '../../utils/dates';

const VIEWS = [
  { value: 'month', label: 'Month' },
  { value: 'days', label: 'Days' },
  { value: 'year', label: 'Year' },
];

// The Given & Taken lines: a soft round arrow, the label, the amount (or the zero text).
const BALANCE_SIDES = [
  { key: 'toReceivePaise', label: BALANCE_TEXT.toReceive, direction: 'credit', zeroText: 'Nothing to receive' },
  { key: 'toReturnPaise', label: BALANCE_TEXT.toReturn, direction: 'debit', zeroText: 'Nothing to return' },
];

/** "(↙) Money to receive        ₹57,000.00", or the zero text. */
function BalanceLine({ label, paise, direction, zeroText, first }) {
  const credit = direction === 'credit';
  return (
    <View style={[styles.balanceLine, !first && styles.divider]}>
      <View style={[styles.badge, { backgroundColor: credit ? colors.incomeSoft : colors.expenseSoft }]}>
        <OutlineIcon
          draw={credit ? ICONS.arrowIn : ICONS.arrowOut}
          color={credit ? colors.income : colors.expense}
          size={size.iconSmall}
          strokeWidth={2.4}
        />
      </View>
      <Text style={styles.balanceLabel}>{label}</Text>
      {paise > 0 ? (
        <Amount paise={paise} direction={direction} size="lg" />
      ) : (
        <Text style={styles.zero}>{zeroText}</Text>
      )}
    </View>
  );
}

export default function ReportsScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const [monthKey, setMonthKey] = useState(getMonthKey);
  const [view, setView] = useState('month');
  // The year shown in the Year view; lazy, so the clock is read only once.
  const [year, setYear] = useState(() => new Date().getFullYear());
  const [dayKind, setDayKind] = useState('spent');
  // The tapped day in the calendar (its start time), or null.
  const [pickedDay, setPickedDay] = useState(null);

  const loader = useCallback(async () => {
    const [monthly, balances, days, yearMonths] = await Promise.all([
      getMonthlyReport(db, monthKey),
      getPeopleBalances(db),
      getDailyTotals(db, monthKey),
      getYearTotals(db, year),
    ]);
    // Read here, not during render, so the Year and Days views know what is still ahead.
    const thisMonthKey = getMonthKey();
    const todayStart = getDayRange().startMs;
    return { ...monthly, balances, days, year, yearMonths, thisMonthKey, todayStart };
  }, [db, monthKey, year]);
  const { data: report, error, reload } = useFocusQuery(loader);

  // The tapped day's entries, as History shows that day. Reloads on focus, so an edit shows.
  const dayLoader = useCallback(async () => {
    if (pickedDay == null) {
      return null;
    }
    const entries = await listTransactions(db, { ...getDayRange(new Date(pickedDay)), withShopPayments: true });
    return { dayStart: pickedDay, entries };
  }, [db, pickedDay]);
  const { data: dayData } = useFocusQuery(dayLoader);
  // Null while a newly tapped day loads, so the last day's entries never show under it.
  const dayEntries = dayData?.dayStart === pickedDay ? dayData.entries : null;

  // Runs only on tap. `at` makes each tap a new navigation, so History re-applies the filter.
  function openCategory(categoryId) {
    router.navigate({
      pathname: '/history',
      params: { filter: 'category', categoryId, month: monthKey, at: Date.now() },
    });
  }

  function openDay(dayStart) {
    router.navigate({ pathname: '/history', params: { filter: 'day', dayStart, at: Date.now() } });
  }

  function openEntry(entry) {
    router.push({ pathname: '/transaction/[id]', params: { id: entry.id } });
  }

  function changeMonth(nextMonthKey) {
    setMonthKey(nextMonthKey);
    setPickedDay(null);
  }

  function changeView(nextView) {
    // Year opens on the year of the month you were looking at.
    if (nextView === 'year') {
      setYear(parseMonthKey(monthKey).year);
    }
    setView(nextView);
  }

  // Tapping a month in the Year view opens it in the Month view.
  function openMonth(nextMonthKey) {
    changeMonth(nextMonthKey);
    setView('month');
  }

  function renderMonth() {
    return (
      <>
        <MonthStoryCard report={report} />

        <View style={styles.section}>
          <Text style={styles.sectionTitle} accessibilityRole="header">
            Where it went
          </Text>
          {report.count === 0 ? (
            <EmptyState
              title="No expenses this month"
              message={`Spending for ${formatMonthLabel(report.monthKey)} shows here once you add an expense.`}
            />
          ) : (
            <CategoryBars categories={report.categories} totalPaise={report.totalPaise} onOpen={openCategory} />
          )}
        </View>

        {/* Kept apart from the spending above: these are not spending or income. */}
        {report.balances.people.length > 0 ? (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle} accessibilityRole="header">
                Given & Taken
              </Text>
              <TextLink label="View all ›" onPress={() => router.navigate('/given-taken')} />
            </View>
            <Card>
              {BALANCE_SIDES.map((side, index) => (
                <BalanceLine
                  key={side.key}
                  label={side.label}
                  paise={report.balances[side.key]}
                  direction={side.direction}
                  zeroText={side.zeroText}
                  first={index === 0}
                />
              ))}
            </Card>
            <Text style={styles.note}>All time, not spending.</Text>
          </View>
        ) : null}
      </>
    );
  }

  function renderDays() {
    const picked = report.days.find((day) => day.startMs === pickedDay);
    return (
      <>
        <SideScrollRow>
          {DAY_KIND_OPTIONS.map((option) => (
            <Chip
              key={option.value}
              label={option.label}
              selected={dayKind === option.value}
              onPress={() => setDayKind(option.value)}
            />
          ))}
        </SideScrollRow>
        <DayTotalCard days={report.days} kind={dayKind} monthKey={report.monthKey} todayStart={report.todayStart} />
        <HeatCalendar
          days={report.days}
          kind={dayKind}
          todayStart={report.todayStart}
          selected={pickedDay}
          onSelect={setPickedDay}
        />
        {picked ? (
          <DayEntriesCard day={picked} entries={dayEntries} onOpenEntry={openEntry} onOpenDay={openDay} />
        ) : null}
        <WeekdayPattern days={report.days} kind={dayKind} todayStart={report.todayStart} />
        <WeekByWeek days={report.days} kind={dayKind} todayStart={report.todayStart} />
      </>
    );
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <SideScrollRow>
        {VIEWS.map((option) => (
          <Chip
            key={option.value}
            label={option.label}
            selected={view === option.value}
            onPress={() => changeView(option.value)}
          />
        ))}
      </SideScrollRow>
      {view === 'year' ? (
        <YearSelector
          year={year}
          currentYear={report ? parseMonthKey(report.thisMonthKey).year : year}
          onChange={setYear}
        />
      ) : (
        <MonthSelector monthKey={monthKey} onChange={changeMonth} />
      )}

      {error ? <ErrorState onRetry={reload} /> : null}
      {!report && !error ? <LoadingState /> : null}

      {report && view === 'month' ? renderMonth() : null}
      {report && view === 'days' ? renderDays() : null}
      {report && view === 'year' ? (
        <YearReport
          year={report.year}
          months={report.yearMonths}
          thisMonthKey={report.thisMonthKey}
          onOpenMonth={openMonth}
        />
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: layout.screen,
  section: { gap: spacing.sm },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: type.sectionLabel,
  note: type.muted,
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  balanceLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
  badge: { width: 28, height: 28, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  balanceLabel: { flex: 1, ...type.body },
  zero: type.muted,
});
