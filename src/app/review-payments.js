// Review Payments: payments found in bank SMS and UPI app notifications.
//   A mint card on top: how many wait, money paid and received with their
//   counts, and Add N ready (the ones that need no check, as shown).
//   Cards grouped by day with each day's totals. Each card is added right
//   there: the icon on the left is the category, small equal pills say what it
//   was (Spent, Gave, Paid back, Shop...), an amber box when something needs a
//   look, then Ignore and Add. The ⓘ opens the full card (the receipt ticket).
//   Every Add or Ignore can be undone for a few seconds.

import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useMemo, useRef, useState } from 'react';
import { ScrollView, SectionList, StyleSheet, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { BottomSheet } from '../components/basics/BottomSheet';
import { EmptyState, ErrorState, LoadingState } from '../components/basics/ScreenStates';
import { UndoBar } from '../components/basics/UndoBar';
import { DayHeader } from '../components/sections/DayHeader';
import { DetectedPaymentCard } from '../components/sections/DetectedPaymentCard';
import { HeroCard } from '../components/sections/HeroCard';
import { WaitingPaymentCard } from '../components/sections/WaitingPaymentCard';
import { colors, spacing } from '../constants/theme';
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
import { checkShopPayment, listShopAccounts } from '../db/shopAccounts';
import { loanLabel } from '../domain/entryTypes';
import { dayTotals, groupByDay } from '../domain/dayGroups';
import { handSavedNote } from '../domain/doubleEntry';
import { suggestReturnType } from '../domain/people';
import { canAddInBatch, loanTypeOf, shopOf, suggestionNote, transactionFor, typeOf } from '../domain/reviewChoices';
import { ACTIVITIES } from '../domain/transactionForm';
import { useFocusQuery } from '../hooks/useFocusQuery';
import { useStableCallback } from '../hooks/useStableCallback';
import { useToday } from '../hooks/useToday';
import { useUndoableAction } from '../hooks/useUndoableAction';
import { syncDetectedPayments } from '../services/detection';
import { formatINR } from '../utils/money';
import { askChoice, showError, showProblem } from '../utils/notify';
import { cleanName, plural } from '../utils/text';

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

// Money received never offers Shop: the same empty list each time, so cards do not redraw for a new one.
const NO_SHOPS = [];

// Lets the list scroll the box you are typing in (a person's name on a card) above the keyboard.
const renderKeyboardAware = (props) => <KeyboardAwareScrollView {...props} bottomOffset={spacing.xl} />;

export default function ReviewPaymentsScreen() {
  const db = useSQLiteContext();
  const today = useToday();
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
  // True while an Add is being checked or saved, so a second tap does nothing.
  const adding = useRef(false);

  const loader = useCallback(async () => {
    await syncDetectedPayments(db);
    const [categories, balances, shopAccounts] = await Promise.all([
      listCategories(db),
      getPeopleBalances(db),
      listShopAccounts(db),
    ]);
    const pending = await listPendingDetected(db, categories);
    // Money from (or to) someone with an open amount is probably money back: suggest it.
    // Possible duplicates hide the choice on their card, so they never get a hidden suggestion.
    const items = pending.map((item) => ({
      ...item,
      suggestion: item.possibleDuplicate || item.ownTransfer ? null : suggestReturnType(item, balances.people),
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
  const handlePickChange = useCallback((item, change) => {
    const keep = (setter, value) => setter((current) => ({ ...current, [item.id]: value }));
    if ('kind' in change) {
      keep(setTypeChoices, typeFromKind(change.kind));
    }
    if ('categoryId' in change) {
      keep(setCategoryChoices, change.categoryId);
    }
    if ('shopAccountId' in change) {
      keep(setShopChoices, change.shopAccountId);
    }
    if ('merchant' in change) {
      keep(setNameChoices, change.merchant);
    }
  }, []);

  /**
   * Adds one payment with its picks. Returns a problem to show (on the card), or null.
   * Money back cannot be more than what is left, and a shop payment not more than what is due.
   */
  async function addOne(item) {
    if (adding.current) {
      return null;
    }
    adding.current = true;
    try {
      return await checkAndAdd(item);
    } finally {
      adding.current = false;
    }
  }

  async function checkAndAdd(item) {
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
        ? await checkShopPayment(db, values.shopAccountId, values.amountPaise, { at: values.occurredAt })
        : await checkReturnAmount(db, values);
    } catch (checkError) {
      showError('Something went wrong', checkError);
      return null;
    }
    if (tooMuch) {
      return tooMuch;
    }
    if (item.possibleDuplicate || item.handMatch || item.ownTransfer) {
      const sure = await askChoice(
        'Add this anyway?',
        item.ownTransfer
          ? `It looks like money moved between your own accounts, not ${item.direction === 'debit' ? 'spending' : 'income'}.`
          : 'It looks like the same payment as one already in your list. Adding both will count it twice.',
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
      () => addDetectedAsTransaction(db, item.id, values),
      () => undoAddDetected(db, item.id),
      `Added: ${addedLabel(item, values)}, ${formatINR(item.amountPaise)}`,
    );
    return null;
  }

  // Add on the full card: a problem shows as a message there.
  async function handleSheetAdd(item) {
    const problem = await addOne(item);
    if (problem) {
      showProblem('Check this payment', problem);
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
        // The category picked on the card or the full card, if any.
        categoryId: categoryChoices[item.id] ?? '',
        // The name typed on the card, if any.
        name: withPickedName(item).counterparty ?? '',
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
        const entries = ready.map((item) => ({
          id: item.id,
          values: transactionFor(withPickedName(item), choices, data),
        }));
        const result = await addDetectedBatch(db, entries);
        added.push(...result.addedIds);
        if (result.error) {
          throw result.error;
        }
      },
      async () => {
        // Newest first, so remembered names go back step by step to how they were.
        for (const id of [...added].reverse()) {
          await undoAddDetected(db, id);
        }
      },
      `Added ${plural(ready.length, 'payment', 'payments')}`,
      () => added.length > 0,
    );
  }

  // The same functions and day groups on every render, so a card redraws only when its
  // own payment changes: typing on one card does not redraw them all.
  const addFromCard = useStableCallback(addOne);
  const ignoreFromCard = useStableCallback(handleIgnore);
  const openDetails = useCallback((item) => setOpenId(item.id), []);
  const sections = useMemo(() => (data ? groupByDay(data.items, (item) => item.postedAt, today) : []), [data, today]);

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
  const totals = dayTotals(data.items);
  const paidCount = data.items.filter((item) => item.direction === 'debit').length;
  const receivedCount = data.items.length - paidCount;
  const countText = (count) => (count > 0 ? plural(count, 'payment', 'payments') : 'None');
  const lookText = needLook === 1 ? '1 needs a look' : `${needLook} need a look`;
  const addLabel = ready.length === data.items.length ? `Add all ${ready.length}` : `Add ${ready.length} ready`;

  return (
    <View style={styles.screen}>
      <SectionList
        sections={sections}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.content}
        stickySectionHeadersEnabled={false}
        keyboardShouldPersistTaps="handled"
        renderScrollComponent={renderKeyboardAware}
        ListHeaderComponent={
          <View style={styles.header}>
            {data.items.length > 0 ? (
              <HeroCard
                title={`${plural(data.items.length, 'payment', 'payments')} to review${needLook > 0 ? ` · ${lookText}` : ''}`}
                halves={[
                  { label: 'Paid', way: 'out', paise: totals.outPaise, sub: countText(paidCount) },
                  { label: 'Received', way: 'in', paise: totals.inPaise, sub: countText(receivedCount) },
                ]}
                buttons={
                  ready.length > 0
                    ? [
                        {
                          label: addLabel,
                          spokenLabel: `${addLabel}: adds the payments that need no check`,
                          onPress: () => handleAddAll(ready),
                          disabled: busy,
                        },
                      ]
                    : []
                }
              />
            ) : null}
          </View>
        }
        renderSectionHeader={({ section }) => <DayHeader title={section.title} rows={section.data} />}
        renderItem={({ item }) => (
          <WaitingPaymentCard
            // Opens fresh after the full card closes, so changes made there show here.
            key={`${item.id}-${openId === item.id ? 'open' : 'closed'}`}
            item={item}
            categories={data.categories}
            people={data.people}
            shopAccounts={item.direction === 'debit' ? data.shopAccounts : NO_SHOPS}
            startPick={{
              kind: kindFromType(typeOf(item, choices, data), item.direction),
              categoryId: categoryChoices[item.id] ?? item.suggestedCategoryId ?? null,
              merchant: nameChoices[item.id] ?? item.counterparty ?? '',
              shopAccountId: shopOf(item, choices, data)?.id ?? null,
            }}
            onPickChange={handlePickChange}
            busy={busy}
            onAdd={addFromCard}
            onIgnore={ignoreFromCard}
            onDetails={openDetails}
          />
        )}
        ItemSeparatorComponent={Gap}
        ListEmptyComponent={
          <EmptyState title="All caught up" message="New payments from your bank SMS will appear here." />
        }
      />
      <UndoBar action={undoAction} onUndo={handleUndo} onHide={hideUndo} />

      {openItem ? (
        <BottomSheet visible title="Review payment" onClose={closeSheet} closeLabel="Close payment" aboveKeyboard>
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
  // Extra space at the bottom so the Undo bar never covers the last card.
  content: { padding: spacing.lg, paddingBottom: 96 },
  header: { gap: spacing.md },
  gap: { height: spacing.md },
  // A tall card scrolls inside the sheet instead of going off the top of the screen.
  sheetScroll: { flexGrow: 0, flexShrink: 1 },
});
