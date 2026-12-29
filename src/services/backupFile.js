// Moves a backup between the database and a file: save one and open the
// share sheet (Google Drive, WhatsApp, email...), or pick one and read it.

import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { buildBackup } from '../db/backup';
import { getMonthKey } from '../utils/dates';

/** Deletes `file` if it is there. Never throws. */
function discardFile(file) {
  try {
    if (file.exists) {
      file.delete();
    }
  } catch (error) {
    console.warn('Could not remove a file', error);
  }
}

/** Writes `data` as JSON into `file`, replacing any file already there. Resolves once it is written. */
async function writeJsonFile(file, data) {
  if (file.exists) {
    file.delete();
  }
  file.create();
  await file.write(JSON.stringify(data));
}

// A file made for the share sheet holds all your data. It stays in the cache
// this long, so the app you shared it to has time to read it, then it goes.
const SHARE_COPY_KEEP_MS = 60 * 60 * 1000;
const SHARE_COPY_NAME = /^expense-backup-.*-(\d+)\.json$/;

/** Deletes the files made for the share sheet more than an hour ago. Never throws. */
export function clearOldShareCopies(now = Date.now()) {
  try {
    for (const item of new Directory(Paths.cache).list()) {
      const madeAt = Number(item.name.match(SHARE_COPY_NAME)?.[1]);
      if (madeAt && now - madeAt > SHARE_COPY_KEEP_MS) {
        item.delete();
      }
    }
  } catch (error) {
    console.warn('Could not remove old backup copies', error);
  }
}

/**
 * Writes a backup file and opens the share sheet so you can keep it somewhere
 * safe off the phone. Returns how many entries it holds. Android does not say
 * whether the file was really saved or the sheet just closed, so the screen
 * asks before marking the backup as saved (markBackupSaved).
 */
export async function shareBackup(db) {
  clearOldShareCopies();
  const backup = await buildBackup(db);
  const file = new File(Paths.cache, `expense-backup-${getMonthKey()}-${Date.now()}.json`);
  await writeJsonFile(file, backup);
  if (!(await Sharing.isAvailableAsync())) {
    throw new Error('Sharing is not available on this phone.');
  }
  await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: 'Save your backup' });
  return backup.tables.transactions.length;
}

/** Lets you pick a backup file. Returns the parsed backup, or null if you canceled. */
export async function pickBackup() {
  const result = await DocumentPicker.getDocumentAsync({
    // Some apps label .json files as plain text or a generic file.
    type: ['application/json', 'text/plain', 'application/octet-stream'],
    copyToCacheDirectory: true,
  });
  if (result.canceled) {
    return null;
  }
  const file = new File(result.assets[0].uri);
  const text = await file.text();
  // The picker copied the file into the app's cache, and that copy holds all
  // your data, so it goes now. Never anything outside the cache.
  if (file.uri.startsWith(Paths.cache.uri)) {
    try {
      file.delete();
    } catch (error) {
      console.warn('Could not remove the picked copy', error);
    }
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new Error('This file is not a backup from this app.');
  }
}

// Kept inside the app's own storage (not the cache, which Android may clear).
const safetyFile = () => new File(Paths.document, 'before-restore.json');
// What the Backup screen shows about that copy ({ entries }, or null when there is
// none), read once per app session: the copy itself can be several MB with years
// of entries, so it is read in full only for Undo. undefined: not read yet.
let safetySummary;
// The next copy: written before a restore starts, kept only once it worked.
const nextSafetyFile = () => new File(Paths.document, 'before-restore-next.json');

/**
 * Writes what is on the phone right now, before a restore replaces it, so a
 * restore from the wrong file can be undone: everything, plus the bank
 * payments waiting on Review (they never go in a backup you share). Throws
 * when it cannot be written (a full phone, for example): the restore must
 * not start then, or "You can undo this" would not be true.
 */
export async function prepareSafetyCopy(db) {
  const copy = await buildBackup(db, Date.now(), { withWaiting: true });
  try {
    await writeJsonFile(nextSafetyFile(), copy);
  } catch (error) {
    console.error('Could not write the copy for Undo', error);
    discardFile(nextSafetyFile());
    throw new Error('A copy for Undo could not be saved first. Free up some space on the phone and try again.');
  }
}

/**
 * Once the restore worked: the copy from prepareSafetyCopy becomes the one
 * Undo goes back to (only the latest is kept). If that fails, both go, so
 * Undo never brings back the wrong data.
 */
export async function keepSafetyCopy() {
  // Read again on the next visit to Backup, whatever happens below.
  safetySummary = undefined;
  try {
    await nextSafetyFile().move(safetyFile(), { overwrite: true });
  } catch (error) {
    console.error('Could not keep the copy for Undo', error);
    discardFile(safetyFile());
    discardFile(nextSafetyFile());
  }
}

/** When the restore failed: the prepared copy goes, the older one stays. */
export function dropPreparedSafetyCopy() {
  discardFile(nextSafetyFile());
}

/** The copy saved before the last restore, or null when there is none (or it cannot be read). */
export async function readSafetyCopy() {
  const file = safetyFile();
  if (!file.exists) {
    return null;
  }
  try {
    return JSON.parse(await file.text());
  } catch {
    return null;
  }
}

/** { entries } of the copy saved before the last restore, or null when there is none. Read once per app session. */
export async function readSafetySummary() {
  if (safetySummary === undefined) {
    const copy = await readSafetyCopy();
    safetySummary = copy ? { entries: copy.tables?.transactions?.length ?? 0 } : null;
  }
  return safetySummary;
}

/** Removes the safety copy once it was used. Never throws: Undo already worked by then. */
export function clearSafetyCopy() {
  safetySummary = null;
  discardFile(safetyFile());
}
