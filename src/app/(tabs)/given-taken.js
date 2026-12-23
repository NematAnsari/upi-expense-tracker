// Given & Taken tab: the dark green card (to receive, to return, today's lines,
// Gave money / Took money), Given / Taken chips with round Search and Filters
// buttons, then people with money open (the amount left and a round ↩ button to
// record money back) and settled people in their own card. Tap a person for
// every detail. Kept apart from the Expenses tab: none of this is spending or income.

import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Card } from '../../components/basics/Card';
import { Chip } from '../../components/basics/Chip';
import { RoundIconButton } from '../../components/basics/RoundIconButton';
import { EmptyState, ErrorState, LoadingState } from '../../components/basics/ScreenStates';
import { SideScrollRow } from '../../components/basics/SideScrollRow';
import { TextField } from '../../components/basics/TextField';
import { OpenPersonRow, SettledPersonRow } from '../../components/rows/PersonRows';
import { ICONS } from '../../components/icons/icons';
import { HeroCard } from '../../components/sections/HeroCard';
import { amountGroup, pickOneGroup, SideFilterSheet } from '../../components/sections/SideFilterSheet';
import { colors, layout, spacing, type } from '../../constants/theme';
import { getPeopleBalances } from '../../db/people';
import { amountBounds, inAmountBounds, isAmountOn, NO_AMOUNT } from '../../domain/amountFilter';
import { filterPeople, PEOPLE_SHOW, PEOPLE_SORTS, personLists, returnTypeFor, sortPeople } from '../../domain/people';
import { useFocusQuery } from '../../hooks/useFocusQuery';
import { formatINR } from '../../utils/money';
import { plural } from '../../utils/text';

// Below this many people the list fits on a screen, so no search button is shown.
const SEARCH_FROM = 6;

const TABS = {
  given: { label: 'Given', empty: 'Tap Gave money above when you give money to someone.' },
  taken: { label: 'Taken', empty: 'Tap Took money above when you take money from someone.' },
};

// Icons for the Filters sheet choices.
const SHOW_ICONS = { all: ICONS.people, pending: ICONS.latest, settled: ICONS.settled };
const SORT_ICONS = { latest: ICONS.latest, largest: ICONS.largest, oldest: ICONS.oldest };
const SHOW_CHOICES = PEOPLE_SHOW.map((option) => ({ ...option, draw: SHOW_ICONS[option.value] }));
const SORT_CHOICES = PEOPLE_SORTS.map((option) => ({ ...option, draw: SORT_ICONS[option.value] }));

/** The card's last line: "Given today ₹500.00" or "Nothing today". */
function todayText(what, paise) {
  return paise > 0 ? `${what} today ${formatINR(paise)}` : 'Nothing today';
}

/** The card's top line: "8 people · 5 open", "3 people · all settled" or "Nobody yet". */
function peopleText(people) {
  if (people.length === 0) {
    return 'Nobody yet';
  }
  const open = people.filter((person) => person.status !== 'settled').length;
  return `${plural(people.length, 'person', 'people')} · ${open > 0 ? `${open} open` : 'all settled'}`;
}

