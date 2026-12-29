// The add/edit form, in two white cards with Save fixed at the bottom:
//
//   ┌──────────────────────────────┐
//   │            ₹ 250             │  card 1
//   │ [Spent ▾] [UPI ▾] [Today ▾]  │
//   └──────────────────────────────┘
//   ┌──────────────────────────────┐
//   │  🍔  🛒  ⛽  💡  ➕          │  card 2: category icons, or the person
//   │ ──────────────────────────── │
//   │  What for? e.g. groceries    │
//   │ ──────────────────────────── │
//   │  More details (2 added)   ›  │  opens its rows here
//   └──────────────────────────────┘
//   [             Save             ]

import { Stack, usePreventRemove } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useRef, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { KeyboardAwareScrollView, KeyboardStickyView } from 'react-native-keyboard-controller';
import { amountColor, colors, fontSize, radius, shadow, spacing, type } from '../../constants/theme';
import { createAccount } from '../../db/accounts';
import { createCategory } from '../../db/categories';
import { getPeopleBalances } from '../../db/people';
import { suggestMerchants, suggestPurposes } from '../../db/suggestions';
import { isReturnType, LOAN_TYPES } from '../../domain/entryTypes';
import { findSimilarPeople, openPeopleFor } from '../../domain/people';
import {
  ACTIVITIES,
  activityFor,
  categoryAfterTypeChange,
  categoryIdForSave,
  hasFormChanges,
  pickableCategories,
  pickableCategoryId,
} from '../../domain/transactionForm';
import { validateTransactionForm } from '../../domain/validation';
import { useAsyncValue } from '../../hooks/useAsyncValue';
import { parseAmountToPaise } from '../../utils/money';
import { byName } from '../../utils/text';
import { Button } from '../basics/Button';
import { Chip } from '../basics/Chip';
import { ICONS } from '../icons/icons';
import { CategoryIconRow } from './CategoryIconRow';
import { titleFor, typeGroupsFor, typeLabel, typeNote, typePickerFor } from './formChoices';
import { DetailRow, MoreDetails } from './MoreDetails';
import { PersonLeftLine, PersonPicker } from './PersonPicker';
import { SuggestionChips } from './SuggestionChips';
import { TopPills } from './TopPills';
import { askChoice, showProblem } from '../../utils/notify';

// The person line's label for money back.
const RETURN_LABELS = { lent_repaid: 'From', borrowed_repaid: 'To' };

// The big amount at the top (the same size as on the quick add sheet).
const AMOUNT_FONT_SIZE = 40;

// Room the fixed Save bar takes at the bottom of the screen.
const SAVE_BAR_SPACE = 100;

// Which error message belongs to which form field.
const ERROR_KEY_FOR_FIELD = { amountText: 'amount', categoryId: 'category' };

/**
 * The add/edit form. Card 1: the amount, then the Type, Payment mode and Date
 * pills. Card 2: category icons (with "+ New") or the person, What for?, and
 * More details. Save is fixed at the bottom. Where the form was opened only
 * sets the starting type.
 *
 * categories: all categories. accounts: bank accounts ("+ New" adds one).
 * initialValues: the form to start with. submitLabel: the Save button's text.
 * onSubmit(values): saves and navigates away; if it throws, the error is shown and the form is kept.
 * onDelete: shows "Delete entry" (Edit only); resolves to true once deleted.
 * lockPerson: the name and the type cannot be changed (money back opened from a person's page).
 * amountHint: a line under the amount, such as what is left to return.
 * checkBeforeSave(values): database checks and questions; returns field errors or null
 * (an empty object keeps the form without showing an error, such as a closed question).
 * knownPeople: names already used for money given and taken, to ask "Same person as ...?".
 * mode: 'add' or 'edit', for the screen title.
 * lockSide: the Type sheet offers only its own side (a bank payment already says paid or received).
 */
