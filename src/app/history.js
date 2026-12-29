// History: every expense and income entry of a month (or all months).
//   Top: a search box with a round Filters button, the month arrows, the mint
//   card with Spent and Received for the view, then All / Paid / Received tabs.
//   Below: one white card per day; the day's title and totals stay on top
//   while scrolling. Tap a row to edit, long-press to delete.
// The card counts the whole view (month, search and Filters); the tabs only
// narrow the list under it, so they filter on the phone.
// Filters opens the side menu sheet: Sort (newest / oldest), Show (missing
// purpose, all months), Category, Mode, Bank and Amount (ranges or your own
// Min / Max). No counts on the choices: History filters in the database. While
// all months is on, an "All months ✕" chip takes the place of the month arrows.
// Amounts: red paid, green received.
// Shop account entries are not listed; each shop has its own page (More → Shop accounts).
// Items taken at shops still count in Spent (as on Expenses and Reports), with a
// grey line "Includes ₹1,500 from shops" under the card.
// Money given and taken is not listed here; each person's page has its history.
// The one exception is a day opened from Reports ("Showing Mon, 3 Nov ✕" in place
// of the month arrows), which lists every kind of entry of that day, shop ones
// too, until its chip is tapped. Its Paid and Received tabs still show only
// expenses and income (not shop payments), like the card above them.

import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useMemo, useState } from 'react';
import { SectionList, StyleSheet, Text, View } from 'react-native';
import { Chip } from '../components/basics/Chip';
import { RoundIconButton } from '../components/basics/RoundIconButton';
import { EmptyState, ErrorState, LoadingState } from '../components/basics/ScreenStates';
import { SegmentedControl } from '../components/basics/SegmentedControl';
import { TextField } from '../components/basics/TextField';
import { ICONS } from '../components/icons/icons';
import { TransactionListItem } from '../components/rows/TransactionListItem';
import { DayHeader } from '../components/sections/DayHeader';
import { HeroCard } from '../components/sections/HeroCard';
import { MonthSelector } from '../components/sections/MonthSelector';
import {
  amountGroup,
  ChoiceCard,
  paymentGroups,
  pickOneGroup,
  SideFilterSheet,
} from '../components/sections/SideFilterSheet';
import { colors, radius, spacing, type } from '../constants/theme';
import { listAccounts } from '../db/accounts';
import { listCategories } from '../db/categories';
import { listTransactions } from '../db/transactions';
import { amountBounds, isAmountOn, NO_AMOUNT } from '../domain/amountFilter';
import { groupByDay } from '../domain/dayGroups';
import { countFilters, filtersWithoutGoneAccount, NO_FILTERS } from '../domain/filterCounts';
import { groupRepeats } from '../domain/repeats';
import { pickableCategories } from '../domain/transactionForm';
import { useDeleteTransaction } from '../hooks/useDeleteTransaction';
import { useFocusQuery } from '../hooks/useFocusQuery';
import { useSettledValue } from '../hooks/useSettledValue';
import { useToday } from '../hooks/useToday';
import { formatMonthLabel, formatWeekdayDate, getDayRange, getMonthKey, getMonthRange } from '../utils/dates';
import { formatINRShort } from '../utils/money';
import { plural } from '../utils/text';

// The tabs. All: every entry the view loaded. Paid and Received: expenses or
// income in that direction, never money given or taken or a shop payment (only
// a day from Reports loads those).
const TABS = {
  regular: { label: 'All', direction: null },
  paid: { label: 'Paid', direction: 'debit' },
  received: { label: 'Received', direction: 'credit' },
};
const TAB_OPTIONS = Object.entries(TABS).map(([value, { label }]) => ({ value, label }));

// listTransactions `sort`: by date, newest or oldest first.
const SORTS = [
  { value: 'desc', label: 'Newest first', draw: ICONS.latest },
  { value: 'asc', label: 'Oldest first', draw: ICONS.oldest },
];

function totalOf(entries, direction) {
  return entries.filter((entry) => entry.direction === direction).reduce((sum, entry) => sum + entry.amountPaise, 0);
}

