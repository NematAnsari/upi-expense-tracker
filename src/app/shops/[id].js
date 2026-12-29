// A shop account's statement, like its pages in your diary (the "Quick add"
// design): the mint card on top (name and ✎, what is due, how it adds up,
// + ₹40 and Pay), then every month open, newest first, like a passbook:
//   NOVEMBER 2026                              ₹2,500.00 due
//   [From Oct ₹1,000] [Taken · 38 times ₹1,500] [Paid ₹0]
//   4 Nov  XYZ Tea (3)                         −₹120.00 ▾
//   OCTOBER 2026                               ₹1,000.00 due
// ✎ opens the edit card: the name and amounts, and Remove for an account with no entries.

import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { StyleSheet } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { Button } from '../../components/basics/Button';
import { EmptyState, ErrorState, LoadingState } from '../../components/basics/ScreenStates';
import { ShopAccountForm } from '../../components/sections/ShopAccountForm';
import { ShopAccountHeader } from '../../components/sections/ShopAccountCards';
import { ShopMonthSection } from '../../components/sections/ShopMonthSection';
import { colors, layout, spacing } from '../../constants/theme';
import { deleteShopAccount, getShopAccount, listShopEntries, updateShopAccount } from '../../db/shopAccounts';
import { useDeleteTransaction } from '../../hooks/useDeleteTransaction';
import { useFocusQuery } from '../../hooks/useFocusQuery';
import { getMonthKey } from '../../utils/dates';
import { askChoice, showError, showMessage } from '../../utils/notify';
import { paiseToInputString, parseOptionalAmount } from '../../utils/money';

const NO_ENTRIES = [];

/** Entries grouped by month key: { '2026-11': [...] }, keeping their order. */
function groupByMonth(entries) {
  const byMonth = {};
  for (const entry of entries) {
    const key = getMonthKey(new Date(entry.occurredAt));
    (byMonth[key] ??= []).push(entry);
  }
  return byMonth;
}

export default function ShopStatementScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const { id } = useLocalSearchParams();
  const accountId = Number(id);
  // The "Edit account" card: null while closed, else what is typed in it.
  const [editing, setEditing] = useState(null);
  const [editError, setEditError] = useState(null);
  const [saving, setSaving] = useState(false);

  const loader = useCallback(async () => {
    const [account, entries] = await Promise.all([getShopAccount(db, accountId), listShopEntries(db, accountId)]);
    return { account, entries, entriesByMonth: groupByMonth(entries) };
  }, [db, accountId]);
  const { data, error, reload } = useFocusQuery(loader);
  const deleteWithConfirm = useDeleteTransaction(reload);
  const openEntry = useCallback(
    (transaction) => router.push({ pathname: '/transaction/[id]', params: { id: transaction.id } }),
    [router],
  );

  if (error) {
    return <ErrorState onRetry={reload} />;
  }
  if (!data) {
    return <LoadingState />;
  }
  if (!data.account) {
    return (
      <EmptyState
        art="search"
        title="Shop account not found"
        message="It may have been removed."
        actionLabel="Go back"
        onAction={() => router.back()}
      />
    );
  }

  function startEdit() {
    const { name, usualAmountPaise, openingDuePaise } = data.account;
    setEditError(null);
    setEditing({
      name,
      usualText: usualAmountPaise ? paiseToInputString(usualAmountPaise) : '',
      openingText: openingDuePaise ? paiseToInputString(openingDuePaise) : '',
    });
  }

  const updateEdit = (field, value) => {
    setEditing((current) => ({ ...current, [field]: value }));
    setEditError(null);
  };

  async function saveEdit() {
    const usual = parseOptionalAmount(editing.usualText);
    const opening = parseOptionalAmount(editing.openingText, { zeroOk: true });
    if (usual.error || opening.error) {
      setEditError(usual.error ?? opening.error);
      return;
    }
    setSaving(true);
    try {
      await updateShopAccount(db, accountId, {
        name: editing.name,
        usualAmountPaise: usual.paise,
        openingDuePaise: opening.paise ?? 0,
      });
      setEditing(null);
      showMessage('Account updated');
      reload();
    } catch (saveError) {
      setEditError(saveError.message || 'Could not save. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  async function removeAccount() {
    const choice = await askChoice(
      'Remove this shop account?',
      `${data.account.name} has no entries. This cannot be undone.`,
      [
        { text: 'Cancel', value: null, style: 'cancel' },
        { text: 'Remove', value: 'remove', style: 'destructive' },
      ],
    );
    if (!choice) {
      return;
    }
    try {
      await deleteShopAccount(db, accountId);
      showMessage('Shop account removed');
      router.back();
    } catch (removeError) {
      showError('Could not remove', removeError);
    }
  }

  const { account, entries, entriesByMonth } = data;
  // Newest month first, like turning back the diary's pages.
  const months = [...account.months].reverse();

  return (
    <KeyboardAwareScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      bottomOffset={spacing.xl}
    >
      {/* ✎ hides while the edit card is open under it. */}
      <ShopAccountHeader account={account} onChanged={reload} onEdit={editing ? null : startEdit} />

      {editing ? (
        <ShopAccountForm
          values={editing}
          onChange={updateEdit}
          error={editError}
          saving={saving}
          onCancel={() => setEditing(null)}
          onSave={saveEdit}
        >
          {/* Only an account with nothing in it can be removed. */}
          {entries.length === 0 ? (
            <Button label="Remove this account" variant="danger" onPress={removeAccount} disabled={saving} />
          ) : null}
        </ShopAccountForm>
      ) : null}

      {months.map((month) => (
        <ShopMonthSection
          key={month.monthKey}
          month={month}
          entries={entriesByMonth[month.monthKey] ?? NO_ENTRIES}
          onEdit={openEntry}
          onDelete={deleteWithConfirm}
        />
      ))}
    </KeyboardAwareScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: layout.screen,
});
