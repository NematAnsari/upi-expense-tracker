// Shop accounts (the "Quick add" design): shops where you take now and pay
// later, like the tea shop you keep a diary with. A mint card on top with how
// many shops, the total due and "+ New shop account" (which opens the form,
// with what is already due from your diary). Then one card per shop with what
// is due and + ₹40 and Pay right on the list; tap its name for its statement.

import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { StyleSheet } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { ErrorState, LoadingState } from '../../components/basics/ScreenStates';
import { ShopQuickCard, ShopTotalCard } from '../../components/sections/ShopAccountCards';
import { ShopAccountForm } from '../../components/sections/ShopAccountForm';
import { colors, layout, spacing } from '../../constants/theme';
import { createCategory, listCategories } from '../../db/categories';
import { createShopAccount, listShopAccounts } from '../../db/shopAccounts';
import { pickableCategories } from '../../domain/transactionForm';
import { useFocusQuery } from '../../hooks/useFocusQuery';
import { showMessage } from '../../utils/notify';
import { parseOptionalAmount } from '../../utils/money';

const EMPTY_FORM = { name: '', categoryId: null, usualText: '', openingText: '' };

export default function ShopAccountsScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const loader = useCallback(async () => {
    const [accounts, categories] = await Promise.all([listShopAccounts(db), listCategories(db)]);
    return { accounts, categories: pickableCategories(categories) };
  }, [db]);
  const { data, error, reload } = useFocusQuery(loader);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState(null);
  const [saving, setSaving] = useState(false);

  const updateField = (field, value) => {
    setForm((current) => ({ ...current, [field]: value }));
    setFormError(null);
  };

  function closeAdd() {
    setAdding(false);
    setForm(EMPTY_FORM);
    setFormError(null);
  }

  async function handleCreateCategory(name) {
    const category = await createCategory(db, name);
    reload();
    return category;
  }

  async function handleAdd() {
    if (saving) {
      return;
    }
    const usual = parseOptionalAmount(form.usualText);
    const opening = parseOptionalAmount(form.openingText, { zeroOk: true });
    if (!form.name.trim()) {
      setFormError('Enter the shop name.');
      return;
    }
    if (form.categoryId == null) {
      setFormError('Choose a category.');
      return;
    }
    if (usual.error || opening.error) {
      setFormError(usual.error ?? opening.error);
      return;
    }
    setSaving(true);
    try {
      const id = await createShopAccount(db, {
        name: form.name,
        categoryId: form.categoryId,
        usualAmountPaise: usual.paise,
        openingDuePaise: opening.paise ?? 0,
      });
      showMessage('Shop account added');
      closeAdd();
      router.push({ pathname: '/shops/[id]', params: { id } });
    } catch (createError) {
      setFormError(createError.message || 'Could not add the account.');
    } finally {
      setSaving(false);
    }
  }

  if (error) {
    return <ErrorState onRetry={reload} />;
  }
  if (!data) {
    return <LoadingState />;
  }

  return (
    <KeyboardAwareScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      bottomOffset={spacing.xl}
    >
      {/* The button hides while the form is open under the card. */}
      <ShopTotalCard accounts={data.accounts} onNew={adding ? null : () => setAdding(true)} />

      {adding ? (
        <ShopAccountForm
          isNew
          values={form}
          onChange={updateField}
          categories={data.categories}
          onCreateCategory={handleCreateCategory}
          error={formError}
          saving={saving}
          onCancel={closeAdd}
          onSave={handleAdd}
        />
      ) : null}

      {data.accounts.map((account) => (
        <ShopQuickCard
          key={account.id}
          account={account}
          onOpen={() => router.push({ pathname: '/shops/[id]', params: { id: account.id } })}
          onChanged={reload}
        />
      ))}
    </KeyboardAwareScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: layout.screen,
});
