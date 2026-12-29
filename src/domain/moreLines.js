// The short live line on each tile of the More tab, so it reads at a glance
// what each screen holds right now. No database code, so it can be tested.
// Each line is { text, tone }: tone 'muted' (plain grey), 'ok' (green tick) or
// 'warn' (amber, something to do).

import { daysBetween } from '../utils/dates.js';
import { formatINRShort } from '../utils/money.js';
import { plural } from '../utils/text.js';
import { isBackupDue } from './autoBackupSchedule.js';

const muted = (text) => ({ text, tone: 'muted' });

/** "₹1,200 due", "Nothing due" or "No shops yet". shops: from listShopAccounts. */
export function shopLine(shops) {
  if (shops.length === 0) {
    return muted('No shops yet');
  }
  const duePaise = shops.reduce((sum, shop) => sum + Math.max(shop.duePaise, 0), 0);
  return muted(duePaise > 0 ? `${formatINRShort(duePaise)} due` : 'Nothing due');
}

/** "3 accounts" or "None yet". accounts: from listAccounts. */
export function bankLine(accounts) {
  return muted(accounts.length === 0 ? 'None yet' : plural(accounts.length, 'account', 'accounts'));
}

/**
 * "Working" (green), "Quiet 5 days" (amber: set up, but no bank message for
 * days) or "Needs 2 fixes" (amber), from the health card lines
 * (detectionSetupLines). null lines: detection is not in this build of the app.
 * quietDays: from getDaysSinceLastMessage, or null.
 */
export function detectionLine(lines, quietDays = null) {
  if (lines == null) {
    return muted('Not available');
  }
  const fixes = lines.filter((line) => line.status === 'fix').length;
  if (fixes > 0) {
    return { text: `Needs ${plural(fixes, 'fix', 'fixes')}`, tone: 'warn' };
  }
  return quietDays != null ? { text: `Quiet ${quietDays} days`, tone: 'warn' } : { text: 'Working', tone: 'ok' };
}

/** "Backup due" (amber, same rule as the Expenses reminder), "Saved today", "Saved 3 days ago" or "Not saved yet". */
export function backupLine(entryCount, lastBackupAt, now = Date.now()) {
  if (isBackupDue(entryCount, lastBackupAt, now)) {
    return { text: 'Backup due', tone: 'warn' };
  }
  if (lastBackupAt == null) {
    return muted('Not saved yet');
  }
  const days = daysBetween(lastBackupAt, now);
  if (days <= 0) {
    return muted('Saved today');
  }
  return muted(days === 1 ? 'Saved yesterday' : `Saved ${days} days ago`);
}

/** "14 in use": the categories shown on the form (hidden ones left out). categories: from listCategoriesToManage. */
export function categoryLine(categories) {
  return muted(`${categories.filter((category) => !category.isHidden).length} in use`);
}
