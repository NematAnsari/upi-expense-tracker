// The sheet a bank message opens on the Payment detection screen: what the app
// read, the message itself, and everything you can do with it. A waiting
// payment is added on its card; its sheet (the ⓘ) has the other options.

import { useState } from 'react';
import { ActivityIndicator, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { colors, fontSize, radius, spacing } from '../../constants/theme';
import { activityTitle } from '../../domain/entryTypes';
import { messageActions } from '../../domain/messageActions';
import { formatDateTime } from '../../utils/dates';
import { maskSensitiveText } from '../../utils/maskText';
import { formatINR } from '../../utils/money';
import { sourceAppName } from '../../utils/sourceApps';
import { Amount } from '../basics/Amount';
import { BottomSheet } from '../basics/BottomSheet';
import { Button } from '../basics/Button';
import { TextLink } from '../basics/TextLink';

const SHEET_TITLES = {
  pending: 'Waiting payment',
  added: 'Added payment',
  ignored: 'Ignored payment',
  duplicate: 'Duplicate',
  unrecognized: 'Not a payment',
};

// Button text. The first action of a message is the main button.
const ACTION_LABELS = {
  edit: 'Edit and add',
  link: 'Already saved',
  ignore: 'Ignore',
  open: 'Open saved entry',
  addNow: 'Add now',
  reviewAgain: 'Review again',
  openFirst: 'Open the first one',
  addAnyway: 'Add anyway',
  addByHand: 'Add from message',
};

/** Every field the app found in the message. */
function ReadFields({ message }) {
  const source = sourceAppName(message.sourcePackage) ?? 'Notification';
  const account = [message.accountName, message.accountBank].filter(Boolean)[0] ?? null;
  const fields = message.amountPaise
    ? [
        ['Amount', null],
        [message.direction === 'credit' ? 'From' : 'To', message.counterparty],
        ['Bank account', account],
        ['UPI reference', message.reference],
        ['Came from', source],
        ['Time', formatDateTime(message.postedAt)],
      ]
    : [
        ['Came from', source],
        ['Time', formatDateTime(message.postedAt)],
        ['Why skipped', 'No amount paid or received in it'],
      ];
  return (
    <View>
      {fields
        .filter(([label, value]) => label === 'Amount' || value)
        .map(([label, value], index) => (
          <View key={label} style={[styles.field, index > 0 && styles.divider]}>
            <Text style={styles.muted}>{label}</Text>
            {label === 'Amount' ? (
              <Amount paise={message.amountPaise} direction={message.direction} />
            ) : (
              <Text style={styles.fieldValue} selectable>
                {value}
              </Text>
            )}
          </View>
        ))}
    </View>
  );
}

/** A note about the message: what it was saved as, or why it was skipped. */
function messageNote(message, details) {
  if (message.status === 'added') {
    const entry = details?.entry;
    if (message.transactionId == null || (details && !entry)) {
      return 'The saved entry was deleted.';
    }
    return entry ? `Saved as: ${activityTitle(entry)}, ${formatINR(entry.amountPaise)}` : null;
  }
  if (message.status === 'duplicate') {
    return details && details.firstEntryId == null
      ? 'The same payment is already waiting; this copy was skipped.'
      : 'The same payment (same UPI reference) is already saved; this copy was skipped.';
  }
  return null;
}

/**
 * message: the row from listRecentDetected, or null when closed.
 * details: loaded for the open message ({ item } for a waiting one, { entry } for an
 * added one, { firstEntryId } for a duplicate), or null while loading.
 * onAction(key): runs an action.
 */
export function MessageSheet({ message, details, busy, onAction, onClose }) {
  return (
    <BottomSheet visible={message != null} title={message ? SHEET_TITLES[message.status] : ''} onClose={onClose}>
      {message ? (
        <SheetBody
          key={`${message.id}-${message.status}`}
          message={message}
          details={details}
          busy={busy}
          onAction={onAction}
        />
      ) : null}
    </BottomSheet>
  );
}

function SheetBody({ message, details, busy, onAction }) {
  const [showText, setShowText] = useState(false);
  const loading = details == null;
  const actions = loading ? [] : messageActions(message, details.item?.handMatch);
  const note = messageNote(message, details);

  async function shareMasked() {
    const text = maskSensitiveText(`${message.title ?? ''}\n${message.rawText}`);
    try {
      await Share.share({ message: `${text}\n(app: ${message.sourcePackage})` });
    } catch (shareError) {
      console.error(shareError);
    }
  }

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.gap}>
      <ReadFields message={message} />
      {showText ? (
        <View style={styles.messageBox}>
          {message.title ? <Text style={styles.messageTitle}>{message.title}</Text> : null}
          <Text style={styles.messageText} selectable>
            {message.rawText}
          </Text>
        </View>
      ) : null}
      <View style={styles.links}>
        <TextLink label={showText ? 'Hide message' : 'Show message'} onPress={() => setShowText(!showText)} />
        <TextLink label="Share masked" onPress={shareMasked} muted />
      </View>
      {note ? <Text style={styles.note}>{note}</Text> : null}
      {loading ? <ActivityIndicator color={colors.primary} style={styles.loading} /> : null}

      {actions.map((key, index) => (
        <Button
          key={key}
          label={ACTION_LABELS[key]}
          variant={index === 0 ? 'primary' : 'secondary'}
          onPress={() => onAction(key)}
          disabled={busy}
          style={styles.action}
        />
      ))}
      {message.status === 'pending' ? (
        <TextLink label="Open Review payments" onPress={() => onAction('review')} />
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { maxHeight: 560 },
  gap: { gap: spacing.sm },
  muted: { fontSize: fontSize.sm, color: colors.textMuted },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  field: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  fieldValue: { flexShrink: 1, textAlign: 'right', fontSize: fontSize.md, fontWeight: '600', color: colors.text },
  messageBox: { gap: spacing.xs, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.background },
  messageTitle: { fontSize: fontSize.sm, fontWeight: '600', color: colors.text },
  messageText: { fontSize: fontSize.sm, color: colors.text },
  links: { flexDirection: 'row', gap: spacing.lg },
  note: { fontSize: fontSize.sm, fontWeight: '600', color: colors.people },
  loading: { marginVertical: spacing.md },
  action: { marginTop: spacing.xs },
});
