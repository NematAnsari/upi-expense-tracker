// History: every expense and income entry, with search, All / Paid / Received
// tabs and filters, in one white card like Expenses. Tap a row to edit,
// long-press to delete.
// Filters opens the side menu sheet: Sort (newest / oldest), Show (missing
// purpose, all months), Category, Mode, Bank and Amount (ranges or your own
// Min / Max). No counts on the choices: History filters in the database. While
// all months is on, an "All months ✕" chip turns it off.
// Amounts: red paid, green received.
// Shop account entries are not listed; each shop has its own page (More → Shop accounts).
// Money given and taken is not listed here; each person's page has its history.
// The one exception is a day opened from Reports ("Showing Mon, 3 Nov ✕"), which
// lists every kind of entry of that day, shop ones too, until its chip is tapped.

import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useMemo, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { Chip } from '../components/basics/Chip';
import { SegmentedControl } from '../components/basics/SegmentedControl';
import { SideScrollRow } from '../components/basics/SideScrollRow';
import { FilterButton } from '../components/sections/SearchFilterBar';
import {
  amountGroup,
  ChoiceCard,
  paymentGroups,
  pickOneGroup,
  SideFilterSheet,
} from '../components/sections/SideFilterSheet';
import { ICONS } from '../components/icons/icons';
import { MonthSelector } from '../components/sections/MonthSelector';
import { EmptyState, ErrorState, LoadingState } from '../components/basics/ScreenStates';
import { TotalsLine } from '../components/sections/TotalsLine';
import { TransactionListItem } from '../components/rows/TransactionListItem';
import { TextField } from '../components/basics/TextField';
import { colors, radius, spacing } from '../constants/theme';
import { listAccounts } from '../db/accounts';
import { listCategories } from '../db/categories';
import { listTransactions } from '../db/transactions';
import { amountBounds, isAmountOn, NO_AMOUNT } from '../domain/amountFilter';
import { countFilters, NO_FILTERS } from '../domain/filterCounts';
import { groupRepeats } from '../domain/repeats';
import { pickableCategories } from '../domain/transactionForm';
import { useDeleteTransaction } from '../hooks/useDeleteTransaction';
import { useFocusQuery } from '../hooks/useFocusQuery';
import { formatWeekdayDate, getDayRange, getMonthKey, getMonthRange } from '../utils/dates';
import { plural } from '../utils/text';

// The tabs (see listTransactions `kind`). All three leave money given and taken out.
const KIND_TABS = [
  { value: 'regular', label: 'All' },
  { value: 'paid', label: 'Paid' },
  { value: 'received', label: 'Received' },
];

