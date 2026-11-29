// Add or change one repeating entry ("/repeating/new" adds one): name, amount,
// day of the month, category, payment method and bank account. Edit also deletes.

import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { Button } from '../../components/basics/Button';
import { Card } from '../../components/basics/Card';
import { ErrorState, LoadingState } from '../../components/basics/ScreenStates';
import { TextField } from '../../components/basics/TextField';
import { CategoryIconRow } from '../../components/form/CategoryIconRow';
import { PaymentLines } from '../../components/form/MoreDetailsCard';
import { INCOME } from '../../constants/categories';
import { colors, fontSize, spacing } from '../../constants/theme';
import { createAccount, listAccounts } from '../../db/accounts';
import { createCategory, listCategories } from '../../db/categories';
import {
  createRepeatingEntry,
  deleteRepeatingEntry,
  getRepeatingEntry,
  updateRepeatingEntry,
} from '../../db/repeating';
import { MAX_REPEATING_NAME_LENGTH, repeatingForm, validateRepeatingForm } from '../../domain/repeating';
import { findCategory, pickableCategories } from '../../domain/transactionForm';
import { useFocusQuery } from '../../hooks/useFocusQuery';
import { askChoice, showError, showMessage } from '../../utils/notify';

/** A field's label, with a red * when it is needed. */
function Label({ text, required }) {
  return (
    <Text style={styles.label}>
      {text}
      {required ? <Text style={styles.required}> *</Text> : null}
    </Text>
  );
}

function FieldError({ text }) {
  return text ? (
    <Text style={styles.error} accessibilityLiveRegion="polite">
      {text}
    </Text>
  ) : null;
}

export default function RepeatingEntryScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const { id } = useLocalSearchParams();
  const isNew = id === 'new';

  const loader = useCallback(async () => {
    const [categories, accounts, entry] = await Promise.all([
      listCategories(db),
      listAccounts(db),
      isNew ? null : getRepeatingEntry(db, Number(id)),
    ]);
    if (!isNew && !entry) {
      throw new Error('This repeating entry was deleted.');
    }
    // Money paid only, so Income is not offered (and Loans never is).
    const income = findCategory(categories, INCOME);
    return {
      // A hidden category the entry already uses still shows, so it stays selected.
      categories: pickableCategories(categories, [entry?.categoryId]).filter((category) => category !== income),
      accounts,
      entry,
    };
  }, [db, id, isNew]);
  const { data, error, reload } = useFocusQuery(loader);
  const [form, setForm] = useState(null);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  // Filled once, when the entry has loaded; coming back to the screen keeps what was typed.
  if (data && form == null) {
    setForm(repeatingForm(data.entry));
  }

  function setField(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
    const errorKey = { amountText: 'amount', dayText: 'day', categoryId: 'category' }[field] ?? field;
    setErrors((current) => ({ ...current, [errorKey]: null }));
  }

  async function addCategory(name) {
    const category = await createCategory(db, name);
    reload();
    return category;
  }

  async function addAccount(name) {
    const account = await createAccount(db, name);
    reload();
    return account;
  }

  async function save() {
    if (saving) {
      return;
    }
    const checked = validateRepeatingForm(form);
    if (checked.errors) {
      setErrors(checked.errors);
      return;
    }
    setSaving(true);
    try {
      if (isNew) {
        await createRepeatingEntry(db, checked.values);
      } else {
        await updateRepeatingEntry(db, Number(id), checked.values);
      }
      showMessage(isNew ? 'Repeating entry added' : 'Repeating entry saved');
      router.back();
    } catch (saveError) {
      showError('Could not save', saveError);
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    const choice = await askChoice(
      'Delete this repeating entry?',
      `${data.entry.name} stops showing each month. Entries already saved from it are kept.`,
      [
        { text: 'Cancel', value: null, style: 'cancel' },
        { text: 'Delete', value: 'delete', style: 'destructive' },
      ],
    );
    if (!choice) {
      return;
    }
    try {
      await deleteRepeatingEntry(db, Number(id));
      showMessage('Repeating entry deleted');
      router.back();
    } catch (deleteError) {
      showError('Could not delete', deleteError);
    }
  }

  const title = isNew ? 'New Repeating Entry' : 'Edit Repeating Entry';
  if (error) {
    return <ErrorState message={error.message} onRetry={reload} />;
  }
  if (!data || !form) {
    return <LoadingState />;
  }

  return (
    <KeyboardAwareScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      bottomOffset={spacing.xl}
    >
      <Stack.Screen options={{ title }} />
      <Card>
        <View style={styles.form}>
          <Label text="Name" required />
          <TextField
            value={form.name}
            onChangeText={(text) => setField('name', text)}
            placeholder="For example: Rent"
            maxLength={MAX_REPEATING_NAME_LENGTH}
            autoFocus={isNew}
            error={errors.name}
            accessibilityLabel="Name"
          />
          <FieldError text={errors.name} />

          <Label text="Amount" required />
          <TextField
            value={form.amountText}
            onChangeText={(text) => setField('amountText', text)}
            placeholder="For example: 8000"
            keyboardType="decimal-pad"
            error={errors.amount}
            accessibilityLabel="Amount in rupees"
          />
          <FieldError text={errors.amount} />

          <Label text="Day of the month" required />
          <TextField
            value={form.dayText}
            onChangeText={(text) => setField('dayText', text)}
            placeholder="1 to 31"
            keyboardType="number-pad"
            maxLength={2}
            error={errors.day}
            accessibilityLabel="Day of the month, 1 to 31"
          />
          <FieldError text={errors.day} />
          <Text style={styles.hint}>On a shorter month, its last day is used (the 31st is the 30th in April).</Text>

          <Label text="Category" required />
          <CategoryIconRow
            categories={data.categories}
            selectedId={form.categoryId}
            onSelect={(categoryId) => setField('categoryId', categoryId)}
            onCreate={addCategory}
          />
          <FieldError text={errors.category} />
        </View>
      </Card>

      <Card>
        <PaymentLines
          values={form}
          onChange={setField}
          accounts={data.accounts}
          onCreateAccount={addAccount}
          errors={errors}
        />
      </Card>

      <Button label={isNew ? 'Add' : 'Save'} onPress={save} loading={saving} />
      {isNew ? null : <Button label="Delete repeating entry" variant="danger" onPress={remove} />}
    </KeyboardAwareScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xl },
  form: { gap: spacing.sm },
  label: { fontSize: fontSize.sm, fontWeight: '600', color: colors.text, marginTop: spacing.xs },
  required: { color: colors.danger },
  hint: { fontSize: fontSize.sm, color: colors.textMuted },
  error: { fontSize: fontSize.sm, color: colors.danger },
});