export default function GivenTakenScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const [tab, setTab] = useState('given');
  const [search, setSearch] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [showFilter, setShowFilter] = useState('all');
  const [sort, setSort] = useState('latest');
  const [amount, setAmount] = useState(NO_AMOUNT);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const loader = useCallback(() => getPeopleBalances(db), [db]);
  const { data, error, reload } = useFocusQuery(loader);

  const openPerson = useCallback(
    (balance) => router.push({ pathname: '/person/[name]', params: { name: balance.person } }),
    [router],
  );
  const openNewEntry = (loanType) => router.push({ pathname: '/transaction/new', params: { loanType } });
  // Same as the person page's main button: name and remaining amount filled in.
  const recordReturn = useCallback(
    (balance) =>
      router.push({
        pathname: '/transaction/new',
        params: { loanType: returnTypeFor(balance.status), person: balance.person, amountPaise: balance.amountPaise },
      }),
    [router],
  );

  function clearSheet() {
    setShowFilter('all');
    setSort('latest');
    setAmount(NO_AMOUNT);
  }

  if (error) {
    return <ErrorState onRetry={reload} />;
  }
  if (!data) {
    return <LoadingState />;
  }

  const peopleInTab = (name) => data.people.filter((balance) => personLists(balance).includes(name));
  const tabPeople = peopleInTab(tab);
  // Matches any part of the name, ignoring case: "rah" finds Rahul and Sarah.
  const searchTerm = search.trim().toLowerCase();
  // Amount: what is left with each person (the amount on their row).
  const bounds = amountBounds(amount);
  const shownPeople = sortPeople(
    filterPeople(tabPeople, showFilter).filter(
      (balance) =>
        (!searchTerm || balance.person.toLowerCase().includes(searchTerm)) &&
        inAmountBounds(balance.amountPaise, bounds),
    ),
    sort,
  );
  const openPeople = shownPeople.filter((balance) => balance.status !== 'settled');
  const settledPeople = shownPeople.filter((balance) => balance.status === 'settled');
  const filterCount = (showFilter === 'all' ? 0 : 1) + (sort === 'latest' ? 0 : 1) + (isAmountOn(amount) ? 1 : 0);
  const canSearch = tabPeople.length >= SEARCH_FROM || Boolean(search.trim());
  const showSearch = canSearch && (searchOpen || Boolean(search.trim()));

  function renderList() {
    if (tabPeople.length === 0) {
      return <EmptyState title="No one here yet" message={TABS[tab].empty} />;
    }
    if (shownPeople.length === 0 && searchTerm) {
      return (
        <EmptyState
          art="search"
          title="No one found"
          message={`No person matches "${search.trim()}".`}
          actionLabel="Clear search"
          onAction={() => setSearch('')}
        />
      );
    }
    if (shownPeople.length === 0 && isAmountOn(amount)) {
      return (
        <EmptyState
          art="search"
          title="No one found"
          message="No one here in this amount range."
          actionLabel="Clear amount"
          onAction={() => setAmount(NO_AMOUNT)}
        />
      );
    }
    if (shownPeople.length === 0) {
      return (
        <EmptyState
          art="search"
          title="No one found"
          message={showFilter === 'pending' ? 'Everyone here is fully settled.' : 'No one here is fully settled yet.'}
          actionLabel="Show everyone"
          onAction={() => setShowFilter('all')}
        />
      );
    }
    return (
      <>
        {openPeople.length > 0 ? (
          <Card style={styles.list}>
            {openPeople.map((balance, index) => (
              <View key={balance.person.toLowerCase()} style={index > 0 && styles.divider}>
                <OpenPersonRow person={balance} onPress={openPerson} onMoneyBack={recordReturn} />
              </View>
            ))}
          </Card>
        ) : null}
        {settledPeople.length > 0 ? (
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>Settled</Text>
            <Card style={styles.list}>
              {settledPeople.map((balance, index) => (
                <View key={balance.person.toLowerCase()} style={index > 0 && styles.divider}>
                  <SettledPersonRow person={balance} onPress={openPerson} />
                </View>
              ))}
            </Card>
          </View>
        ) : null}
      </>
    );
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <HeroCard
        title={peopleText(data.people)}
        halves={[
          {
            label: 'To receive',
            way: 'in',
            paise: data.toReceivePaise,
            sub: todayText('Given', data.givenTodayPaise),
          },
          {
            label: 'To return',
            way: 'out',
            paise: data.toReturnPaise,
            sub: todayText('Taken', data.takenTodayPaise),
          },
        ]}
        buttons={[
          { label: 'Gave money', spokenLabel: 'Add money I gave', onPress: () => openNewEntry('lent') },
          { label: 'Took money', spokenLabel: 'Add money I took', onPress: () => openNewEntry('borrowed') },
        ]}
      />

      {data.people.length === 0 ? (
        <EmptyState
          title="Nothing recorded yet"
          message="Tap Gave money or Took money above when you give money to someone or take money from them."
        />
      ) : (
        <>
          <View style={styles.toolbar}>
            <View style={styles.tabs}>
              <SideScrollRow>
                {Object.entries(TABS).map(([value, { label }]) => (
                  <Chip
                    key={value}
                    label={`${label} ${peopleInTab(value).length}`}
                    selected={tab === value}
                    onPress={() => setTab(value)}
                  />
                ))}
              </SideScrollRow>
            </View>
            {canSearch ? (
              <RoundIconButton
                draw={ICONS.search}
                spokenLabel={showSearch ? 'Hide search' : 'Search people'}
                on={showSearch}
                onPress={() => {
                  if (showSearch) {
                    setSearch('');
                  }
                  setSearchOpen(!showSearch);
                }}
              />
            ) : null}
            <RoundIconButton
              draw={ICONS.filter}
              spokenLabel={filterCount > 0 ? `Filters, ${filterCount} on` : 'Filters'}
              on={filterCount > 0}
              count={filterCount}
              onPress={() => setFiltersOpen(true)}
            />
          </View>
          {showSearch ? (
            <TextField
              value={search}
              onChangeText={setSearch}
              placeholder="Search people by name"
              returnKeyType="search"
              autoCorrect={false}
              autoFocus={!search}
              accessibilityLabel="Search people by name"
            />
          ) : null}
          <SideFilterSheet
            visible={filtersOpen}
            onClose={() => setFiltersOpen(false)}
            onClear={clearSheet}
            groups={[
              pickOneGroup({
                key: 'show',
                label: 'Show',
                draw: ICONS.people,
                options: SHOW_CHOICES,
                value: showFilter,
                onSelect: setShowFilter,
              }),
              pickOneGroup({
                key: 'sort',
                label: 'Sort',
                draw: ICONS.largest,
                options: SORT_CHOICES,
                value: sort,
                onSelect: setSort,
              }),
              amountGroup({ amount, onAmount: setAmount }),
            ]}
            showLabel={
              shownPeople.length === 0 ? 'No one matches' : `Show ${plural(shownPeople.length, 'person', 'people')}`
            }
          />
          {renderList()}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: layout.screen,
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  tabs: { flex: 1 },
  list: { paddingVertical: spacing.xs },
  section: { gap: spacing.sm },
  sectionLabel: { ...type.sectionLabel, textTransform: 'uppercase', letterSpacing: 0.5, paddingHorizontal: spacing.xs },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
});
