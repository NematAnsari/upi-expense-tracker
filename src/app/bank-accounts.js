// Bank Accounts (the "Tiles" design): the accounts found in your bank SMS,
// plus any you add by hand.
//   The mint card says how many there are, with + Add account (a box to type
//   the name opens under it). The accounts are tiles, two a row, with a dashed
//   "Add account" tile last. Tap a tile to rename it in a sheet.

import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { StyleSheet } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { ErrorState, LoadingState } from '../components/basics/ScreenStates';
import { AddNameBox } from '../components/form/AddNameBox';
import { BankTiles, BankTotalCard, RenameAccountSheet } from '../components/sections/BankAccountCards';
import { colors, layout, spacing } from '../constants/theme';
import { createAccount, listAccounts, renameAccount } from '../db/accounts';
import { MAX_ACCOUNT_NAME_LENGTH } from '../domain/validation';
import { useFocusQuery } from '../hooks/useFocusQuery';
import { showError, showMessage } from '../utils/notify';

export default function BankAccountsScreen() {
  const db = useSQLiteContext();
  const loader = useCallback(() => listAccounts(db), [db]);
  const { data: accounts, error, reload } = useFocusQuery(loader);
  const [adding, setAdding] = useState(false);
  // The account in the rename sheet, or null while it is closed.
  const [renaming, setRenaming] = useState(null);

  // Resolves true when saved, so the sheet closes; on a problem it stays open.
  async function handleRename(account, nickname) {
    try {
      await renameAccount(db, account.id, nickname);
      showMessage('Account renamed');
      reload();
      return true;
    } catch (renameError) {
      showError('Could not rename', renameError);
      return false;
    }
  }

  // Throws with a message on failure; the box shows it.
  async function handleAdd(name) {
    await createAccount(db, name);
    showMessage('Account added');
    setAdding(false);
    reload();
  }

  if (error) {
    return <ErrorState onRetry={reload} />;
  }
  if (!accounts) {
    return <LoadingState />;
  }

  // While the add box is open, the button and the Add tile hide.
  const startAdding = adding ? null : () => setAdding(true);

  return (
    <KeyboardAwareScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      bottomOffset={spacing.xl}
    >
      <BankTotalCard count={accounts.length} onAdd={startAdding} />

      {adding ? (
        <AddNameBox
          placeholder="For example: SBI Salary"
          spokenLabel="New account name"
          maxLength={MAX_ACCOUNT_NAME_LENGTH}
          failText="Could not add the account."
          onAdd={handleAdd}
          onCancel={() => setAdding(false)}
        />
      ) : null}

      <BankTiles accounts={accounts} onRename={setRenaming} onAdd={startAdding} />

      {/* A fresh sheet for each account, so its box starts with that name. */}
      <RenameAccountSheet
        key={renaming?.id ?? 'closed'}
        account={renaming}
        onSave={handleRename}
        onClose={() => setRenaming(null)}
      />
    </KeyboardAwareScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: layout.screen,
});
