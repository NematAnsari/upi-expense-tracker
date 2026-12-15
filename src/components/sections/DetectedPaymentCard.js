import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, fontSize, radius, spacing } from '../../constants/theme';
import { LOAN_TYPES } from '../../domain/entryTypes';
import { SHOP_CHOICE, TYPE_CHOICES } from '../../domain/reviewChoices';
import { pickableCategories } from '../../domain/transactionForm';
import { formatShortDate, formatTime } from '../../utils/dates';
import { formatINR } from '../../utils/money';
import { sourceAppName } from '../../utils/sourceApps';
import { Amount } from '../basics/Amount';
import { Button } from '../basics/Button';
import { CategoryIconRow } from '../form/CategoryIconRow';
import { Chip } from '../basics/Chip';
import { LineIcon } from '../basics/LineIcon';
import { SegmentedControl } from '../basics/SegmentedControl';
import { TextLink } from '../basics/TextLink';
import { ICONS, METHOD_ICONS, OutlineIcon } from '../icons/icons';

/** "Same as ₹1.00 paid at 4:37 PM. Safe to ignore." */
function describeOriginal(original) {
  const what = `${formatINR(original.amountPaise)} ${original.direction === 'credit' ? 'received' : 'paid'}`;
  return `Same as ${what} at ${formatTime(original.at)}. Safe to ignore.`;
}

