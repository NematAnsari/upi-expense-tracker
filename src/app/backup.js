// Backup & restore (the "Tiles" design): save all your data to a file you keep
// off the phone (Google Drive, WhatsApp to yourself, email), and bring it back
// on this or a new phone. Restoring replaces what is on the phone, so it asks first.
//   The mint card says how safe your data is; Save backup and Restore are two
//   tiles; an amber "Restored the wrong file?" card with Undo shows only after
//   a restore; Automatic backup writes a file every day into a folder you pick once.

import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button } from '../components/basics/Button';
import { ErrorState, LoadingState } from '../components/basics/ScreenStates';
import { ICONS } from '../components/icons/icons';
import { AutoBackupCard } from '../components/sections/AutoBackupCard';
import { BackupStatusCard } from '../components/sections/BackupStatusCard';
import { MoreTile } from '../components/sections/MoreTiles';
import { colors, layout, radius, spacing, type } from '../constants/theme';
import { checkBackup, countTransactions, getLastBackupAt, markBackupSaved, restoreBackup } from '../db/backup';
import { PHONE_KEYS, getAutoBackupSettings, setPhoneSetting } from '../db/phoneSettings';
import { useFocusQuery } from '../hooks/useFocusQuery';
import { useOneAtATime } from '../hooks/useOneAtATime';
import { pickBackupFolder, writeAutoBackup } from '../services/autoBackup';
import { syncAutoBackupTask } from '../services/autoBackupTask';
import {
  clearSafetyCopy,
  dropPreparedSafetyCopy,
  keepSafetyCopy,
  pickBackup,
  prepareSafetyCopy,
  readSafetyCopy,
  readSafetySummary,
  shareBackup,
} from '../services/backupFile';
import { formatOrdinalDate } from '../utils/dates';
import { askChoice, showError, showMessage, showProblem } from '../utils/notify';
import { plural } from '../utils/text';

const entriesText = (count) => plural(count, 'entry', 'entries');

