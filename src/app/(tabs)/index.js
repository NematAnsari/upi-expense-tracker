// Expenses tab: a dark green card with the month's totals, to-do pills, then the
// month's expenses and income grouped by day, with All / Paid / Received chips,
// search and the side menu Filters. Shop account entries are not listed (each
// shop has its own page under More); Spent still counts what was taken at shops,
// and a line under the list says how much.

import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Pressable, SectionList, StyleSheet, Text, View } from 'react-native';
import { Chip } from '../../components/basics/Chip';
import { EmptyState, ErrorState, LoadingState } from '../../components/basics/ScreenStates';
import { SideScrollRow } from '../../components/basics/SideScrollRow';
import { TextField } from '../../components/basics/TextField';
import { TextLink } from '../../components/basics/TextLink';
import { ICONS, OutlineIcon } from '../../components/icons/icons';
import { TransactionListItem } from '../../components/rows/TransactionListItem';
import { HeroCard } from '../../components/sections/HeroCard';
import { MonthSelector } from '../../components/sections/MonthSelector';
import { amountGroup, paymentGroups, pickOneGroup, SideFilterSheet } from '../../components/sections/SideFilterSheet';
import { TodoPills } from '../../components/sections/TodoPills';
import { TotalsLine } from '../../components/sections/TotalsLine';
import { colors, fontSize, opacity, radius, spacing, type } from '../../constants/theme';
import { listAccounts } from '../../db/accounts';
import { countTransactions, getLastBackupAt } from '../../db/backup';
import { listCategories } from '../../db/categories';
import { countPendingDetected } from '../../db/detected';
import { getDashboardData } from '../../db/reports';
import { listTransactions } from '../../db/transactions';
import { isAmountOn, NO_AMOUNT } from '../../domain/amountFilter';
import { dayTotals, groupByDay } from '../../domain/dayGroups';
import { countFilters, filterCounts, matchesFilters, NO_FILTERS } from '../../domain/filterCounts';
import { groupRepeats } from '../../domain/repeats';
import { pickableCategories } from '../../domain/transactionForm';
import { useDeleteTransaction } from '../../hooks/useDeleteTransaction';
import { useFocusQuery } from '../../hooks/useFocusQuery';
import { getDaysSinceLastMessage, syncDetectedPayments } from '../../services/detection';
import { daysBetween, formatMonthLabel, getMonthKey, getMonthRange } from '../../utils/dates';
import { formatINR, formatINRShort } from '../../utils/money';
import { plural } from '../../utils/text';

// A backup older than this many days is due again.
const BACKUP_EVERY_DAYS = 7;

// Below this many entries the list fits on a screen, so no search button is shown.
const SEARCH_FROM = 6;

/** True when a backup reminder is needed: there is something to back up and no backup in the last week. */
function backupDue(entryCount, lastBackupAt, now) {
  if (entryCount === 0) {
    return false;
  }
  return lastBackupAt == null || daysBetween(lastBackupAt, now) >= BACKUP_EVERY_DAYS;
}

const TABS = {
  all: { label: 'All', direction: null },
  paid: { label: 'Paid', direction: 'debit' },
  received: { label: 'Received', direction: 'credit' },
};

const SORTS = [
  { value: 'latest', label: 'Latest first', draw: ICONS.latest },
  { value: 'largest', label: 'Largest first', draw: ICONS.largest },
];

