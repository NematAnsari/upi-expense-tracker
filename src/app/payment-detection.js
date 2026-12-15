// Payment Detection: one health card (notification access, battery, payment
// alerts), the waiting payments as cards you add right there, and the earlier
// bank messages as quiet rows that open a details sheet.

import { useFocusEffect, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState, PermissionsAndroid, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  areRemindersEnabled,
  canShowReminders,
  isAvailable,
  isBatteryUnrestricted,
  isPermissionGranted,
  openAppSettings,
  openPermissionSettings,
  setRemindersEnabled,
  supportsReminders,
} from '../../modules/upi-notification-listener';
import { EmptyState } from '../components/basics/ScreenStates';
import { UndoBar } from '../components/basics/UndoBar';
import { CapturedMessageRow } from '../components/rows/CapturedMessageRow';
import { DetectionHealthCard } from '../components/sections/DetectionHealthCard';
import { MessageSheet } from '../components/sections/MessageSheet';
import { WaitingPaymentCard } from '../components/sections/WaitingPaymentCard';
import { colors, fontSize, radius, spacing } from '../constants/theme';
import { listCategories } from '../db/categories';
import {
  addDetectedAsTransaction,
  findDuplicateEntryId,
  ignoreDetected,
  linkDetectedToEntry,
  listPendingDetected,
  listRecentDetected,
  undoAddDetected,
  undoLinkDetected,
  unignoreDetected,
} from '../db/detected';
import { checkReturnAmount, getPeopleBalances } from '../db/people';
import { listRepeatingEntries, listRepeatingMonths } from '../db/repeating';
import { checkShopPayment, listShopAccounts } from '../db/shopAccounts';
import { getTransaction } from '../db/transactions';
import { detectionSetupLines } from '../domain/detectionHealth';
import { loanLabel } from '../domain/entryTypes';
import { quickAddValues } from '../domain/messageActions';
import { suggestReturnType } from '../domain/people';
import { findRepeatingMatch, isPlainExpense, monthRecordKey } from '../domain/repeating';
import { transactionFor } from '../domain/reviewChoices';
import { ACTIVITIES } from '../domain/transactionForm';
import { useUndoableAction } from '../hooks/useUndoableAction';
import { syncDetectedPayments } from '../services/detection';
import { formatINR } from '../utils/money';
import { askChoice, showError, showMessage } from '../utils/notify';

/** Reads every setting from Android at once. These checks are instant. */
function readSettings() {
  return {
    accessGranted: isPermissionGranted(),
    batteryUnrestricted: isBatteryUnrestricted(),
    remindersEnabled: areRemindersEnabled(),
    remindersAllowed: canShowReminders(),
  };
}

/** Android 13+ asks before an app may show notifications. Resolves true if allowed. */
async function requestNotificationPermission() {
  if (canShowReminders()) {
    return true;
  }
  const result = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
  return result === PermissionsAndroid.RESULTS.GRANTED;
}

/**
 * The waiting payments with the same suggestions as on Review (money back, a
 * repeating entry, an entry you typed), plus the categories, people and shop accounts the cards need.
 */
async function loadWaiting(db) {
  const categories = await listCategories(db);
  const [pending, balances, repeatingEntries, repeatingMonths, shopAccounts] = await Promise.all([
    listPendingDetected(db, categories),
    getPeopleBalances(db),
    listRepeatingEntries(db),
    listRepeatingMonths(db),
    listShopAccounts(db),
  ]);
  const doneKeys = new Set(repeatingMonths.map((record) => monthRecordKey(record.repeatingId, record.monthKey)));
  const items = pending.map((item) => ({
    ...item,
    suggestion: item.possibleDuplicate ? null : suggestReturnType(item, balances.people),
    repeatingMatch:
      item.possibleDuplicate || item.handMatch ? null : findRepeatingMatch(item, repeatingEntries, doneKeys),
  }));
  return { items, categories, people: balances.people, shopAccounts };
}

/**
 * The entry a waiting card becomes, from its picks: a payment to a shop account
 * (built the same way as on Review), or a normal entry. Returns { values } or { error }.
 */
function cardValues(item, pick, waiting) {
  if (pick.kind !== 'shop') {
    return quickAddValues(item, pick, waiting.categories);
  }
  if (waiting.shopAccounts.length === 0) {
    return { error: 'Choose a shop.' };
  }
  const choices = { types: { [item.id]: 'shop' }, shops: { [item.id]: pick.shopAccountId }, categories: {} };
  return { values: transactionFor(item, choices, waiting) };
}

