// Bank Accounts (the "Tiles" design, with "Select" to merge or delete): the
// accounts found in your bank SMS, plus any you add by hand.
//   The mint card says how many there are, with + Add account (a box to type
//   the name opens under it). The accounts are tiles, two a row, with a dashed
//   "Add account" tile last. Tap a tile to rename it in a sheet.
//   "Select to merge or delete": tap tiles to pick them, then Merge (two or
//   more; you choose which one to keep) or Delete (their entries stay, with no
//   bank). Both ask first. Later bank SMS with the digits of a merged account
//   go to the one kept; of a deleted one, to no bank (src/db/accounts.js).

import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { StyleSheet } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { Button } from '../components/basics/Button';
import { ErrorState, LoadingState } from '../components/basics/ScreenStates';
import { AddNameBox } from '../components/form/AddNameBox';
import {
  BankTiles,
  BankTotalCard,
  KeepAccountSheet,
  RenameAccountSheet,
  SelectBar,
} from '../components/sections/BankAccountCards';
import { colors, layout, spacing } from '../constants/theme';
import { createAccount, deleteAccounts, listAccountsToManage, mergeAccounts, renameAccount } from '../db/accounts';
import { deleteAllQuestion, deleteTitle, mergeAllQuestion } from '../domain/manageAccounts';
import { MAX_ACCOUNT_NAME_LENGTH } from '../domain/validation';
import { useFocusQuery } from '../hooks/useFocusQuery';
import { useOneAtATime } from '../hooks/useOneAtATime';
import { askChoice, showError, showMessage } from '../utils/notify';

export default function BankAccountsScreen() {
  const db = useSQLiteContext();
  const loader = useCallback(() => listAccountsToManage(db), [db]);
  const { data: accounts, error, reload } = useFocusQuery(loader);
  const [adding, setAdding] = useState(false);
  // The account in the rename sheet, or null while it is closed.
  const [renaming, setRenaming] = useState(null);
  // The picked account ids while selecting, or null when not selecting.
  const [selectedIds, setSelectedIds] = useState(null);
  const [keeping, setKeeping] = useState(false);
  const [busy, setBusy] = useState(false);
  const oneAtATime = useOneAtATime();
  const selecting = selectedIds != null;
  // Only accounts still on the list (one may have gone since it was picked).
  const chosen = selecting && accounts ? accounts.filter((account) => selectedIds.includes(account.id)) : [];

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

  function stopSelecting() {
    setSelectedIds(null);
    setKeeping(false);
  }

  function toggle(account) {
    setSelectedIds((ids) => (ids.includes(account.id) ? ids.filter((id) => id !== account.id) : [...ids, account.id]));
  }

  // Asks, then does the work once (a fast double tap is ignored) with the buttons greyed out.
  async function run(work, failTitle) {
    await oneAtATime(async () => {
      setBusy(true);
      try {
        await work();
      } catch (workError) {
        showError(failTitle, workError);
      } finally {
        setBusy(false);
        reload();
      }
    });
  }

  async function handleKeep(into) {
    const froms = chosen.filter((account) => account.id !== into.id);
    const choice = await askChoice(`Merge into ${into.nickname}?`, mergeAllQuestion(froms, into), [
      { text: 'Cancel', value: null, style: 'cancel' },
      { text: 'Merge', value: 'merge' },
    ]);
    if (choice !== 'merge') {
      return;
    }
    await run(async () => {
      await mergeAccounts(
        db,
        froms.map((account) => account.id),
        into.id,
      );
      stopSelecting();
      showMessage(`Merged into ${into.nickname}`);
    }, 'Could not merge');
  }

  async function handleDelete() {
    const doomed = chosen;
    const choice = await askChoice(deleteTitle(doomed), deleteAllQuestion(doomed), [
      { text: 'Cancel', value: null, style: 'cancel' },
      { text: 'Delete', value: 'delete', style: 'destructive' },
    ]);
    if (choice !== 'delete') {
      return;
    }
    await run(async () => {
      await deleteAccounts(
        db,
        doomed.map((account) => account.id),
      );
      stopSelecting();
      showMessage(doomed.length === 1 ? `${doomed[0].nickname} deleted` : `${doomed.length} accounts deleted`);
    }, 'Could not delete');
  }

  if (error) {
    return <ErrorState onRetry={reload} />;
  }
  if (!accounts) {
    return <LoadingState />;
  }

  // While the add box is open or while selecting, the button and the Add tile hide.
  const startAdding = adding || selecting ? null : () => setAdding(true);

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

      {selecting ? (
        <SelectBar
          count={chosen.length}
          busy={busy}
          onMerge={() => setKeeping(true)}
          onDelete={handleDelete}
          onCancel={stopSelecting}
        />
      ) : null}
      {!selecting && !adding && accounts.length > 0 ? (
        <Button label="Select to merge or delete" variant="secondary" onPress={() => setSelectedIds([])} />
      ) : null}

      <BankTiles
        accounts={accounts}
        onRename={setRenaming}
        onAdd={startAdding}
        selectedIds={selectedIds}
        onToggle={toggle}
      />

      {/* A fresh sheet for each account, so its box starts with that name. */}
      <RenameAccountSheet
        key={renaming?.id ?? 'closed'}
        account={renaming}
        onSave={handleRename}
        onClose={() => setRenaming(null)}
      />
      <KeepAccountSheet
        accounts={keeping && chosen.length >= 2 ? chosen : null}
        onPick={handleKeep}
        onClose={() => setKeeping(false)}
      />
    </KeyboardAwareScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: layout.screen,
});
