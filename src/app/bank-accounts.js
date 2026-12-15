// Bank Accounts: the accounts found in your bank SMS, plus any you add by hand.
// Tap one to give it a friendly name; "+ Add account" adds a new one.

import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { AccountRow } from '../components/rows/AccountRow';
import { Button } from '../components/basics/Button';
import { EmptyState, ErrorState, LoadingState } from '../components/basics/ScreenStates';
import { AddNameBox } from '../components/form/AddNameBox';
import { colors, fontSize, spacing } from '../constants/theme';
import { createAccount, listAccounts, renameAccount } from '../db/accounts';
import { MAX_ACCOUNT_NAME_LENGTH } from '../domain/validation';
import { useFocusQuery } from '../hooks/useFocusQuery';
import { showError, showMessage } from '../utils/notify';

// Lets the list scroll the box you are typing in (a nickname or a new account) above the keyboard.
const renderKeyboardAware = (props) => <KeyboardAwareScrollView {...props} bottomOffset={spacing.xl} />;

function Separator() {
  return <View style={styles.separator} />;
}

export default function BankAccountsScreen() {
  const db = useSQLiteContext();
  const loader = useCallback(() => listAccounts(db), [db]);
  const { data: accounts, error, reload } = useFocusQuery(loader);
  const [adding, setAdding] = useState(false);

  async function handleRename(account, nickname) {
    try {
      await renameAccount(db, account.id, nickname);
      showMessage('Account renamed');
      reload();
    } catch (renameError) {
      showError('Could not rename', renameError);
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

  // A plain element (not a component made here), so the text box keeps focus while typing.
  const header = (
    <View style={styles.header}>
      <Text style={styles.note}>Found in bank SMS (last 4 digits only), or add one.</Text>
      {adding ? (
        <AddNameBox
          placeholder="For example: SBI Salary"
          spokenLabel="New account name"
          maxLength={MAX_ACCOUNT_NAME_LENGTH}
          failText="Could not add the account."
          onAdd={handleAdd}
          onCancel={() => setAdding(false)}
        />
      ) : (
        <Button label="+ Add account" variant="secondary" onPress={() => setAdding(true)} />
      )}
    </View>
  );

  return (
    <FlatList
      style={styles.screen}
      contentContainerStyle={styles.content}
      data={accounts}
      keyExtractor={(account) => String(account.id)}
      keyboardShouldPersistTaps="handled"
      renderScrollComponent={renderKeyboardAware}
      ListHeaderComponent={header}
      ItemSeparatorComponent={Separator}
      renderItem={({ item }) => <AccountRow account={item} onSave={handleRename} />}
      ListEmptyComponent={
        <EmptyState
          title="No accounts yet"
          message="They appear after the first bank SMS is detected, or add one above."
        />
      }
    />
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingBottom: spacing.xl },
  header: { gap: spacing.md, marginBottom: spacing.md },
  note: { fontSize: fontSize.sm, color: colors.textMuted },
  separator: { height: spacing.md },
});
