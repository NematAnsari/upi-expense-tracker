// Settings for this phone only (app lock, automatic backup, reminders). Backups
// leave out keys starting with "device_", so they never reach another phone.

export const PHONE_PREFIX = 'device_';

export const PHONE_KEYS = {
  appLock: 'device_app_lock',
  autoBackupOn: 'device_auto_backup_on',
  // The folder you picked, as Android names it (a content:// address).
  autoBackupFolder: 'device_auto_backup_folder',
  autoBackupLastAt: 'device_auto_backup_last_at',
  // Why the last automatic backup failed, or empty when it worked.
  autoBackupError: 'device_auto_backup_error',
  // '0' when "Return by" reminders are off. Not set means on.
  returnReminders: 'device_return_reminders',
};

/** One setting's text, or null when it was never set (or set to empty). */
export async function getPhoneSetting(db, key) {
  const row = await db.getFirstAsync('SELECT value FROM settings WHERE key = ?', [key]);
  return row?.value ? row.value : null;
}

/** Saves one setting. null or '' clears it. */
export async function setPhoneSetting(db, key, value) {
  await db.runAsync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', [
    key,
    value == null ? '' : String(value),
  ]);
}

/** The automatic backup settings together: { on, folder, lastAt, error }. */
export async function getAutoBackupSettings(db) {
  const { autoBackupOn, autoBackupFolder, autoBackupLastAt, autoBackupError } = PHONE_KEYS;
  const rows = await db.getAllAsync('SELECT key, value FROM settings WHERE key IN (?, ?, ?, ?)', [
    autoBackupOn,
    autoBackupFolder,
    autoBackupLastAt,
    autoBackupError,
  ]);
  // Empty counts as not set, as in getPhoneSetting.
  const values = Object.fromEntries(rows.map((row) => [row.key, row.value || null]));
  return {
    on: values[autoBackupOn] === '1',
    folder: values[autoBackupFolder] ?? null,
    lastAt: values[autoBackupLastAt] ? Number(values[autoBackupLastAt]) : null,
    error: values[autoBackupError] ?? null,
  };
}

/** True unless "Return by" reminders were turned off on this phone. */
export async function getReturnRemindersOn(db) {
  return (await getPhoneSetting(db, PHONE_KEYS.returnReminders)) !== '0';
}

/** Turns "Return by" reminders on or off for this phone. */
export async function setReturnRemindersOn(db, on) {
  await setPhoneSetting(db, PHONE_KEYS.returnReminders, on ? '1' : '0');
}
