// The setup lines of the Payment detection screen, from what Android says.

/**
 * One line per setting: { key, title, status, text, short }. short: the word on its tile ("On").
 * status: 'ok' (green tick), 'fix' (amber, with a Fix button) or 'off' (your
 * own choice, nothing to fix). settings: { accessGranted, batteryUnrestricted,
 * remindersEnabled, remindersAllowed }. alertsSupported: false on an old app build.
 */
export function detectionSetupLines(settings, alertsSupported) {
  const lines = [
    settings.accessGranted
      ? { key: 'access', title: 'Notification access', status: 'ok', text: 'On: payments are detected', short: 'On' }
      : { key: 'access', title: 'Notification access', status: 'fix', text: 'Off: nothing is detected', short: 'Off' },
    settings.batteryUnrestricted
      ? {
          key: 'battery',
          title: 'Battery',
          status: 'ok',
          text: 'Unrestricted: works in the background',
          short: 'Unrestricted',
        }
      : {
          key: 'battery',
          title: 'Battery',
          status: 'fix',
          text: 'Restricted: may stop when the app is closed',
          short: 'Restricted',
        },
  ];
  let alerts;
  if (!alertsSupported) {
    alerts = { status: 'off', text: 'Needs the latest app build', short: 'Not in this build' };
  } else if (settings.remindersEnabled && !settings.remindersAllowed) {
    alerts = { status: 'fix', text: 'Android is blocking them', short: 'Blocked' };
  } else if (settings.remindersEnabled) {
    alerts = { status: 'ok', text: 'On: tap the alert to review', short: 'On' };
  } else {
    alerts = { status: 'off', text: 'Off: payments still wait in Review', short: 'Off' };
  }
  lines.push({ key: 'alerts', title: 'Payment alerts', ...alerts });
  return lines;
}

/** A tile's live line (as on More): "On" in green, or "Off, tap to fix" in amber. */
export function tileLine(line) {
  if (line.status === 'fix') {
    return { text: `${line.short}, tap to fix`, tone: 'warn' };
  }
  return { text: line.short, tone: line.status === 'ok' ? 'ok' : 'muted' };
}

/**
 * "Payment detection is working", "No bank message for 5 days" (all set up,
 * but nothing read for days: Android may have stopped the reader) or
 * "Detection needs 2 fixes". quietDays: from getDaysSinceLastMessage, or null.
 */
export function detectionHeadline(lines, quietDays = null) {
  const fixes = lines.filter((line) => line.status === 'fix').length;
  if (fixes === 0) {
    return quietDays != null ? `No bank message for ${quietDays} days` : 'Payment detection is working';
  }
  return `Detection needs ${fixes} ${fixes === 1 ? 'fix' : 'fixes'}`;
}
