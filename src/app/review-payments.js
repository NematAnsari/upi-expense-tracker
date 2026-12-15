// Review Payments: payments found in bank SMS and UPI app notifications, as
// cards grouped by day. Each card is added right there: the icon on the left is
// the category, round buttons say what it was (Spent, Gave, Paid back, Shop...),
// then Ignore or Add. "Add all" adds the ones that need no check, as shown. The
// ⓘ opens the full card. Every Add or Ignore can be undone for a few seconds.

import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, SectionList, StyleSheet, Text, View } from 'react-native';
import { BottomSheet } from '../components/basics/BottomSheet';
import { EmptyState, ErrorState, LoadingState } from '../components/basics/ScreenStates';
import { UndoBar } from '../components/basics/UndoBar';
import { DetectedPaymentCard } from '../components/sections/DetectedPaymentCard';
import { WaitingPaymentCard } from '../components/sections/WaitingPaymentCard';
import { colors, fontSize, radius, spacing } from '../constants/theme';
import { createCategory, listCategories } from '../db/categories';
import {
  addDetectedAsTransaction,
  addDetectedBatch,
  dismissSamePaymentMatch,
  ignoreDetected,
  linkDetectedToEntry,
  listPendingDetected,
  unignoreDetected,
  undoAddDetected,
  undoLinkDetected,
} from '../db/detected';
import { checkReturnAmount, getPeopleBalances } from '../db/people';
import { listRepeatingEntries, listRepeatingMonths } from '../db/repeating';
import { checkShopPayment, listShopAccounts } from '../db/shopAccounts';
import { loanLabel } from '../domain/entryTypes';
import { handSavedNote } from '../domain/doubleEntry';
import { suggestReturnType } from '../domain/people';
import { findRepeatingMatch, isPlainExpense, monthRecordKey, repeatingMatchNote } from '../domain/repeating';
import { canAddInBatch, loanTypeOf, shopOf, suggestionNote, transactionFor, typeOf } from '../domain/reviewChoices';
import { ACTIVITIES } from '../domain/transactionForm';
import { useFocusQuery } from '../hooks/useFocusQuery';
import { useUndoableAction } from '../hooks/useUndoableAction';
import { syncDetectedPayments } from '../services/detection';
import { formatDayLabel } from '../utils/dates';
import { formatINR } from '../utils/money';
import { askChoice, showError } from '../utils/notify';
import { cleanName, plural } from '../utils/text';

/** The repeating entry and month an Add marks done: { repeatingId, monthKey }, or null. */
function repeatingLinkFor(item, values) {
  return item.repeatingMatch && isPlainExpense(values)
    ? { repeatingId: item.repeatingMatch.entry.id, monthKey: item.repeatingMatch.monthKey }
    : null;
}

/** [{ title: 'Today', data: [...] }, { title: 'Yesterday', data: [...] }, ...] */
function groupByDay(items) {
  const sections = [];
  for (const item of items) {
    const title = formatDayLabel(item.postedAt);
    const last = sections.at(-1);
    if (last?.title === title) {
      last.data.push(item);
    } else {
      sections.push({ title, data: [item] });
    }
  }
  return sections;
}

/** The card's button for a Review type: 'shop', or the ACTIVITIES key for the loan type (null: Spent / Income). */
function kindFromType(type, direction) {
  if (type === 'shop') {
    return 'shop';
  }
  return ACTIVITIES.find((activity) => activity.direction === direction && activity.loanType === (type ?? null))?.key;
}

/** The Review type for a card's button: 'shop', a loan type, or null. */
function typeFromKind(kind) {
  return kind === 'shop' ? 'shop' : (ACTIVITIES.find((activity) => activity.key === kind)?.loanType ?? null);
}