/** A read-only line like the form's More details: icon, label, value on the right. */
function InfoLine({ draw, label, value, last }) {
  return (
    <View style={[styles.line, !last && styles.lineBorder]}>
      <LineIcon draw={draw} />
      <Text style={styles.lineLabel}>{label}</Text>
      <Text style={styles.lineValue} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

/**
 * One payment found in a bank SMS or UPI app notification, waiting for review.
 * Laid out like the Add/Edit form:
 *   Rahul Kumar                     −₹500.00
 *   [ Spent | Gave | Paid back ]               what is this?
 *   Category *  (icons, scroll sideways, + New)   expenses and income only
 *   (card) Payment method · (bank) Bank account · (cal) Date & time · (#) UPI reference · Found in
 *   [ Add expense ]
 *   Review details · Ignore · Bank message
 * Nothing is assumed: the choice is always visible before adding.
 * Possible duplicates hide the choices and make Ignore the main action.
 * A plain block (no card frame): it sits inside the white Review payment sheet.
 * onCreateCategory(name) saves a new category and returns it (or throws).
 * loanType: a loan type, 'shop' (a payment to a shop account) or null.
 * shopAccounts / shopAccount / onChangeShopAccount(id): for the Shop choice.
 * repeatingNote: "Looks like your Rent..." when it matches a repeating entry, under the name.
 * handNote: "You may have added this already: ..." when it matches an entry typed by hand,
 * with Same (onSame: link it, no new entry) and Not the same (onNotSame: never ask again).
 */
export function DetectedPaymentCard({
  item,
  categories,
  categoryId,
  onChangeCategory,
  onCreateCategory,
  loanType,
  onChangeLoanType,
  suggestionNote,
  repeatingNote = null,
  handNote = null,
  onSame,
  onNotSame,
  busy,
  onAdd,
  onEdit,
  onIgnore,
  shopAccounts = [],
  shopAccount = null,
  onChangeShopAccount,
}) {
  // The full bank message stays folded away until asked for.
  const [messageOpen, setMessageOpen] = useState(false);

  const received = item.direction === 'credit';
  const duplicate = Boolean(item.possibleDuplicate);
  const shop = loanType === 'shop' ? shopAccount : null;
  const loan = loanType && !shop ? LOAN_TYPES[loanType] : null;
  const choices = [
    ...(TYPE_CHOICES[item.direction] ?? TYPE_CHOICES.debit),
    ...(item.direction === 'debit' && shopAccounts.length > 0 ? [SHOP_CHOICE] : []),
  ];
  // A loan is tracked per person, so it cannot be saved without a name.
  const needsName = Boolean(loan) && !item.counterparty;

  function mainButtonLabel() {
    if (shop) {
      return 'Add as shop payment';
    }
    if (loan) {
      return needsName ? 'Add name and save' : loan.addLabel;
    }
    return received ? 'Add income' : 'Add expense';
  }

  const title = item.counterparty ?? (received ? 'Money received' : 'Payment made');
  // The name was filled from what you saved last time for the bank's spelling.
  const renamed =
    item.bankName && item.counterparty && item.bankName.trim().toLowerCase() !== item.counterparty.trim().toLowerCase();

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.titleBlock}>
          <Text style={styles.title} numberOfLines={2}>
            {title}
          </Text>
          {renamed ? (
            <Text style={styles.bankName} numberOfLines={1}>
              {`Bank shows "${item.bankName}" · filled from last time`}
            </Text>
          ) : null}
        </View>
        <Amount paise={item.amountPaise} direction={item.direction} size="xl" showSign />
      </View>

      {repeatingNote ? (
        <View style={styles.matchNote}>
          <OutlineIcon draw={ICONS.back} color={colors.primary} size={14} />
          <Text style={styles.matchText}>{repeatingNote}</Text>
        </View>
      ) : null}

      {duplicate && item.original ? <Text style={styles.duplicateText}>{describeOriginal(item.original)}</Text> : null}

      {handNote ? (
        <View style={styles.handNote}>
          <Text style={styles.handNoteText}>{handNote}</Text>
          <View style={styles.handButtons}>
            <Button
              label="Not the same"
              variant="secondary"
              onPress={onNotSame}
              disabled={busy}
              style={styles.handButton}
            />
            <Button label="Same" onPress={onSame} disabled={busy} style={styles.handButton} />
          </View>
        </View>
      ) : null}

      {duplicate ? null : (
        <View style={styles.block}>
          <SegmentedControl
            options={choices}
            value={loanType ?? 'none'}
            onChange={(value) => onChangeLoanType(value === 'none' ? null : value)}
            small
          />
          {suggestionNote ? <Text style={styles.suggestion}>{suggestionNote}</Text> : null}
          {loan ? <Text style={styles.note}>{loan.note}</Text> : null}
          {shop ? (
            <>
              {shopAccounts.length > 1 ? (
                <View style={styles.shops}>
                  {shopAccounts.map((account) => (
                    <Chip
                      key={account.id}
                      label={account.name}
                      selected={account.id === shop.id}
                      onPress={() => onChangeShopAccount(account.id)}
                    />
                  ))}
                </View>
              ) : null}
              <Text style={styles.note}>{`Lowers what is due at ${shop.name} (${formatINR(shop.duePaise)}).`}</Text>
            </>
          ) : null}
        </View>
      )}

      {/* Money given and taken is saved under "Loans", so there is no category to choose. */}
      {duplicate || loan || shop ? null : (
        <View style={styles.block}>
          <Text style={styles.sectionLabel}>
            Category<Text style={styles.required}> *</Text>
          </Text>
          <CategoryIconRow
            // A hidden category that was suggested still shows, so it stays selected.
            categories={pickableCategories(categories, [categoryId])}
            selectedId={categoryId}
            onSelect={onChangeCategory}
            onCreate={onCreateCategory}
          />
        </View>
      )}

      <View style={styles.lines}>
        <InfoLine draw={METHOD_ICONS.UPI} label="Payment method" value="UPI" />
        <InfoLine draw={ICONS.bank} label="Bank account" value={item.accountName ?? 'Not known'} />
        <InfoLine
          draw={ICONS.date}
          label="Date & time"
          value={`${formatShortDate(item.postedAt)}, ${formatTime(item.postedAt)}`}
        />
        {item.reference ? <InfoLine draw={ICONS.reference} label="UPI reference" value={item.reference} /> : null}
        <InfoLine
          draw={ICONS.notes}
          label="Found in"
          value={sourceAppName(item.sourcePackage) ?? 'Notification'}
          last
        />
      </View>

      {duplicate ? (
        <Button label="Ignore duplicate" onPress={onIgnore} disabled={busy} />
      ) : (
        <Button
          label={mainButtonLabel()}
          onPress={needsName ? onEdit : onAdd}
          disabled={busy || (!loan && !shop && categoryId == null)}
        />
      )}

      <View style={styles.links}>
        {duplicate ? (
          <TextLink label="Add anyway" onPress={onAdd} disabled={busy} />
        ) : (
          <>
            {/* A shop payment has nothing more to fill in. */}
            {shop ? null : <TextLink label="Review details" onPress={onEdit} disabled={busy} />}
            <TextLink label="Ignore" onPress={onIgnore} disabled={busy} muted />
          </>
        )}
        <TextLink
          label={messageOpen ? 'Hide message' : 'Bank message'}
          onPress={() => setMessageOpen(!messageOpen)}
          muted
        />
      </View>

      {messageOpen ? (
        <View style={styles.message}>
          {item.title ? <Text style={styles.messageTitle}>{item.title}</Text> : null}
          <Text style={styles.messageText} selectable>
            {item.rawText}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  header: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: spacing.md },
  titleBlock: { flex: 1, gap: 2 },
  title: { fontSize: fontSize.lg, fontWeight: '700', color: colors.text },
  bankName: { fontSize: fontSize.xs, color: colors.textMuted },
  duplicateText: { fontSize: fontSize.sm, color: colors.warning },
  // A payment that may be an entry you already typed by hand.
  handNote: { gap: spacing.sm, padding: spacing.sm, borderRadius: radius.sm, backgroundColor: colors.warningSoft },
  handNoteText: { fontSize: fontSize.sm, fontWeight: '600', color: colors.warning },
  handButtons: { flexDirection: 'row', gap: spacing.sm },
  handButton: { flex: 1 },
  // A payment that looks like a repeating entry (Rent...).
  matchNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.sm,
    borderRadius: radius.sm,
    backgroundColor: colors.primarySoft,
  },
  matchText: { flex: 1, fontSize: fontSize.sm, color: colors.primary },
  block: { gap: spacing.sm },
  sectionLabel: { fontSize: fontSize.sm, fontWeight: '700', color: colors.textMuted },
  required: { color: colors.danger },
  suggestion: { fontSize: fontSize.sm, fontWeight: '600', color: colors.people },
  note: { fontSize: fontSize.sm, color: colors.textMuted },
  shops: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  // Same look as the form's More details lines, a little shorter.
  lines: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  line: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 44 },
  lineBorder: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  lineLabel: { width: 110, fontSize: fontSize.sm, color: colors.textMuted },
  lineValue: { flex: 1, textAlign: 'right', fontSize: fontSize.sm, fontWeight: '600', color: colors.text },
  links: { flexDirection: 'row', justifyContent: 'space-around' },
  message: {
    gap: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  messageTitle: { fontSize: fontSize.sm, fontWeight: '700', color: colors.textMuted },
  messageText: { fontSize: fontSize.sm, color: colors.textMuted },
});