export default function BackupScreen() {
  const db = useSQLiteContext();
  // busy: a restore or an automatic backup change is running. saving: Save backup file
  // is running (its own spinner). Each blocks the other buttons.
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const blocked = busy || saving;
  // busy and saving only change on the next render: this stops a fast second tap.
  const oneAtATime = useOneAtATime();

  const loader = useCallback(async () => {
    const [entries, lastBackupAt, undoCopy, autoBackup] = await Promise.all([
      countTransactions(db),
      getLastBackupAt(db),
      // How many entries were on the phone before the last restore, if a restore was done.
      readSafetySummary(),
      getAutoBackupSettings(db),
    ]);
    return { entries, lastBackupAt, undoCopy, autoBackup };
  }, [db]);
  const { data, error, reload } = useFocusQuery(loader);

  // Android does not say whether the file was saved or the share sheet just closed,
  // so it asks: only Yes counts as a backup (the reminders go by it).
  function handleSave() {
    return oneAtATime(async () => {
      setSaving(true);
      try {
        const entries = await shareBackup(db);
        const saved = await askChoice('Did you save the backup?', '', [
          { text: 'Not yet', value: null, style: 'cancel' },
          { text: 'Yes, saved', value: 'saved' },
        ]);
        if (saved) {
          await markBackupSaved(db);
          showMessage(`Backup ready: ${entriesText(entries)}`);
        }
      } catch (saveError) {
        showError('Could not save the backup', saveError);
      } finally {
        setSaving(false);
        reload();
      }
    });
  }

  /** Runs one restore (`replaceData` resolves to its summary) and tells how it went. */
  async function runRestore(replaceData) {
    setBusy(true);
    try {
      const summary = await replaceData();
      showMessage(`Restored ${entriesText(summary.entries)}`);
    } catch (restoreError) {
      showError('Could not restore', restoreError, '\n\nNothing was changed.');
    } finally {
      setBusy(false);
      reload();
    }
  }

  function restoreFrom(backup) {
    return runRestore(async () => {
      // What is here now, saved before anything changes, so a restore from the wrong file
      // can be undone. If it cannot be saved, the restore does not start. It replaces the
      // last copy only once this restore worked: a failed one changes nothing.
      await prepareSafetyCopy(db);
      let summary;
      try {
        summary = await restoreBackup(db, backup);
      } catch (restoreError) {
        dropPreparedSafetyCopy();
        throw restoreError;
      }
      await keepSafetyCopy();
      return summary;
    });
  }

  function undoRestore(copy) {
    return runRestore(async () => {
      const summary = await restoreBackup(db, copy);
      // The copy is used up once it is back.
      clearSafetyCopy();
      return summary;
    });
  }

  function handleRestore() {
    return oneAtATime(pickAndRestore);
  }

  async function pickAndRestore() {
    let backup = null;
    try {
      backup = await pickBackup();
    } catch (pickError) {
      showError('Could not open the file', pickError);
      return;
    }
    if (!backup) {
      return;
    }
    const checked = checkBackup(backup);
    if (checked.error) {
      showProblem('Cannot restore this file', checked.error);
      return;
    }
    const from = checked.summary.createdAt ? ` saved on ${formatOrdinalDate(checked.summary.createdAt)}` : '';
    const choice = await askChoice(
      'Replace all data?',
      `The backup${from} has ${entriesText(checked.summary.entries)}. ` +
        `It replaces the ${entriesText(data.entries)} on this phone and clears waiting payments. ` +
        'You can undo this here.',
      [
        { text: 'Cancel', value: null, style: 'cancel' },
        { text: 'Replace', value: 'replace', style: 'destructive' },
      ],
    );
    if (choice) {
      await restoreFrom(backup);
    }
  }

  /** Saves today's file straight away, so you see at once that the folder works. */
  async function backUpNow(folder, doneMessage) {
    const result = await writeAutoBackup(db, folder);
    if (result.ok) {
      showMessage(doneMessage);
    } else {
      showProblem('Could not save to that folder', `${result.error}\n\nTry choosing the folder again.`);
    }
  }

  // Turning it on asks for a folder the first time.
  async function toggleAutoBackup(on) {
    setBusy(true);
    try {
      if (!on) {
        await setPhoneSetting(db, PHONE_KEYS.autoBackupOn, '');
        await syncAutoBackupTask(false);
        showMessage('Automatic backup is off');
        return;
      }
      let folder = data.autoBackup.folder;
      if (!folder) {
        folder = await pickBackupFolder();
        if (!folder) {
          return;
        }
        await setPhoneSetting(db, PHONE_KEYS.autoBackupFolder, folder);
      }
      await setPhoneSetting(db, PHONE_KEYS.autoBackupOn, '1');
      await syncAutoBackupTask(true);
      await backUpNow(folder, "Automatic backup is on. Today's file is saved.");
    } catch (toggleError) {
      showError('Could not change automatic backup', toggleError);
    } finally {
      setBusy(false);
      reload();
    }
  }

  async function changeFolder() {
    setBusy(true);
    try {
      const folder = await pickBackupFolder();
      if (!folder) {
        return;
      }
      await setPhoneSetting(db, PHONE_KEYS.autoBackupFolder, folder);
      if (data.autoBackup.on) {
        await backUpNow(folder, "Folder changed. Today's file is saved there.");
      } else {
        showMessage('Folder chosen');
      }
    } catch (folderError) {
      showError('Could not use that folder', folderError);
    } finally {
      setBusy(false);
      reload();
    }
  }

  function handleUndoRestore() {
    return oneAtATime(askAndUndo);
  }

  async function askAndUndo() {
    // Read in full only now: the screen itself needs just the number of entries.
    const copy = await readSafetyCopy();
    const checked = checkBackup(copy);
    if (checked.error) {
      showProblem('Cannot undo the restore', checked.error);
      return;
    }
    const choice = await askChoice(
      'Undo the last restore?',
      `This brings back the ${entriesText(checked.summary.entries)} that were on this phone before the restore, and replaces what is here now.`,
      [
        { text: 'Cancel', value: null, style: 'cancel' },
        { text: 'Undo restore', value: 'undo', style: 'destructive' },
      ],
    );
    if (choice) {
      await undoRestore(copy);
    }
  }

  if (error) {
    return <ErrorState onRetry={reload} />;
  }
  if (!data) {
    return <LoadingState />;
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <BackupStatusCard entries={data.entries} lastBackupAt={data.lastBackupAt} />

      {/* Each tile waits while the other one, or an automatic backup change, is running. */}
      <View style={styles.tiles}>
        <MoreTile
          icon={ICONS.download}
          title="Save backup"
          line={{ text: saving ? 'Saving...' : 'Share one file', tone: 'muted' }}
          onPress={handleSave}
          disabled={blocked}
        />
        <MoreTile
          icon={ICONS.back}
          title="Restore"
          line={{ text: busy ? 'Please wait...' : 'From a file', tone: 'muted' }}
          onPress={handleRestore}
          disabled={blocked}
        />
      </View>
      <Text style={styles.muted}>
        Save makes one file with everything: keep it off the phone (Google Drive, WhatsApp or email). Restore replaces
        everything on this phone with what is in the file.
      </Text>

      {data.undoCopy ? (
        <View style={styles.undoCard}>
          <Text style={styles.undoTitle}>Restored the wrong file?</Text>
          <Text style={styles.muted}>
            {`A copy from before your last restore is kept on this phone (${entriesText(data.undoCopy.entries)}).`}
          </Text>
          <Button label="Undo last restore" variant="secondary" onPress={handleUndoRestore} disabled={blocked} />
        </View>
      ) : null}

      <AutoBackupCard
        autoBackup={data.autoBackup}
        busy={blocked}
        onToggle={toggleAutoBackup}
        onChangeFolder={changeFolder}
      />

      <Text style={styles.muted}>The file has no password. Keep it somewhere private.</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: layout.screen,
  tiles: { flexDirection: 'row', gap: spacing.md },
  muted: type.muted,
  // Soft amber: only after a restore, to undo it.
  undoCard: { gap: spacing.sm, padding: spacing.lg, borderRadius: radius.card, backgroundColor: colors.warningSoft },
  undoTitle: type.rowTitle,
});