// listTransactions `sort`: by date, newest or oldest first.
const SORTS = [
  { value: 'desc', label: 'Newest first', draw: ICONS.latest },
  { value: 'asc', label: 'Oldest first', draw: ICONS.oldest },
];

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

  const loader = useCallback(async () => {
    let range = allMonths ? {} : getMonthRange(monthKey);
    let listKind = kind;
    if (dayStart != null) {
      range = getDayRange(new Date(dayStart));
      // "All" on a day means every kind, so money given and taken shows too.
      listKind = kind === 'regular' ? undefined : kind;
    }
    const [transactions, categories, accounts] = await Promise.all([
      listTransactions(db, {
        ...range,
        kind: listKind,
        // Shop entries live on each shop's page; a day from Reports still shows them.
        withoutShops: dayStart == null,
        withShopPayments: dayStart != null,
        search,
        missingPurpose,
        sort,
        ...paymentFilters,
        ...amountBounds(amount),
      }),
      listCategories(db),
      listAccounts(db),
    ]);
    return { transactions, categories: pickableCategories(categories), accounts };
  }, [db, monthKey, allMonths, dayStart, kind, search, missingPurpose, sort, paymentFilters, amount]);
  const { data, error, reload } = useFocusQuery(loader);

  // Regrouped only when new data loads, not on every render.
  const rows = useMemo(() => (data ? groupRepeats(data.transactions) : []), [data]);
  const transactionCount = data?.transactions.length ?? 0;
  const paymentFilterCount = countFilters(paymentFilters) + (isAmountOn(amount) ? 1 : 0);
  // Everything set inside the sheet (shown on the Filters button).
  const sheetFilterCount = [missingPurpose, allMonths, sort === 'asc'].filter(Boolean).length + paymentFilterCount;
  const hasFilters =
    Boolean(search.trim()) || kind !== 'regular' || missingPurpose || paymentFilterCount > 0 || dayStart != null;
  // Spent and Received count expenses and income only, as on the Reports calendar.
  const spendingEntries = useMemo(
    () => (data ? data.transactions.filter((entry) => !entry.loanType && entry.shopEntry !== 'payment') : []),
    [data],
  );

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

  // The rows look like one card: the first row has the top corners, the last the bottom ones.
  const renderRow = ({ item, index }) => (
    <View style={[styles.cardRow, index === 0 && styles.cardFirst, index === rows.length - 1 && styles.cardLast]}>
      <View style={index > 0 && styles.divider}>
        <TransactionListItem group={item} onEdit={openTransaction} onDelete={deleteWithConfirm} />
      </View>
    </View>
  );

  return (
    <View style={styles.screen}>
      <View style={styles.filters}>
        <TextField
          value={search}
          onChangeText={setSearch}
          placeholder="Search by name or purpose"
          returnKeyType="search"
          clearButtonMode="while-editing"
          accessibilityLabel="Search by name or purpose"
        />

        {allMonths ? null : <MonthSelector monthKey={monthKey} onChange={changeMonth} />}

        <SegmentedControl options={KIND_TABS} value={kind} onChange={setKind} />

        <View style={styles.chipsLine}>
          <View style={styles.flex}>
            <SideScrollRow>
              {dayStart != null ? (
                <Chip label={`Showing ${formatWeekdayDate(dayStart)} ✕`} selected onPress={() => setDayStart(null)} />
              ) : null}
              {allMonths ? <Chip label="All months ✕" selected onPress={toggleAllMonths} /> : null}
            </SideScrollRow>
          </View>
          <FilterButton count={sheetFilterCount} onPress={() => setFiltersOpen(true)} />
        </View>
      </View>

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
          showLabel={
            transactionCount === 0 ? 'No entries match' : `Show ${plural(transactionCount, 'entry', 'entries')}`
          }
        />
      ) : null}

      {error ? <ErrorState onRetry={reload} /> : null}
      {!data && !error ? <LoadingState /> : null}

      {data ? (
        <FlatList
          // Repeat purchases (same name, category and day) share one row.
          data={rows}
          keyExtractor={(item) => item.key}
          contentContainerStyle={styles.list}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={
            transactionCount > 0 ? (
              <TotalsLine
                entries={spendingEntries}
                countText={plural(transactionCount, 'entry', 'entries')}
                style={styles.summary}
              />
            ) : null
          }
          renderItem={renderRow}
          ListEmptyComponent={renderEmpty()}
          // All months can be thousands of entries: draw about two screens at a time.
          initialNumToRender={12}
          maxToRenderPerBatch={12}
          windowSize={7}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  filters: {
    padding: spacing.lg,
    paddingBottom: spacing.sm,
    gap: spacing.sm,
  },
  chipsLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xl },
  // Added to TotalsLine's own text style.
  summary: { paddingVertical: spacing.sm },
  // One card made of rows (see renderRow); same look as Card.
  cardRow: { backgroundColor: colors.surface, paddingHorizontal: spacing.lg },
  cardFirst: { borderTopLeftRadius: radius.card, borderTopRightRadius: radius.card, paddingTop: spacing.sm },
  cardLast: { borderBottomLeftRadius: radius.card, borderBottomRightRadius: radius.card, paddingBottom: spacing.sm },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
});
