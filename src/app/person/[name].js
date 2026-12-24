// One person's money given and taken: the dark green card (amount still open,
// how much came back, Gave | Got back | Open for), one big money back button
// with small pills, and the History timeline (oldest first, every detail).

import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Share, StyleSheet, Text, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { Button } from '../../components/basics/Button';
import { Card } from '../../components/basics/Card';
import { EmptyState, ErrorState, LoadingState } from '../../components/basics/ScreenStates';
import { TextField } from '../../components/basics/TextField';
import { PersonActions } from '../../components/sections/PersonActions';
import { PersonHero } from '../../components/sections/PersonHero';
import { PersonTimeline } from '../../components/sections/PersonTimeline';
import { colors, layout, spacing, type } from '../../constants/theme';
import { getPeopleBalances, renamePerson } from '../../db/people';
import { listTransactions } from '../../db/transactions';
import { personKey, reminderMessage, returnTypeFor } from '../../domain/people';
import { useDeleteTransaction } from '../../hooks/useDeleteTransaction';
import { useFocusQuery } from '../../hooks/useFocusQuery';
import { askChoice, showError, showMessage } from '../../utils/notify';
import { cleanName } from '../../utils/text';

const sameName = (a, b) => personKey(a) === personKey(b);

export default function PersonScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  // The person's name, from the address (/person/Rahul).
  const { name: personName } = useLocalSearchParams();
  const [renaming, setRenaming] = useState(false);
  const [newName, setNewName] = useState('');
  const [nameError, setNameError] = useState(null);

  const loader = useCallback(async () => {
    const [balances, entries] = await Promise.all([
      getPeopleBalances(db),
      listTransactions(db, { loansOnly: true, person: personName }),
    ]);
    const balance = balances.people.find((candidate) => sameName(candidate.person, personName)) ?? null;
    return { balance, entries, people: balances.people };
  }, [db, personName]);
  const { data, error, reload } = useFocusQuery(loader);
  const deleteWithConfirm = useDeleteTransaction(reload);

  function openNewEntry(loanType, amountPaise) {
    const params = { loanType, person: data?.balance?.person ?? personName };
    if (amountPaise) {
      params.amountPaise = amountPaise;
    }
    router.push({ pathname: '/transaction/new', params });
  }

  async function sendReminder() {
    try {
      await Share.share({ message: reminderMessage(data.balance) });
    } catch (shareError) {
      showError('Could not open sharing', shareError);
    }
  }

  function startRename() {
    setNewName(data.balance.person);
    setNameError(null);
    setRenaming(true);
  }

  async function applyRename(name) {
    try {
      await renamePerson(db, data.balance.person, name);
      setRenaming(false);
      showMessage('Name updated');
      // The page is keyed by name, so open it again under the new one.
      router.replace({ pathname: '/person/[name]', params: { name: cleanName(name) } });
    } catch (renameError) {
      showError('Could not rename', renameError);
    }
  }

  async function saveRename() {
    const name = newName.trim();
    if (!name) {
      setNameError('Enter a name.');
      return;
    }
    if (name === data.balance.person) {
      setRenaming(false);
      return;
    }
    // A name that already belongs to someone else combines both people.
    const existingPerson = data.people.find(
      (candidate) => sameName(candidate.person, name) && !sameName(candidate.person, data.balance.person),
    );
    if (!existingPerson) {
      applyRename(name);
      return;
    }
    const choice = await askChoice(
      `Combine with ${existingPerson.person}?`,
      `${existingPerson.person} is already in your list. All entries with ${data.balance.person} will move to ${existingPerson.person}, and the two will show as one person.`,
      [
        { text: 'Cancel', value: null, style: 'cancel' },
        { text: 'Combine', value: 'combine' },
      ],
    );
    if (choice) {
      applyRename(existingPerson.person);
    }
  }

  if (error) {
    return <ErrorState onRetry={reload} />;
  }
  if (!data) {
    return <LoadingState />;
  }

  const { balance, entries } = data;
  if (!balance) {
    return (
      <EmptyState
        art="search"
        title="Nothing recorded with this person"
        message="Their entries may have been deleted or renamed."
        actionLabel="Go back"
        onAction={() => router.back()}
      />
    );
  }

  const returnType = returnTypeFor(balance.status);

  return (
    // Keeps the rename box above the keyboard.
    <KeyboardAwareScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      bottomOffset={spacing.xl}
    >
      <PersonHero balance={balance} onRename={startRename} />

      <PersonActions
        balance={balance}
        onMoneyBack={() => openNewEntry(returnType, balance.amountPaise)}
        onRemind={sendReminder}
        onNewEntry={(loanType) => openNewEntry(loanType)}
      />

      {renaming ? (
        <Card title="Rename or combine">
          <View style={styles.renameBody}>
            <TextField
              value={newName}
              onChangeText={(text) => {
                setNewName(text);
                setNameError(null);
              }}
              placeholder="Person's name"
              maxLength={80}
              autoFocus
              error={nameError}
              accessibilityLabel="New name"
            />
            {nameError ? <Text style={styles.error}>{nameError}</Text> : null}
            <Text style={styles.muted}>
              {`${entries.length === 1 ? 'Renames 1 entry' : `Renames all ${entries.length} entries`}. Use an existing name to combine.`}
            </Text>
            <View style={styles.renameButtons}>
              <Button label="Cancel" variant="secondary" onPress={() => setRenaming(false)} style={styles.flex} />
              <Button label="Save" onPress={saveRename} style={styles.flex} />
            </View>
          </View>
        </Card>
      ) : null}

      <PersonTimeline
        entries={entries}
        onEdit={(entry) => router.push({ pathname: '/transaction/[id]', params: { id: entry.id } })}
        onDelete={deleteWithConfirm}
      />
    </KeyboardAwareScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: layout.screen,
  flex: { flex: 1 },
  muted: type.muted,
  error: type.error,
  renameBody: { gap: spacing.md },
  renameButtons: { flexDirection: 'row', gap: spacing.md },
});