export default function ReviewPaymentsScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  // Picks made on a card before tapping Add: item id -> loan type or 'shop', category id,
  // shop account id, and the person's name typed on the card.
  const [typeChoices, setTypeChoices] = useState({});
  const [categoryChoices, setCategoryChoices] = useState({});
  const [shopChoices, setShopChoices] = useState({});
  const [nameChoices, setNameChoices] = useState({});
  const choices = { types: typeChoices, categories: categoryChoices, shops: shopChoices };
  // The payment open in the full card (the ⓘ).
  const [openId, setOpenId] = useState(null);

  const loader = useCallback(async () => {
    await syncDetectedPayments(db);
    const [categories, balances, shopAccounts, repeatingEntries, repeatingMonths] = await Promise.all([
      listCategories(db),
      getPeopleBalances(db),
      listShopAccounts(db),
      listRepeatingEntries(db),
      listRepeatingMonths(db),
    ]);
    const doneKeys = new Set(repeatingMonths.map((record) => monthRecordKey(record.repeatingId, record.monthKey)));
    const pending = await listPendingDetected(db, categories);
    // Money from (or to) someone with an open amount is probably money back: suggest it.
    // Possible duplicates hide the choice on their card, so they never get a hidden suggestion.
    const items = pending.map((item) => ({
      ...item,
      suggestion: item.possibleDuplicate ? null : suggestReturnType(item, balances.people),
      // A payment that looks like a repeating entry (same amount, near its day) is linked to it on Add.
      // Not while it may be an entry typed by hand: one note at a time.
      repeatingMatch:
        item.possibleDuplicate || item.handMatch ? null : findRepeatingMatch(item, repeatingEntries, doneKeys),
      handNote: item.handMatch ? handSavedNote(item.handMatch, item.postedAt) : null,
    }));
    return { categories, items, shopAccounts, people: balances.people };
  }, [db]);
  const { data, error, reload } = useFocusQuery(loader);
  const { busy, undoAction, runWithUndo, handleUndo, hideUndo } = useUndoableAction(reload);

  const closeSheet = () => setOpenId(null);

  /** The payment with the name typed on its card, so what is saved uses it. */
  function withPickedName(item) {
    return item.id in nameChoices ? { ...item, counterparty: cleanName(nameChoices[item.id]) || null } : item;
  }

  // Every change on a card goes into the same picks the full card and Add all use.
  const handlePickChange = useCallback((item, pick) => {
    const keep = (setter, value) =>
      setter((current) =>
        item.id in current && current[item.id] === value ? current : { ...current, [item.id]: value },
      );
    keep(setTypeChoices, typeFromKind(pick.kind));
    keep(setCategoryChoices, pick.categoryId);
    keep(setShopChoices, pick.shopAccountId);
    keep(setNameChoices, pick.merchant);
  }, []);

  /**
   * Adds one payment with its picks. Returns a problem to show (on the card), or null.
   * Money back cannot be more than what is left, and a shop payment not more than what is due.
   */
  async function addOne(item) {
    const named = withPickedName(item);
    const values = transactionFor(named, choices, data);
    if (!values.shopEntry && values.categoryId == null) {
      return 'Choose a category.';
    }
    if (values.loanType && !values.merchant) {
      return "Enter the person's name.";
    }
    let tooMuch = null;
    try {
      tooMuch = values.shopEntry
        ? await checkShopPayment(db, values.shopAccountId, values.amountPaise)
        : await checkReturnAmount(db, values);
    } catch (checkError) {
      showError('Something went wrong', checkError);
      return null;
    }
    if (tooMuch) {
      return tooMuch;
    }
    if (item.possibleDuplicate || item.handMatch) {
      const sure = await askChoice(
        'Add this anyway?',
        'It looks like the same payment as one already in your list. Adding both will count it twice.',
        [
          { text: 'Cancel', value: false, style: 'cancel' },
          { text: 'Add anyway', value: true },
        ],
      );
      if (!sure) {
        return null;
      }
    }
    closeSheet();
    await runWithUndo(
      () => addDetectedAsTransaction(db, item.id, values, null, repeatingLinkFor(item, values)),
      () => undoAddDetected(db, item.id),
      `Added: ${addedLabel(item, values)}, ${formatINR(item.amountPaise)}`,
    );
    return null;
  }

  // Add on the full card: a problem shows as a message there.
  async function handleSheetAdd(item) {
    const problem = await addOne(item);
    if (problem) {
      Alert.alert('Check this payment', problem);
    }
  }

  /** "+ New" in a card's category row: saves the category and reloads the list so every card shows it. */
  async function handleCreateCategory(name) {
    const category = await createCategory(db, name);
    reload();
    return category;
  }

  function handleEdit(item) {
    closeSheet();
    router.push({
      pathname: '/transaction/new',
      params: {
        detectedId: item.id,
        loanType: loanTypeOf(item, choices, data) ?? '',
        // The name typed on the card, if any.
        name: withPickedName(item).counterparty ?? '',
        ...(item.repeatingMatch
          ? { repeatingId: item.repeatingMatch.entry.id, repeatingMonth: item.repeatingMatch.monthKey }
          : {}),
      },
    });
  }

  /** "Same": the bank payment is linked to the entry you typed; no new entry. */
  function handleSame(item) {
    closeSheet();
    let filled = null;
    runWithUndo(
      async () => {
        filled = await linkDetectedToEntry(db, item.id, item.handMatch.id);
      },
      () => undoLinkDetected(db, item.id, filled),
      'Linked to your entry',
    );
  }

  /** "Not the same": the note goes away for good; the payment stays to be added. */
  async function handleNotSame(item) {
    closeSheet();
    try {
      await dismissSamePaymentMatch(db, item.id);
    } catch (dismissError) {
      showError('Something went wrong', dismissError);
    }
    reload();
  }

  function handleIgnore(item) {
    closeSheet();
    runWithUndo(
      () => ignoreDetected(db, item.id),
      () => unignoreDetected(db, item.id),
      `Ignored: ${formatINR(item.amountPaise)}`,
    );
  }

  /** Adds every payment that needs no check, with the picks shown on its card. Undo covers it. */
  function handleAddAll(ready) {
    const added = [];
    runWithUndo(
      async () => {
        // Two payments that look like the same repeating entry: only the first marks it.
        const linked = new Set();
        const entries = ready.map((item) => {
          const values = transactionFor(withPickedName(item), choices, data);
          const repeating = repeatingLinkFor(item, values);
          const key = repeating && monthRecordKey(repeating.repeatingId, repeating.monthKey);
          if (!key || linked.has(key)) {
            return { id: item.id, values, repeating: null };
          }
          linked.add(key);
          return { id: item.id, values, repeating };
        });
        const result = await addDetectedBatch(db, entries);
        added.push(...result.addedIds);
        if (result.error) {
          throw result.error;
        }
      },
      async () => {
        for (const id of added) {
          await undoAddDetected(db, id);
        }
      },
      `Added ${plural(ready.length, 'payment', 'payments')}`,
      () => added.length > 0,
    );
  }

  if (error) {
    return <ErrorState onRetry={reload} />;
  }
  if (!data) {
    return <LoadingState />;
  }

  // Ready for Add all: no possible repeat, no money back, a category, a name for money given or taken.
  const ready = data.items.filter((item) => canAddInBatch(withPickedName(item), choices, data));
  const needLook = data.items.length - ready.length;
  const openItem = data.items.find((item) => item.id === openId) ?? null;

  return (
    <View style={styles.screen}>
      <SectionList
        sections={groupByDay(data.items)}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.content}
        stickySectionHeadersEnabled={false}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          data.items.length > 0 ? (
            <View style={styles.header}>
              <View style={styles.flex}>
                <Text style={styles.summary}>{`${data.items.length} waiting`}</Text>
                {ready.length > 0 && needLook > 0 ? (
                  <Text style={styles.muted}>{`${needLook} need a look first`}</Text>
                ) : null}
              </View>
              {ready.length > 0 ? (
                <Pressable
                  accessibilityRole="button"
                  disabled={busy}
                  onPress={() => handleAddAll(ready)}
                  hitSlop={8}
                  style={({ pressed }) => [styles.addAll, (pressed || busy) && styles.dim]}
                >
                  <Text style={styles.addAllText}>
                    {ready.length === data.items.length ? `Add all ${ready.length}` : `Add ${ready.length} ready`}
                  </Text>
                </Pressable>
              ) : null}
            </View>
          ) : null
        }
        renderSectionHeader={({ section }) => <Text style={styles.sectionTitle}>{section.title}</Text>}
        renderItem={({ item }) => (
          <WaitingPaymentCard
            // Opens fresh after the full card closes, so changes made there show here.
            key={`${item.id}-${openId === item.id ? 'open' : 'closed'}`}
            item={item}
            categories={data.categories}
            people={data.people}
            shopAccounts={item.direction === 'debit' ? data.shopAccounts : []}
            startPick={{
              kind: kindFromType(typeOf(item, choices, data), item.direction),
              categoryId: categoryChoices[item.id] ?? item.suggestedCategoryId ?? null,
              merchant: nameChoices[item.id] ?? item.counterparty ?? '',
              shopAccountId: shopOf(item, choices, data)?.id ?? null,
            }}
            onPickChange={handlePickChange}
            busy={busy}
            onAdd={addOne}
            onIgnore={handleIgnore}
            onDetails={() => setOpenId(item.id)}
          />
        )}
        ItemSeparatorComponent={Gap}
        ListEmptyComponent={
          <EmptyState title="All caught up" message="New payments from your bank SMS will appear here." />
        }
      />
      <UndoBar action={undoAction} onUndo={handleUndo} onHide={hideUndo} />

      {openItem ? (
        <BottomSheet
          visible
          title="Review payment"
          onClose={closeSheet}
          closeLabel="Close payment"
          aboveKeyboard
          style={styles.sheet}
        >
          {/* Scrolls when the card is taller than the space above the keyboard. */}
          <ScrollView style={styles.sheetScroll} keyboardShouldPersistTaps="handled">
            <DetectedPaymentCard
              // With the name typed on the card, so the full card shows and saves it.
              item={withPickedName(openItem)}
              categories={data.categories}
              categoryId={categoryChoices[openItem.id] ?? openItem.suggestedCategoryId}
              onChangeCategory={(id) => setCategoryChoices((current) => ({ ...current, [openItem.id]: id }))}
              onCreateCategory={handleCreateCategory}
              loanType={typeOf(openItem, choices, data)}
              shopAccounts={data.shopAccounts}
              shopAccount={shopOf(openItem, choices, data)}
              onChangeShopAccount={(id) => setShopChoices((current) => ({ ...current, [openItem.id]: id }))}
              suggestionNote={suggestionNote(openItem, choices, data)}
              repeatingNote={
                openItem.repeatingMatch && typeOf(openItem, choices, data) == null
                  ? repeatingMatchNote(openItem.repeatingMatch)
                  : null
              }
              handNote={openItem.handNote}
              onSame={() => handleSame(openItem)}
              onNotSame={() => handleNotSame(openItem)}
              onChangeLoanType={(value) => setTypeChoices((current) => ({ ...current, [openItem.id]: value }))}
              busy={busy}
              onAdd={() => handleSheetAdd(openItem)}
              onEdit={() => handleEdit(openItem)}
              onIgnore={() => handleIgnore(openItem)}
            />
          </ScrollView>
        </BottomSheet>
      ) : null}
    </View>
  );
}

function Gap() {
  return <View style={styles.gap} />;
}

/** What was added, for the Undo bar: "Payment to Shop", "Gave money", "Income" or "Expense". */
function addedLabel(item, values) {
  if (values.shopEntry) {
    return `Payment to ${values.merchant}`;
  }
  return loanLabel(values.loanType) ?? (item.direction === 'credit' ? 'Income' : 'Expense');
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1, gap: 2 },
  // Extra space at the bottom so the Undo bar never covers the last card.
  content: { padding: spacing.lg, paddingBottom: 96 },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  summary: { fontSize: fontSize.md, fontWeight: '700', color: colors.text },
  muted: { fontSize: fontSize.sm, color: colors.textMuted },
  addAll: {
    minHeight: 46,
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
  },
  addAllText: { fontSize: fontSize.md, fontWeight: '700', color: colors.onPrimary },
  dim: { opacity: 0.5 },
  sectionTitle: {
    fontSize: fontSize.sm,
    fontWeight: '700',
    color: colors.textMuted,
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
  },
  gap: { height: spacing.md },
  // A tall card scrolls inside the sheet instead of going off the top of the screen.
  sheet: { maxHeight: '90%' },
  sheetScroll: { flexGrow: 0, flexShrink: 1 },
});