export default function HistoryScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const params = useLocalSearchParams();
  const [search, setSearch] = useState('');
  const [monthKey, setMonthKey] = useState(getMonthKey);
  const [allMonths, setAllMonths] = useState(false);
  const [kind, setKind] = useState('regular');
  const [missingPurpose, setMissingPurpose] = useState(false);
  const [paymentFilters, setPaymentFilters] = useState(NO_FILTERS);
  const [amount, setAmount] = useState(NO_AMOUNT);
  const [sort, setSort] = useState('desc');
  const [filtersOpen, setFiltersOpen] = useState(false);
  // Start of the one day being shown, or null for the normal month view.
  const [dayStart, setDayStart] = useState(null);

  // Links from Expenses (missing purpose) and Reports (a category or a day) set filters.
  // Applied while rendering, not in an effect, so the old list never flashes.
  const [appliedLinkAt, setAppliedLinkAt] = useState(null);
  if (params.filter && params.at !== appliedLinkAt) {
    setAppliedLinkAt(params.at);
    const linkedDay = params.filter === 'day' ? getDayRange(new Date(Number(params.dayStart))).startMs : null;
    setDayStart(linkedDay);
    if (linkedDay != null) {
      setMonthKey(getMonthKey(new Date(linkedDay)));
      setAllMonths(false);
    }
    // A category shows money paid only.
    setKind(params.filter === 'category' ? 'paid' : 'regular');
    setPaymentFilters(
      params.filter === 'category' ? { ...NO_FILTERS, categoryId: Number(params.categoryId) } : NO_FILTERS,
    );
    setMissingPurpose(params.filter === 'missing-purpose');
    setAmount(NO_AMOUNT);
    setSearch('');
    if (params.month) {
      setMonthKey(params.month);
      setAllMonths(false);
    }
  }

  // What you type (search, Min / Max ₹) is read from the database once typing pauses, not on every letter.
  // An emptied box counts at once, so Clear filters reads the database once, not twice.
  const settledSearch = useSettledValue(search);
  const settledAmount = useSettledValue(amount);
  const searchText = search ? settledSearch : '';
  const amountTyped = isAmountOn(amount) ? settledAmount : NO_AMOUNT;
  const today = useToday();

  const loader = useCallback(async () => {
    let range = allMonths ? {} : getMonthRange(monthKey);
    // Expenses and income; a day from Reports loads every kind, shop entries too.
    let listKind = 'regular';
    if (dayStart != null) {
      range = getDayRange(new Date(dayStart));
      listKind = undefined;
    }
    const [transactions, categories, accounts] = await Promise.all([
      listTransactions(db, {
        ...range,
        kind: listKind,
        // Items taken at shops load for Spent (not listed, see listed below); payments to
        // shops only for a day from Reports, which lists every kind.
        withShopPayments: dayStart != null,
        search: searchText,
        missingPurpose,
        sort,
        ...paymentFilters,
        ...amountBounds(amountTyped),
      }),
      listCategories(db),
      listAccounts(db),
    ]);
    // A hidden category stays a choice while it is the filter (a link from Reports), so it can be seen and cleared.
    return {
      transactions,
      categories: pickableCategories(categories, [paymentFilters.categoryId]),
      accounts,
      dayView: dayStart != null,
    };
  }, [db, monthKey, allMonths, dayStart, searchText, missingPurpose, sort, paymentFilters, amountTyped]);
  const { data, error, reload } = useFocusQuery(loader);
  // A bank merged or deleted on Bank accounts stops filtering (it is no longer a choice).
  const withoutGoneAccount = data ? filtersWithoutGoneAccount(paymentFilters, data.accounts) : null;
  if (withoutGoneAccount) {
    setPaymentFilters(withoutGoneAccount);
  }

  const entries = useMemo(() => data?.transactions ?? [], [data]);
  // The rows: shop items are on each shop's page, except on a day from Reports.
  // Decided by the loaded data, so the old list never flashes while a new view loads.
  const listed = useMemo(
    () => (data?.dayView ? entries : entries.filter((entry) => !entry.shopEntry)),
    [data, entries],
  );
  const shown = useMemo(() => {
    const { direction } = TABS[kind];
    return direction
      ? listed.filter((entry) => !entry.loanType && entry.shopEntry !== 'payment' && entry.direction === direction)
      : listed;
  }, [listed, kind]);
  // Repeat purchases (same name, category and day) share one row; one section per day.
  // Regrouped only when the list changes, not on every render.
  const sections = useMemo(
    () => groupByDay(groupRepeats(shown), (group) => group.items[0].occurredAt, today),
    [shown, today],
  );
  // Spent and Received count expenses and income only, as on the Reports calendar.
  const spendingEntries = useMemo(
    () => entries.filter((entry) => !entry.loanType && entry.shopEntry !== 'payment'),
    [entries],
  );
  // Items taken at shops in Spent but not in the rows (0 on a day from Reports, which lists them).
  const shopSpentPaise = useMemo(
    () =>
      data?.dayView
        ? 0
        : totalOf(
            entries.filter((entry) => entry.shopEntry === 'purchase'),
            'debit',
          ),
    [data, entries],
  );

  const paymentFilterCount = countFilters(paymentFilters) + (isAmountOn(amount) ? 1 : 0);
  // Everything set inside the sheet (the badge on the Filters button).
  const sheetFilterCount = [missingPurpose, allMonths, sort === 'asc'].filter(Boolean).length + paymentFilterCount;
  const hasFilters =
    Boolean(search.trim()) || kind !== 'regular' || missingPurpose || paymentFilterCount > 0 || dayStart != null;
  const shownCountText = plural(shown.length, 'entry', 'entries');
  let viewName = formatMonthLabel(monthKey);
  if (dayStart != null) {
    viewName = formatWeekdayDate(dayStart);
  } else if (allMonths) {
    viewName = 'All months';
  }

  const deleteWithConfirm = useDeleteTransaction(reload);
  // Kept the same between renders, so rows that did not change are not redrawn.
  const openTransaction = useCallback(
    (transaction) => router.push({ pathname: '/transaction/[id]', params: { id: transaction.id } }),
    [router],
  );
  // Tapping the selected choice again clears that filter.
  const toggleFilter = (key, value) =>
    setPaymentFilters((current) => ({ ...current, [key]: current[key] === value ? null : value }));

  function clearFilters() {
    setSearch('');
    setKind('regular');
    setMissingPurpose(false);
    setPaymentFilters(NO_FILTERS);
    setAmount(NO_AMOUNT);
    setDayStart(null);
  }

  // Picking another month or all months leaves the one-day view.
  function changeMonth(nextMonthKey) {
    setMonthKey(nextMonthKey);
    setDayStart(null);
  }

  function toggleAllMonths() {
    setAllMonths(!allMonths);
    setDayStart(null);
  }

  function clearSheet() {
    setMissingPurpose(false);
    setAllMonths(false);
    setSort('desc');
    setPaymentFilters(NO_FILTERS);
    setAmount(NO_AMOUNT);
  }

  function renderEmpty() {
    if (!data) {
      return null;
    }
    // The view has entries, just none on this tab: only the tab goes back to All.
    if (listed.length > 0) {
      return (
        <EmptyState
          art="search"
          title={`Nothing under ${TABS[kind].label}`}
          actionLabel="Show all"
          onAction={() => setKind('regular')}
        />
      );
    }
    if (missingPurpose && !search.trim() && paymentFilterCount === 0) {
      return (
        <EmptyState
          title="All caught up"
          message="Every expense in this view has a purpose."
          actionLabel="Show all entries"
          onAction={clearFilters}
        />
      );
    }
    if (hasFilters) {
      return (
        <EmptyState
          art="search"
          title="No matching entries"
          message="Try a different search or filter."
          actionLabel="Clear filters"
          onAction={clearFilters}
        />
      );
    }
    return (
      <EmptyState
        title="No entries yet"
        message={allMonths ? 'Money you pay or receive will appear here.' : 'Nothing recorded for this month.'}
        actionLabel="Add entry"
        onAction={() => router.push('/transaction/new')}
      />
    );
  }

  // The month arrows, or a chip for a day from Reports or all months (tap it to go back to the month).
  let monthLine = <MonthSelector monthKey={monthKey} onChange={changeMonth} />;
  if (dayStart != null) {
    monthLine = (
      <View style={styles.chipLine}>
        <Chip
          label={`Showing ${formatWeekdayDate(dayStart)} ✕`}
          spokenLabel={`Showing ${formatWeekdayDate(dayStart)}. Tap to go back to the month`}
          selected
          onPress={() => setDayStart(null)}
        />
      </View>
    );
  } else if (allMonths) {
    monthLine = (
      <View style={styles.chipLine}>
        <Chip
          label="All months ✕"
          spokenLabel="All months. Tap to go back to the month"
          selected
          onPress={toggleAllMonths}
        />
      </View>
    );
  }

  const header = (
    <View style={styles.header}>
      <View style={styles.toolbar}>
        <View style={styles.flex}>
          <TextField
            value={search}
            onChangeText={setSearch}
            placeholder="Search by name or purpose"
            returnKeyType="search"
            autoCorrect={false}
            accessibilityLabel="Search by name or purpose"
          />
        </View>
        <RoundIconButton
          draw={ICONS.filter}
          spokenLabel={sheetFilterCount > 0 ? `Filters, ${sheetFilterCount} on` : 'Filters'}
          on={sheetFilterCount > 0}
          count={sheetFilterCount}
          // The sheet needs the categories and accounts, so it opens once they are loaded.
          onPress={() => data && setFiltersOpen(true)}
        />
      </View>

      {monthLine}

      {error ? <ErrorState onRetry={reload} /> : null}
      {!data && !error ? <LoadingState /> : null}

      {data ? (
        <>
          <HeroCard
            title={listed.length > 0 ? `${viewName} · ${plural(listed.length, 'entry', 'entries')}` : viewName}
            halves={[
              { label: 'Spent', way: 'out', paise: totalOf(spendingEntries, 'debit') },
              { label: 'Received', way: 'in', paise: totalOf(spendingEntries, 'credit') },
            ]}
          />
          {shopSpentPaise > 0 ? (
            <Text style={styles.hint}>Includes {formatINRShort(shopSpentPaise)} from shops</Text>
          ) : null}
          <SegmentedControl options={TAB_OPTIONS} value={kind} onChange={setKind} />
        </>
      ) : null}
    </View>
  );

  // "TODAY   −₹450.00  +₹1,000.00". It stays on top while scrolling, so it gets the screen color.
  const renderDayHeader = ({ section }) => (
    <View style={styles.dayHeader}>
      <DayHeader title={section.title} rows={section.data} />
    </View>
  );

  // Each day's rows look like one card: the first row has the top corners, the last the bottom ones.
  const renderRow = ({ item, index, section }) => (
    <View
      style={[styles.cardRow, index === 0 && styles.cardFirst, index === section.data.length - 1 && styles.cardLast]}
    >
      <View style={index > 0 && styles.divider}>
        <TransactionListItem group={item} onEdit={openTransaction} onDelete={deleteWithConfirm} />
      </View>
    </View>
  );

  return (
    <>
      <SectionList
        style={styles.screen}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        sections={data ? sections : []}
        keyExtractor={(item) => item.key}
        renderItem={renderRow}
        renderSectionHeader={renderDayHeader}
        stickySectionHeadersEnabled
        ListHeaderComponent={header}
        ListEmptyComponent={renderEmpty()}
        // All months can be thousands of entries: draw about two screens at a time.
        initialNumToRender={12}
        maxToRenderPerBatch={12}
        windowSize={7}
      />
      {data ? (
        <SideFilterSheet
          visible={filtersOpen}
          onClose={() => setFiltersOpen(false)}
          onClear={clearSheet}
          startGroup="category"
          groups={[
            pickOneGroup({
              key: 'sort',
              label: 'Sort',
              draw: ICONS.largest,
              options: SORTS,
              value: sort,
              onSelect: setSort,
            }),
            {
              key: 'show',
              label: 'Show',
              draw: ICONS.notes,
              on: missingPurpose || allMonths,
              choices: [
                <ChoiceCard
                  key="purpose"
                  label="Missing purpose"
                  draw={ICONS.pencil}
                  several
                  selected={missingPurpose}
                  onPress={() => setMissingPurpose(!missingPurpose)}
                />,
                <ChoiceCard
                  key="months"
                  label="All months"
                  draw={ICONS.date}
                  several
                  selected={allMonths}
                  onPress={toggleAllMonths}
                />,
              ],
            },
            ...paymentGroups({
              filters: paymentFilters,
              onToggle: toggleFilter,
              categories: data.categories,
              accounts: data.accounts,
            }),
            amountGroup({ amount, onAmount: setAmount }),
          ]}
          showLabel={shown.length === 0 ? 'No entries match' : `Show ${shownCountText}`}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingBottom: spacing.xl },
  header: { gap: spacing.md, marginBottom: spacing.xs },
  flex: { flex: 1 },
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  chipLine: { flexDirection: 'row' },
  dayHeader: { backgroundColor: colors.background },
  hint: type.hint,
  // One card per day, made of rows (see renderRow); same look as Card.
  cardRow: { backgroundColor: colors.surface, paddingHorizontal: spacing.lg },
  cardFirst: { borderTopLeftRadius: radius.card, borderTopRightRadius: radius.card, paddingTop: spacing.sm },
  cardLast: { borderBottomLeftRadius: radius.card, borderBottomRightRadius: radius.card, paddingBottom: spacing.sm },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
});