export function TransactionForm({
  categories,
  accounts = [],
  initialValues,
  submitLabel,
  onSubmit,
  onDelete,
  lockPerson = false,
  amountHint,
  checkBeforeSave,
  knownPeople = [],
  mode = 'add',
  lockSide = false,
}) {
  const db = useSQLiteContext();
  const [form, setForm] = useState(initialValues);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [categoryList, setCategoryList] = useState(categories);
  const [accountList, setAccountList] = useState(accounts);
  // A payment to a shop account keeps its type: it only lowers what is due there.
  const shopPayment = initialValues.shopEntry === 'payment';
  // A shop entry's name is the shop, and an item taken has no payment mode (it is paid later):
  // neither can be changed here, so the entry stays on its shop's page as it is.
  const shopEntry = Boolean(initialValues.shopEntry);
  const shopItem = initialValues.shopEntry === 'purchase';
  // How much of the type can change: 'none', 'kind' (only its own side) or 'all'.
  const picker = typePickerFor({ shopEntry: initialValues.shopEntry, lockPerson, lockSide });
  // A ref updates instantly, unlike state, so a fast double tap cannot save twice.
  const savingRef = useRef(false);
  // True once Save or Delete is going ahead: the screen then closes without asking.
  const leaving = useRef(false);

  // Back (the button, the gesture or the header arrow) on a changed form asks first.
  usePreventRemove(hasFormChanges(form, initialValues), ({ repeat }) => {
    if (leaving.current) {
      repeat();
      return;
    }
    askChoice('Discard changes?', 'What you entered will not be saved.', [
      { text: 'Keep editing', value: false, style: 'cancel' },
      { text: 'Discard', value: true, style: 'destructive' },
    ]).then((discard) => {
      if (discard) {
        repeat();
      }
    });
  });

  const received = form.direction === 'credit';
  const loan = form.loanType ? LOAN_TYPES[form.loanType] : null;
  const activity = activityFor(form);
  const returning = isReturnType(form.loanType);
  const personLabel = RETURN_LABELS[form.loanType] ?? (loan ? "Person's name" : received ? 'Received from' : 'Paid to');
  // "Rahul" when "Rahul Kumar" exists: probably the same person, so offer the existing name.
  // (Not for money back: those offer only the people with money open, below.)
  const similarPeople = loan && !returning && !lockPerson ? findSimilarPeople(form.merchant, knownPeople) : [];

  const loadMerchantSuggestions = useCallback(() => suggestMerchants(db, form.merchant), [db, form.merchant]);
  const loadPurposeSuggestions = useCallback(
    () => suggestPurposes(db, form.purpose, form.categoryId),
    [db, form.purpose, form.categoryId],
  );
  const merchantSuggestions = useAsyncValue(loadMerchantSuggestions, []);
  const purposeSuggestions = useAsyncValue(loadPurposeSuggestions, []);

  // Money received back or returned: the people it can be for, with what is left.
  // An entry being edited is left out, so its own amount counts as open again.
  const loadBalances = useCallback(
    () => (returning && !lockPerson ? getPeopleBalances(db) : Promise.resolve(null)),
    [db, returning, lockPerson],
  );
  const balances = useAsyncValue(loadBalances, null);
  const openPeople = balances
    ? openPeopleFor(form.loanType, balances.people, {
        merchant: initialValues.merchant,
        loanType: initialValues.loanType,
        amountPaise: parseAmountToPaise(initialValues.amountText).paise ?? 0,
      })
    : [];
  const leftSide = form.loanType === 'lent_repaid' ? 'toReceive' : 'toReturn';

  function setFields(changes) {
    setForm((current) => ({ ...current, ...changes }));
    setErrors((current) => {
      const next = { ...current };
      for (const field of Object.keys(changes)) {
        delete next[ERROR_KEY_FOR_FIELD[field] ?? field];
      }
      return next;
    });
  }

  const setField = (field, value) => setFields({ [field]: value });

  // A choice sets both the direction and the loan type. Moving money given or
  // taken to an expense or income drops the hidden "Loans" category (you choose
  // one; money received starts in Income).
  function changeActivity(key) {
    if (key === activity?.key) {
      return;
    }
    const next = ACTIVITIES.find((candidate) => candidate.key === key);
    const changes = { direction: next.direction, loanType: next.loanType };
    const categoryId = categoryAfterTypeChange(form.categoryId, next, categoryList);
    if (categoryId !== form.categoryId) {
      changes.categoryId = categoryId;
    }
    setFields(changes);
  }

  // Picking a remembered merchant or purpose also fills an empty category.
  function pickSuggestion(field, suggestion) {
    const changes = { [field]: suggestion.value };
    // Only a category you can pick by hand, never the hidden "Loans" one.
    const suggestedCategoryId = pickableCategoryId(categoryList, suggestion.categoryId);
    if (form.categoryId == null && suggestedCategoryId != null) {
      changes.categoryId = suggestedCategoryId;
    }
    setFields(changes);
  }

  // "+ New" in More details: saves the account; the row then selects it.
  async function handleCreateAccount(name) {
    const account = await createAccount(db, name);
    setAccountList((current) => [...current, account]);
    return account;
  }

  async function handleCreateCategory(name) {
    const category = await createCategory(db, name);
    setCategoryList((current) => [...current, category].sort(byName));
    return category;
  }

  async function handleSubmit() {
    if (savingRef.current) {
      return;
    }
    // Loans are always saved under the "Loans" category.
    const result = validateTransactionForm({ ...form, categoryId: categoryIdForSave(form, categoryList) });
    setErrors(result.errors);
    if (!result.values) {
      return;
    }

    savingRef.current = true;
    setSaving(true);
    try {
      // Checks that need the database (such as the remaining amount) return field errors.
      const databaseErrors = checkBeforeSave ? await checkBeforeSave(result.values) : null;
      if (databaseErrors) {
        setErrors(databaseErrors);
        savingRef.current = false;
        setSaving(false);
        return;
      }
      leaving.current = true;
      await onSubmit(result.values);
      // On success the screen navigates away, so the button stays disabled.
    } catch (error) {
      console.error(error);
      leaving.current = false;
      savingRef.current = false;
      setSaving(false);
      showProblem(
        'Could not save',
        `${error.message || 'Unknown error.'}\n\nYour entries are still in the form. Please try again.`,
      );
    }
  }

  // onDelete asks first and returns true once deleted (the screen then closes).
  async function handleDelete() {
    leaving.current = true;
    if (!(await onDelete())) {
      leaving.current = false;
    }
  }

  // The person, for money given, taken or back (always needed there).
  function renderPerson() {
    if (returning || lockPerson) {
      const canPick = returning && !lockPerson && balances;
      return (
        <View style={styles.personBlock}>
          <View style={styles.personLine}>
            <Text style={styles.personLabel}>{personLabel}</Text>
            {/* Money back: pick one of the people with money open (no typing). */}
            {canPick ? (
              <PersonPicker
                people={openPeople}
                value={form.merchant}
                onChange={(name) => setField('merchant', name)}
                side={leftSide}
              />
            ) : (
              <Text style={styles.locked} numberOfLines={2}>
                {form.merchant}
              </Text>
            )}
          </View>
          {canPick ? <PersonLeftLine people={openPeople} value={form.merchant} side={leftSide} /> : null}
          {errors.merchant ? <Text style={styles.error}>{errors.merchant}</Text> : null}
        </View>
      );
    }
    return (
      <View style={styles.personBlock}>
        <View style={styles.personLine}>
          <TextInput
            value={form.merchant}
            onChangeText={(text) => setField('merchant', text)}
            placeholder="Person's name"
            placeholderTextColor={colors.textMuted}
            maxLength={80}
            style={styles.input}
            accessibilityLabel="Person's name, needed"
          />
          <Text style={styles.required}>*</Text>
        </View>
        <SuggestionChips
          label="Use name"
          suggestions={merchantSuggestions}
          onPick={(suggestion) => pickSuggestion('merchant', suggestion)}
        />
        {similarPeople.length > 0 ? (
          <View style={styles.similar}>
            <Text style={styles.similarText}>
              {similarPeople.length === 1 ? `Same person as ${similarPeople[0]}?` : 'Same person as one of these?'}
            </Text>
            <View style={styles.chips}>
              {similarPeople.map((name) => (
                <Chip key={name} label={`Use ${name}`} onPress={() => setField('merchant', name)} />
              ))}
            </View>
          </View>
        ) : null}
        {errors.merchant ? <Text style={styles.error}>{errors.merchant}</Text> : null}
      </View>
    );
  }

  // Expenses and income: Paid to / Received from is the first row of More details (not for shop entries).
  const nameLine =
    loan || shopEntry ? null : (
      <DetailRow icon={ICONS.people} label={personLabel} error={errors.merchant}>
        <TextInput
          value={form.merchant}
          onChangeText={(text) => setField('merchant', text)}
          placeholder="Shop or person"
          placeholderTextColor={colors.textMuted}
          maxLength={80}
          style={styles.detailInput}
          accessibilityLabel={personLabel}
        />
        <SuggestionChips
          label="Use name"
          suggestions={merchantSuggestions}
          onPick={(suggestion) => pickSuggestion('merchant', suggestion)}
        />
      </DetailRow>
    );

  const typeErrors = [errors.loanType, errors.paymentMethod, errors.occurredAt].filter(Boolean);
  // Money given and taken is saved under "Loans", and a shop payment keeps its category.
  const withCategory = !loan && !shopPayment;

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: titleFor(form, mode) }} />
      {/* Scrolls the box you are typing in above the keyboard (and the Save bar). */}
      <KeyboardAwareScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        bottomOffset={SAVE_BAR_SPACE}
      >
        {/* Card 1: how much, what kind, how and when. */}
        <View style={styles.card}>
          <View>
            <View style={styles.amountRow}>
              <Text style={[styles.rupee, { color: amountColor(form.direction) }]}>₹</Text>
              <TextInput
                value={form.amountText}
                onChangeText={(text) => setField('amountText', text)}
                placeholder="0"
                placeholderTextColor={colors.textMuted}
                keyboardType="decimal-pad"
                style={[
                  styles.amount,
                  { fontSize: amountFontSize(form.amountText), color: amountColor(form.direction) },
                ]}
                accessibilityLabel={received ? 'Amount received in rupees' : 'Amount paid in rupees'}
                autoFocus={!form.amountText}
              />
            </View>
            {errors.amount ? (
              <Text style={[styles.error, styles.centered]} accessibilityLiveRegion="polite">
                {errors.amount}
              </Text>
            ) : amountHint ? (
              <Text style={[styles.hint, styles.centered]}>{amountHint}</Text>
            ) : null}
          </View>
          <TopPills
            typeText={picker === 'none' ? fixedTypeText(form, activity) : (typeLabel(activity?.key) ?? 'Choose type')}
            typeGroups={typeGroupsFor(picker, form.direction ?? 'debit')}
            typeValue={activity?.key}
            onType={changeActivity}
            method={shopItem ? null : form.paymentMethod}
            onMethod={(method) => setField('paymentMethod', method)}
            occurredAt={form.occurredAt}
            onDate={(value) => setField('occurredAt', value)}
          />
          {typeErrors.map((message) => (
            <Text key={message} style={[styles.error, styles.centered]}>
              {message}
            </Text>
          ))}
        </View>
        {loan ? <Text style={styles.note}>{typeNote(form.loanType)}</Text> : null}
        {shopPayment ? (
          <Text style={styles.note}>Lowers what is due at this shop. Not counted as spending again.</Text>
        ) : null}

        {/* Card 2: what it was (category or person), what for, then More details. */}
        <View style={styles.card}>
          {loan ? renderPerson() : null}
          {withCategory ? (
            <View style={styles.categoryBlock}>
              <CategoryIconRow
                // A hidden category this entry already uses still shows, so it stays selected.
                categories={pickableCategories(categoryList, [initialValues.categoryId, form.categoryId])}
                selectedId={form.categoryId}
                onSelect={(id) => setField('categoryId', id)}
                onCreate={handleCreateCategory}
              />
              {errors.category ? <Text style={styles.error}>{errors.category}</Text> : null}
            </View>
          ) : null}
          {loan || withCategory ? <View style={styles.divider} /> : null}
          <TextInput
            value={form.purpose}
            onChangeText={(text) => setField('purpose', text)}
            placeholder={
              loan ? 'What for? (optional)' : received ? 'What for? e.g. salary' : 'What for? e.g. groceries'
            }
            placeholderTextColor={colors.textMuted}
            maxLength={120}
            style={styles.input}
            accessibilityLabel="What was it for?"
          />
          {loan ? null : (
            <SuggestionChips
              label="Use purpose"
              suggestions={purposeSuggestions}
              onPick={(suggestion) => pickSuggestion('purpose', suggestion)}
            />
          )}
          <View style={styles.divider} />
          <MoreDetails
            values={form}
            onChange={setField}
            accounts={accountList}
            onCreateAccount={handleCreateAccount}
            nameLine={nameLine}
            filledName={!loan && !shopEntry && Boolean(form.merchant)}
            forceOpen={!loan && Boolean(errors.merchant)}
          />
        </View>

        {onDelete ? <Button label="Delete entry" variant="danger" onPress={handleDelete} disabled={saving} /> : null}
      </KeyboardAwareScrollView>

      {/* Save stays visible at the bottom, however long the form is, and rides on top of the keyboard. */}
      <KeyboardStickyView style={styles.saveBar}>
        <Button label={submitLabel} onPress={handleSubmit} loading={saving} />
      </KeyboardStickyView>
    </View>
  );
}

