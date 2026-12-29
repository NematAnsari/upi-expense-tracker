// Rules for backups: when a backup is due again, when the daily automatic one
// is due, what its file is called, and which old files go. No file or database
// code, so it can be tested.

import { daysBetween, getDayKey } from '../utils/dates.js';

// A backup older than this many days is due again (the "Backup due" reminders).
const BACKUP_EVERY_DAYS = 7;

/** True when a backup reminder is needed: there is something to back up and no backup in the last week. */
export function isBackupDue(entryCount, lastBackupAt, now = Date.now()) {
  if (entryCount === 0) {
    return false;
  }
  return lastBackupAt == null || daysBetween(lastBackupAt, now) >= BACKUP_EVERY_DAYS;
}

/**
 * The headline of the Backup screen's mint card: { title, tone }. tone: 'due'
 * (amber, same rule as the reminder), 'ok' (green) or 'empty' (nothing saved
 * yet and nothing to back up).
 */
export function backupStatus(entryCount, lastBackupAt, now = Date.now()) {
  if (isBackupDue(entryCount, lastBackupAt, now)) {
    return { title: lastBackupAt == null ? 'No backup yet' : 'Backup due', tone: 'due' };
  }
  if (lastBackupAt == null) {
    return { title: 'No backup yet', tone: 'empty' };
  }
  return { title: 'Your data is backed up', tone: 'ok' };
}

const PREFIX = 'expense-auto-backup-';
// One file a day; this many days are kept.
export const AUTO_BACKUPS_KEPT = 7;

/** Due when no automatic backup was made yet today (by the phone's own calendar). */
export function isAutoBackupDue(lastAt, now = Date.now()) {
  return lastAt == null || getDayKey(lastAt) !== getDayKey(now);
}

/** "expense-auto-backup-2026-11-11.json": one file per day, so a second run the same day replaces it. */
export function autoBackupFileName(now = Date.now()) {
  return `${PREFIX}${getDayKey(now)}.json`;
}

/** True for a file this feature made (other files in the folder are never touched). */
export function isAutoBackupFile(name) {
  return name.startsWith(PREFIX) && name.endsWith('.json');
}

/**
 * Which automatic backup files to delete so only the newest `keep` stay.
 * names: every file name in the folder. The date in the name sorts as text.
 */
export function autoBackupsToRemove(names, keep = AUTO_BACKUPS_KEPT) {
  return names.filter(isAutoBackupFile).sort().reverse().slice(keep);
}
