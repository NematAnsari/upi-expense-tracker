// The setup lines of the Payment detection health card, from what Android says.

/**
 * One line per setting: { key, title, status, text }.
 * status: 'ok' (green tick), 'fix' (amber, with a Fix button) or 'off' (your
 * own choice, nothing to fix). settings: { accessGranted, batteryUnrestricted,
 * remindersEnabled, remindersAllowed }. alertsSupported: false on an old app build.
 */
export function detectionSetupLines(settings, alertsSupported) {
  const lines = [
    settings.accessGranted
      ? { key: 'access', title: 'Notification access', status: 'ok', text: 'On: payments are detected' }
      : { key: 'access', title: 'Notification access', status: 'fix', text: 'Off: nothing is detected' },
    settings.batteryUnrestricted
      ? { key: 'battery', title: 'Battery', status: 'ok', text: 'Unrestricted: works in the background' }
      : { key: 'battery', title: 'Battery', status: 'fix', text: 'Restricted: may stop when the app is closed' },
  ];
  let alerts;
  if (!alertsSupported) {
    alerts = { status: 'off', text: 'Needs the latest app build' };
  } else if (settings.remindersEnabled && !settings.remindersAllowed) {
    alerts = { status: 'fix', text: 'Android is blocking them' };
  } else if (settings.remindersEnabled) {
    alerts = { status: 'ok', text: 'On: tap the alert to review' };
  } else {
    alerts = { status: 'off', text: 'Off: payments still wait in Review' };
  }
  lines.push({ key: 'alerts', title: 'Payment alerts', ...alerts });
  return lines;
}

/** "Payment detection is working" or "Detection needs 2 fixes". */
export function detectionHeadline(lines) {
  const fixes = lines.filter((line) => line.status === 'fix').length;
  if (fixes === 0) {
    return 'Payment detection is working';
  }
  return `Detection needs ${fixes} ${fixes === 1 ? 'fix' : 'fixes'}`;
}