/** Smaller digits for a long amount, so it always fits in the card. */
function amountFontSize(text) {
  const length = String(text ?? '').length;
  if (length > 11) {
    return 26;
  }
  return length > 8 ? 32 : AMOUNT_FONT_SIZE;
}

/**
 * The type as text, when it cannot be changed. Short, as in the type list
 * ("Got back", not "Money received back"), so the three pills fit on one line.
 */
function fixedTypeText(form, activity) {
  if (form.shopEntry === 'payment') {
    return `Payment to ${form.shopName}`;
  }
  if (form.shopEntry === 'purchase') {
    return `Pay later at ${form.shopName}`;
  }
  return typeLabel(activity?.key) ?? 'Spent';
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  // Room at the end so the fixed Save bar never covers the last field.
  content: { padding: spacing.lg, gap: spacing.lg, paddingBottom: SAVE_BAR_SPACE + 20 },
  card: {
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
    ...shadow.card,
  },
  amountRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  rupee: { fontSize: fontSize.xxl, fontWeight: '600', marginRight: spacing.xs },
  amount: { fontWeight: '700', minWidth: 80, flexShrink: 1, textAlign: 'center' },
  centered: { textAlign: 'center' },
  hint: type.muted,
  note: { ...type.muted, textAlign: 'center', marginTop: -spacing.sm },
  error: type.error,
  required: { ...type.body, color: colors.danger },
  categoryBlock: { gap: spacing.sm },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  input: { flex: 1, ...type.body, paddingVertical: spacing.xs },
  detailInput: { flex: 1, textAlign: 'right', ...type.body, paddingVertical: spacing.xs },
  personBlock: { gap: spacing.sm },
  personLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 40 },
  // The label keeps its width; a long name wraps or shrinks next to it.
  personLabel: { ...type.muted, flexShrink: 0 },
  locked: { ...type.rowTitle, flex: 1, textAlign: 'right', color: colors.textMuted },
  similar: { gap: spacing.sm },
  similarText: { fontSize: fontSize.sm, fontWeight: '600', color: colors.people },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  saveBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    padding: spacing.lg,
    // Blends into the mint screen, like the design's bottom button.
    backgroundColor: colors.background,
  },
});