/** What the sheet needs for an earlier message: an added one's entry, or what a duplicate repeats. */
async function loadMessageDetails(db, message) {
  if (message.status === 'added') {
    return { entry: message.transactionId != null ? await getTransaction(db, message.transactionId) : null };
  }
  if (message.status === 'duplicate') {
    return { firstEntryId: await findDuplicateEntryId(db, message) };
  }
  return {};
}

export default function PaymentDetectionScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const [settings, setSettings] = useState(readSettings);
  const [messages, setMessages] = useState([]);
  const [waiting, setWaiting] = useState({ items: [], categories: [], people: [], shopAccounts: [] });
  const [refreshing, setRefreshing] = useState(false);
  // The message open in the sheet, and what was loaded for it (null while loading).
  const [openMessage, setOpenMessage] = useState(null);
  const [details, setDetails] = useState(null);
  // The choices on a waiting card whose ⓘ opened the sheet (for "Edit and add").
  const openPick = useRef(null);

  const refresh = useCallback(async () => {
    setSettings(readSettings());
    try {
      await syncDetectedPayments(db);
      const [recent, loaded] = await Promise.all([listRecentDetected(db), loadWaiting(db)]);
      setMessages(recent);
      setWaiting(loaded);
    } catch (error) {
      showError('Could not load bank messages', error);
    }
  }, [db]);
  const { busy, undoAction, runWithUndo, handleUndo, hideUndo } = useUndoableAction(refresh);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  // Coming back from Android Settings does not change screens, so also refresh
  // whenever the app returns to the foreground.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        refresh();
      }
    });
    return () => subscription.remove();
  }, [refresh]);

  async function pullToRefresh() {
    setRefreshing(true);
    await refresh();
    setRefreshing(false);
  }

  async function handleRemindersChange(turnOn) {
    if (turnOn) {
      const allowed = await requestNotificationPermission();
      if (!allowed) {
        Alert.alert(
          'Notifications are blocked',
          'To get payment alerts, allow notifications for Expense Tracker in app info.',
          [
            { text: 'Not now', style: 'cancel' },
            { text: 'Open app info', onPress: openAppSettings },
          ],
        );
      }
    }
    setRemindersEnabled(turnOn);
    setSettings(readSettings());
  }

  // Access opens Android's notification access list; battery and blocked alerts open app info.
  function handleFix(key) {
    if (key === 'access') {
      openPermissionSettings();
    } else {
      openAppSettings();
    }
  }

  async function openSheet(message) {
    openPick.current = null;
    setOpenMessage(message);
    setDetails(null);
    try {
      setDetails(await loadMessageDetails(db, message));
    } catch (error) {
      closeSheet();
      showError('Could not open this message', error);
    }
  }

  // The ⓘ on a waiting card: its details are already loaded.
  function openWaitingSheet(item, pick) {
    openPick.current = pick;
    setOpenMessage(item);
    setDetails({ item });
  }

  function closeSheet() {
    setOpenMessage(null);
    setDetails(null);
  }

  function go(params) {
    closeSheet();
    router.push(params);
  }

  /** Add on a waiting card. Returns an error to show on the card, or null. */
  async function handleAdd(item, pick) {
    try {
      const result = cardValues(item, pick, waiting);
      if (result.error) {
        return result.error;
      }
      const { values } = result;
      // Money back cannot be more than what is left, and a shop payment not more than what is due.
      const tooMuch = values.shopEntry
        ? await checkShopPayment(db, values.shopAccountId, values.amountPaise)
        : await checkReturnAmount(db, values);
      if (tooMuch) {
        return tooMuch;
      }
      if (item.possibleDuplicate || item.handMatch) {
        const sure = await askChoice(
          'Add this anyway?',
          'It looks like the same payment as one already in your list. Adding both will count it twice.',
          [
            { text: 'Cancel', value: false, style: 'cancel' },
            { text: 'Add anyway', value: true },
          ],
        );
        if (!sure) {
          return null;
        }
      }
      const repeating =
        item.repeatingMatch && isPlainExpense(values)
          ? { repeatingId: item.repeatingMatch.entry.id, monthKey: item.repeatingMatch.monthKey }
          : null;
      const what = values.shopEntry
        ? `Payment to ${values.merchant}`
        : (loanLabel(values.loanType) ?? (item.direction === 'credit' ? 'Income' : 'Expense'));
      await runWithUndo(
        () => addDetectedAsTransaction(db, item.id, values, null, repeating),
        () => undoAddDetected(db, item.id),
        `Added: ${what}, ${formatINR(item.amountPaise)}`,
      );
      return null;
    } catch (error) {
      showError('Something went wrong', error);
      return null;
    }
  }

  function handleIgnore(item) {
    closeSheet();
    runWithUndo(
      () => ignoreDetected(db, item.id),
      () => unignoreDetected(db, item.id),
      `Ignored: ${formatINR(item.amountPaise)}`,
    );
  }

  async function handleAction(key) {
    const message = openMessage;
    try {
      switch (key) {
        case 'edit': {
          const loanType = ACTIVITIES.find((activity) => activity.key === openPick.current?.kind)?.loanType ?? '';
          // The name typed on the card, if any.
          const name = openPick.current?.merchant ?? '';
          go({ pathname: '/transaction/new', params: { detectedId: message.id, loanType, name } });
          break;
        }
        case 'link': {
          const { item } = details;
          let filled = null;
          closeSheet();
          await runWithUndo(
            async () => {
              filled = await linkDetectedToEntry(db, item.id, item.handMatch.id);
            },
            () => undoLinkDetected(db, item.id, filled),
            'Linked to your entry',
          );
          break;
        }
        case 'ignore':
          handleIgnore(message);
          break;
        case 'open':
          go({ pathname: '/transaction/[id]', params: { id: message.transactionId } });
          break;
        case 'addNow':
          // Back to waiting: it shows as a card at the top.
          await unignoreDetected(db, message.id);
          closeSheet();
          showMessage('Moved to Waiting');
          refresh();
          break;
        case 'reviewAgain':
          await unignoreDetected(db, message.id);
          closeSheet();
          showMessage('Moved back to Review');
          refresh();
          break;
        case 'openFirst':
          go(
            details?.firstEntryId != null
              ? { pathname: '/transaction/[id]', params: { id: details.firstEntryId } }
              : '/review-payments',
          );
          break;
        case 'addAnyway':
        case 'addByHand':
          go({ pathname: '/transaction/new', params: { messageId: message.id } });
          break;
        case 'review':
          go('/review-payments');
          break;
        default:
          break;
      }
    } catch (error) {
      showError('Something went wrong', error);
    }
  }

  if (!isAvailable) {
    return (
      <EmptyState
        title="Not available in Expo Go"
        message="Auto-detect needs the Expense Tracker app build. Open this screen there instead of in Expo Go."
      />
    );
  }

  const earlier = messages.filter((message) => message.status !== 'pending');

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={pullToRefresh} colors={[colors.primary]} />}
      >
        <DetectionHealthCard
          lines={detectionSetupLines(settings, supportsReminders)}
          lastMessageAt={messages[0]?.postedAt ?? null}
          alertsOn={settings.remindersEnabled && settings.remindersAllowed}
          onFix={handleFix}
          onAlertsChange={supportsReminders ? handleRemindersChange : null}
          onOpenAppInfo={openAppSettings}
        />

        {waiting.items.length > 0 ? (
          <>
            <Text style={styles.section}>{`Waiting · ${waiting.items.length}`}</Text>
            {waiting.items.map((item) => (
              <WaitingPaymentCard
                key={item.id}
                item={item}
                categories={waiting.categories}
                people={waiting.people}
                shopAccounts={item.direction === 'debit' ? waiting.shopAccounts : []}
                busy={busy}
                onAdd={handleAdd}
                onIgnore={handleIgnore}
                onDetails={openWaitingSheet}
              />
            ))}
          </>
        ) : null}

        {earlier.length > 0 ? (
          <>
            <Text style={styles.section}>Earlier</Text>
            <View style={styles.list}>
              {earlier.map((message, index) => (
                <CapturedMessageRow key={message.id} item={message} first={index === 0} onPress={openSheet} />
              ))}
            </View>
          </>
        ) : null}

        {messages.length === 0 && waiting.items.length === 0 ? (
          <Text style={styles.empty}>
            {settings.accessGranted
              ? 'No bank messages yet. Make a small UPI payment or wait for a bank SMS, then come back here.'
              : 'No bank messages yet. Turn on notification access first.'}
          </Text>
        ) : (
          <Text style={styles.footnote}>Pull down to refresh.</Text>
        )}
      </ScrollView>
      <UndoBar action={undoAction} onUndo={handleUndo} onHide={hideUndo} />
      <MessageSheet message={openMessage} details={details} busy={busy} onAction={handleAction} onClose={closeSheet} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  // Extra space at the bottom so the Undo bar never covers the last row.
  content: { padding: spacing.lg, gap: spacing.md, paddingBottom: 96 },
  section: { fontSize: fontSize.sm, fontWeight: '700', color: colors.textMuted, marginTop: spacing.sm },
  list: { backgroundColor: colors.surface, borderRadius: radius.card, overflow: 'hidden' },
  footnote: { fontSize: fontSize.sm, color: colors.textMuted, textAlign: 'center' },
  empty: { fontSize: fontSize.md, color: colors.textMuted, textAlign: 'center', paddingVertical: spacing.lg },
});