/** A round white icon button (search, filters). on: green, with a small count. */
function IconButton({ draw, spokenLabel, on, count, onPress }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={spokenLabel}
      onPress={onPress}
      style={({ pressed }) => [styles.iconButton, on && styles.iconButtonOn, pressed && styles.pressed]}
    >
      <OutlineIcon draw={draw} color={on ? colors.primary : colors.text} size={18} strokeWidth={1.9} />
      {count > 0 ? (
        <View style={styles.dot}>
          <Text style={styles.dotText}>{count}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

export default function ExpensesScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const [monthKey, setMonthKey] = useState(getMonthKey);
  const [tab, setTab] = useState('all');
  const [search, setSearch] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [sort, setSort] = useState('latest');
  const [paymentFilters, setPaymentFilters] = useState(NO_FILTERS);
  const [amount, setAmount] = useState(NO_AMOUNT);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const loader = useCallback(async () => {
    // Pick up payments captured while the app was closed before reading totals.
    await syncDetectedPayments(db);
    const month = getMonthRange(monthKey);
    const [dashboard, pendingCount, entries, categories, accounts, quietDays, entryCount, lastBackupAt] =
      await Promise.all([
        getDashboardData(db, monthKey),
        countPendingDetected(db),
        // Expenses and income only (newest first); money given and taken has its own tab,
        // and shop entries are on each shop's page.
        listTransactions(db, { startMs: month.startMs, endMs: month.endMs, kind: 'regular', withoutShops: true }),
        listCategories(db),
        listAccounts(db),
        getDaysSinceLastMessage(db),
        countTransactions(db),
        getLastBackupAt(db),
      ]);
    return {
      ...dashboard,
      pendingCount,
      entries,
      categories: pickableCategories(categories),
      accounts,
      quietDays,
      // Today's totals only make sense while looking at the current month.
      isThisMonth: monthKey === getMonthKey(),
      backupDue: backupDue(entryCount, lastBackupAt, Date.now()),
    };
  }, [db, monthKey]);
  const { data, error, reload } = useFocusQuery(loader);
  const deleteWithConfirm = useDeleteTransaction(reload);

  // Kept the same between renders, so rows that did not change are not redrawn.
  const openTransaction = useCallback(
    (transaction) => router.push({ pathname: '/transaction/[id]', params: { id: transaction.id } }),
    [router],
  );
  const openNewEntry = (params) => router.push({ pathname: '/transaction/new', params });

  // Runs only on tap. `at` makes each tap a new navigation, so History re-applies the filter.
  function reviewMissingPurpose() {
    router.navigate({ pathname: '/history', params: { filter: 'missing-purpose', month: monthKey, at: Date.now() } });
  }

  // Filtered on the phone, so typing in search is instant. The sheet's filters
  // come first, so the chip counts follow them.
  const filterCount = countFilters(paymentFilters) + (isAmountOn(amount) ? 1 : 0);
  const filteredEntries = (data?.entries ?? []).filter((entry) => matchesFilters(entry, paymentFilters, amount));
  // Tapping the selected choice again clears that filter.
  const toggleFilter = (key, value) =>
    setPaymentFilters((current) => ({ ...current, [key]: current[key] === value ? null : value }));
  function clearSheet() {
    setPaymentFilters(NO_FILTERS);
    setAmount(NO_AMOUNT);
    setSort('latest');
  }
  const entriesInTab = (name) =>
    TABS[name].direction
      ? filteredEntries.filter((entry) => entry.direction === TABS[name].direction)
      : filteredEntries;
  // Matches any part of the name or purpose, ignoring case.
  const searchTerm = search.trim().toLowerCase();
  const matchesSearch = (entry) =>
    !searchTerm ||
    (entry.merchant ?? '').toLowerCase().includes(searchTerm) ||
    (entry.purpose ?? '').toLowerCase().includes(searchTerm);
  const shownEntries = entriesInTab(tab).filter(matchesSearch);
  // How many entries each Filters choice would show: from the tab and search, before the Filters.
  const counts = filterCounts(
    (data?.entries ?? []).filter(
      (entry) => (!TABS[tab].direction || entry.direction === TABS[tab].direction) && matchesSearch(entry),
    ),
    paymentFilters,
    amount,
  );
  // Repeat purchases (same name, category and day) share one row.
  // Latest: one section per day, newest first. Largest: one list by the row's total, without day headings.
  const grouped = groupRepeats(shownEntries);
  const sections =
    sort === 'largest'
      ? grouped.length > 0
        ? [{ title: null, data: [...grouped].sort((a, b) => b.totalPaise - a.totalPaise) }]
        : []
      : groupByDay(grouped, (group) => group.items[0].occurredAt);
  const shownCountText = plural(shownEntries.length, 'entry', 'entries');
  const canSearch = filteredEntries.length >= SEARCH_FROM || Boolean(search.trim());
  const showSearch = canSearch && (searchOpen || Boolean(search.trim()));
  const sheetCount = filterCount + (sort === 'latest' ? 0 : 1);

  const monthName = formatMonthLabel(monthKey);

  function renderEmpty() {
    if (!data) {
      return null;
    }
    if (data.entries.length === 0) {
      return (
        <EmptyState
          title="Nothing here yet"
          message={`No spending or income in ${monthName}. Add your first one.`}
          actionLabel="Add expense"
          onAction={() => openNewEntry({})}
        />
      );
    }
    if (shownEntries.length === 0 && filterCount > 0) {
      return (
        <EmptyState
          art="search"
          title="No matches"
          message={`Nothing fits these filters in ${monthName}.`}
          actionLabel="Clear filters"
          onAction={clearSheet}
        />
      );
    }
    if (shownEntries.length === 0) {
      return searchTerm ? (
        <EmptyState
          art="search"
          title="No matches"
          message={`Nothing matches "${search.trim()}" in ${monthName}.`}
          actionLabel="Clear search"
          onAction={() => setSearch('')}
        />
      ) : (
        <EmptyState title="Nothing here yet" message={`No ${TABS[tab].label.toLowerCase()} entries in ${monthName}.`} />
      );
    }
    return null;
  }

  // "TODAY                −₹450.00  +₹1,000.00"
  function renderDayHeader({ section }) {
    if (!section.title) {
      return null;
    }
    const { outPaise, inPaise } = dayTotals(section.data);
    return (
      <View style={styles.dayHeader}>
        <Text style={styles.dayTitle}>{section.title}</Text>
        <View style={styles.dayTotals}>
          {outPaise > 0 ? <Text style={styles.dayOut}>−{formatINR(outPaise)}</Text> : null}
          {inPaise > 0 ? <Text style={styles.dayIn}>+{formatINR(inPaise)}</Text> : null}
        </View>
      </View>
    );
  }

  // Each day's rows look like one card: the first row has the top corners, the last the bottom ones.
  // Tap a row to edit it; a long press asks before deleting.
  const renderRow = ({ item, index, section }) => (
    <View
      style={[styles.cardRow, index === 0 && styles.cardFirst, index === section.data.length - 1 && styles.cardLast]}
    >
      <View style={index > 0 && styles.divider}>
        <TransactionListItem group={item} onEdit={openTransaction} onDelete={deleteWithConfirm} />
      </View>
    </View>
  );

  // Review comes first: those payments are not counted until added.
  const quietText = `No bank SMS for ${data?.quietDays} days`;
  const todos = data
    ? [
        data.pendingCount > 0 && {
          key: 'review',
          icon: 'review',
          text: `${data.pendingCount} to review`,
          message: `${plural(data.pendingCount, 'payment needs', 'payments need')} review`,
          onPress: () => router.push('/review-payments'),
        },
        // No bank message for days: Android may have stopped the reader.
        data.quietDays != null && {
          key: 'detection',
          icon: 'detection',
          text: `No SMS for ${data.quietDays} days`,
          message: `${quietText}. Payment detection may have stopped`,
          onPress: () => router.push('/payment-detection'),
        },
        data.missingPurposeCount > 0 && {
          key: 'purpose',
          icon: 'purpose',
          text: `${data.missingPurposeCount} need a purpose`,
          message: `${plural(data.missingPurposeCount, 'expense needs', 'expenses need')} a purpose`,
          onPress: reviewMissingPurpose,
        },
        data.backupDue && {
          key: 'backup',
          icon: 'backup',
          text: 'Backup due',
          message: 'Backup due. Back up now',
          onPress: () => router.push('/backup'),
        },
      ].filter(Boolean)
    : [];

  const header = (
    <View style={styles.header}>
      <MonthSelector monthKey={monthKey} onChange={setMonthKey} />

      {error ? (
        <ErrorState
          title="Could not load"
          message="Something went wrong while loading your entries."
          onRetry={reload}
        />
      ) : null}
      {!data && !error ? <LoadingState /> : null}

      {data ? (
        <>
          <HeroCard
            title={monthName}
            spent={data.monthTotals}
            received={data.receivedTotals}
            todaySpent={data.isThisMonth ? data.todayTotals.totalPaise : null}
            todayReceived={data.isThisMonth ? data.todayReceived.totalPaise : null}
            onAddExpense={() => openNewEntry({})}
            onAddIncome={() => openNewEntry({ direction: 'credit' })}
          />
          <TodoPills items={todos} />

          {data.entries.length > 0 ? (
            <>
              <View style={styles.toolbar}>
                <View style={styles.tabs}>
                  <SideScrollRow>
                    {Object.entries(TABS).map(([value, { label }]) => (
                      <Chip
                        key={value}
                        label={`${label} ${entriesInTab(value).length}`}
                        selected={tab === value}
                        onPress={() => setTab(value)}
                      />
                    ))}
                  </SideScrollRow>
                </View>
                {canSearch ? (
                  <IconButton
                    draw={ICONS.search}
                    spokenLabel={showSearch ? 'Hide search' : 'Search'}
                    on={showSearch}
                    onPress={() => {
                      if (showSearch) {
                        setSearch('');
                      }
                      setSearchOpen(!showSearch);
                    }}
                  />
                ) : null}
                <IconButton
                  draw={ICONS.filter}
                  spokenLabel={sheetCount > 0 ? `Filters, ${sheetCount} on` : 'Filters'}
                  on={sheetCount > 0}
                  count={sheetCount}
                  onPress={() => setFiltersOpen(true)}
                />
              </View>
              {showSearch ? (
                <TextField
                  value={search}
                  onChangeText={setSearch}
                  placeholder="Search by name or purpose"
                  returnKeyType="search"
                  autoCorrect={false}
                  autoFocus={!search}
                  accessibilityLabel="Search by name or purpose"
                />
              ) : null}
              {filterCount > 0 ? <TotalsLine entries={shownEntries} countText={shownCountText} /> : null}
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
                  ...paymentGroups({
                    filters: paymentFilters,
                    onToggle: toggleFilter,
                    categories: data.categories,
                    accounts: data.accounts,
                    counts,
                  }),
                  amountGroup({ amount, onAmount: setAmount, counts }),
                ]}
                showLabel={shownEntries.length === 0 ? 'No entries match' : `Show ${shownCountText}`}
              />
            </>
          ) : null}
        </>
      ) : null}
    </View>
  );

  const footer = data ? (
    <View style={styles.footer}>
      {/* Spent counts shop entries, but the list does not show them. */}
      {data.shopSpentPaise > 0 ? (
        <Text style={styles.hint}>Includes {formatINRShort(data.shopSpentPaise)} from shops</Text>
      ) : null}
      {data.entries.length > 0 ? (
        <View style={styles.viewAll}>
          <TextLink label="View all in History ›" onPress={() => router.navigate('/history')} />
        </View>
      ) : null}
    </View>
  ) : null;

  return (
    <SectionList
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      sections={data ? sections : []}
      keyExtractor={(item) => item.key}
      renderItem={renderRow}
      renderSectionHeader={renderDayHeader}
      stickySectionHeadersEnabled={false}
      ListHeaderComponent={header}
      ListFooterComponent={footer}
      ListEmptyComponent={renderEmpty()}
      // Draw about two screens of rows at a time; more as you scroll.
      initialNumToRender={12}
      maxToRenderPerBatch={12}
      windowSize={7}
    />
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: opacity.pressed },
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingBottom: spacing.xl },
  header: { gap: spacing.lg, marginBottom: spacing.xs },
  footer: { gap: spacing.lg, marginTop: spacing.lg },
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  tabs: { flex: 1 },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  iconButtonOn: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  dot: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
  },
  dotText: { fontSize: fontSize.xs, fontWeight: '700', color: colors.onPrimary },
  dayHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingTop: spacing.lg,
    paddingBottom: spacing.sm,
    paddingHorizontal: spacing.xs,
  },
  dayTitle: { ...type.sectionLabel, textTransform: 'uppercase', letterSpacing: 0.5 },
  dayTotals: { flexDirection: 'row', gap: spacing.sm },
  dayOut: { fontSize: fontSize.sm, fontWeight: '600', color: colors.expense },
  dayIn: { fontSize: fontSize.sm, fontWeight: '600', color: colors.income },
  // One card per day, made of rows (see renderRow); same look as Card.
  cardRow: { backgroundColor: colors.surface, paddingHorizontal: spacing.lg },
  cardFirst: { borderTopLeftRadius: radius.card, borderTopRightRadius: radius.card, paddingTop: spacing.sm },
  cardLast: { borderBottomLeftRadius: radius.card, borderBottomRightRadius: radius.card, paddingBottom: spacing.sm },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  hint: type.hint,
  viewAll: { alignItems: 'center' },
});
