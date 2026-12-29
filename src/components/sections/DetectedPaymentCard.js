// The ⓘ full card of a waiting payment, in the Review payment sheet:
//   the payment as a torn mint receipt (the "Delete this entry?" ticket)
//   Found in Notification
//   What was it?  (Spent)(Gave)(Paid back)(Shop)     equal pills
//   Category      (🛒) Shopping ▾                     dropdown
//   [ Add expense ]
//   [ Ignore ] [ Edit details ]
//   Bank message
// Nothing is assumed: the choice is always visible before adding. Possible
// duplicates hide the choices and make Ignore the main action; money given and
// taken has no category; a shop payment has nothing more to fill in.
// handNote: "You may have added this already: ..." with Same (onSame: link it,
// no new entry) and Not the same (onNotSame: never ask again).
// onCreateCategory(name) saves a new category and returns it (or throws).
// loanType: a loan type, 'shop' (a payment to a shop account) or null.

import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, fontSize, radius, size, spacing, type } from '../../constants/theme';
import { LOAN_TYPES } from '../../domain/entryTypes';
import { SHOP_CHOICE, TYPE_CHOICES, detectedPaymentMethod, ownTransferNote } from '../../domain/reviewChoices';
import { pickableCategories } from '../../domain/transactionForm';
import { formatTime } from '../../utils/dates';
import { formatINR } from '../../utils/money';
import { sourceAppName } from '../../utils/sourceApps';
import { Button } from '../basics/Button';
import { Chip } from '../basics/Chip';
import { EntryTicket } from '../basics/EntryTicket';
import { TextLink } from '../basics/TextLink';
import { ICONS, OutlineIcon } from '../icons/icons';
import { EqualPills } from '../basics/EqualPills';
import { CategoryDropdown } from './CategoryDropdown';

/** "Same as ₹1.00 paid at 4:37 PM. Safe to ignore." */
function describeOriginal(original) {
  const what = `${formatINR(original.amountPaise)} ${original.direction === 'credit' ? 'received' : 'paid'}`;
  return `Same as ${what} at ${formatTime(original.at)}. Safe to ignore.`;
}

export function DetectedPaymentCard({
  item,
  categories,
  categoryId,
  onChangeCategory,
  onCreateCategory,
  loanType,
  onChangeLoanType,
  suggestionNote,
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
  const transferNote = ownTransferNote(item);
  const shop = loanType === 'shop' ? shopAccount : null;
  const loan = loanType && !shop ? LOAN_TYPES[loanType] : null;
  const choices = [
    ...(TYPE_CHOICES[item.direction] ?? TYPE_CHOICES.debit),
    ...(item.direction === 'debit' && shopAccounts.length > 0 ? [SHOP_CHOICE] : []),
  ];
  // A loan is tracked per person, so it cannot be saved without a name.
  const needsName = Boolean(loan) && !item.counterparty;
  const category = categories.find((one) => one.id === categoryId) ?? null;

  function mainButtonLabel() {
    if (shop) {
      return 'Add as shop payment';
    }
    if (loan) {
      return needsName ? 'Add name and save' : loan.addLabel;
    }
    return received ? 'Add income' : 'Add expense';
  }

  // The name was filled from what you saved last time for the bank's spelling.
  const renamed =
    item.bankName && item.counterparty && item.bankName.trim().toLowerCase() !== item.counterparty.trim().toLowerCase();
  const source = sourceAppName(item.sourcePackage) ?? 'Notification';
  // The payment as an entry, so the ticket follows the picks ("Paid to Amazon", the category icon).
  const merchant = shop?.name ?? item.counterparty;
  const categoryName = loan || shop ? null : category?.name;
  const entry = {
    amountPaise: item.amountPaise,
    direction: item.direction,
    merchant,
    // The title when there is no name, type or category to show.
    purpose: merchant || loan || categoryName ? null : received ? 'Money received' : 'Payment made',
    loanType: loan ? loanType : null,
    categoryName,
    occurredAt: item.postedAt,
    paymentMethod: detectedPaymentMethod(item),
    accountName: item.accountName,
  };

  return (
    <View style={styles.card}>
      <View style={styles.ticketBlock}>
        <EntryTicket entry={entry} />
        <Text style={styles.hint}>{`Found in ${source}${item.reference ? ` · Ref ${item.reference}` : ''}`}</Text>
        {renamed ? <Text style={styles.hint}>{`Bank shows "${item.bankName}" · filled from last time`}</Text> : null}
      </View>

      {duplicate && item.original ? (
        <View style={styles.warnBox}>
          <OutlineIcon draw={ICONS.warning} color={colors.warning} size={size.icon} strokeWidth={2} />
          <Text style={styles.warnText}>{describeOriginal(item.original)}</Text>
        </View>
      ) : null}

      {transferNote ? (
        <View style={styles.warnBox}>
          <OutlineIcon draw={ICONS.warning} color={colors.warning} size={size.icon} strokeWidth={2} />
          <Text style={styles.warnText}>{transferNote}</Text>
        </View>
      ) : null}

      {handNote ? (
        <View style={[styles.warnBox, styles.warnColumn]}>
          <View style={styles.warnHead}>
            <OutlineIcon draw={ICONS.warning} color={colors.warning} size={size.icon} strokeWidth={2} />
            <Text style={styles.warnText}>{handNote}</Text>
          </View>
          <View style={styles.buttonRow}>
            <Button
              label="Not the same"
              variant="secondary"
              onPress={onNotSame}
              disabled={busy}
              style={styles.flexButton}
            />
            <Button label="Same" onPress={onSame} disabled={busy} style={styles.flexButton} />
          </View>
        </View>
      ) : null}

      {duplicate ? null : (
        <View style={styles.block}>
          <Text style={styles.label}>What was it?</Text>
          <EqualPills
            options={choices}
            value={loanType ?? 'none'}
            onChange={(value) => onChangeLoanType(value === 'none' ? null : value)}
          />
          {suggestionNote ? <Text style={styles.suggestion}>{suggestionNote}</Text> : null}
          {loan ? <Text style={styles.muted}>{loan.note}</Text> : null}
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
              <Text style={styles.muted}>{`Lowers what is due at ${shop.name} (${formatINR(shop.duePaise)}).`}</Text>
            </>
          ) : null}
        </View>
      )}

      {/* Money given and taken is saved under "Loans", so there is no category to choose. */}
      {duplicate || loan || shop ? null : (
        <View style={styles.block}>
          <Text style={styles.label}>Category</Text>
          <CategoryDropdown
            // A hidden category that was suggested still shows, so it stays picked.
            categories={pickableCategories(categories, [categoryId])}
            selectedId={categoryId}
            onSelect={onChangeCategory}
            onCreate={onCreateCategory}
            direction={item.direction}
          />
        </View>
      )}

      <View style={styles.actions}>
        {duplicate ? (
          <>
            <Button label="Ignore duplicate" onPress={onIgnore} disabled={busy} />
            <Button label="Add anyway" variant="secondary" onPress={onAdd} disabled={busy} />
          </>
        ) : (
          <>
            <Button
              label={mainButtonLabel()}
              onPress={needsName ? onEdit : onAdd}
              disabled={busy || (!loan && !shop && categoryId == null)}
            />
            <View style={styles.buttonRow}>
              <Button label="Ignore" variant="secondary" onPress={onIgnore} disabled={busy} style={styles.flexButton} />
              {/* A shop payment has nothing more to fill in. */}
              {shop ? null : (
                <Button
                  label="Edit details"
                  variant="secondary"
                  onPress={onEdit}
                  disabled={busy}
                  style={styles.flexButton}
                />
              )}
            </View>
          </>
        )}
      </View>

      <View style={styles.center}>
        <TextLink
          label={messageOpen ? 'Hide bank message' : 'Bank message'}
          onPress={() => setMessageOpen(!messageOpen)}
          muted
        />
      </View>

      {messageOpen ? (
        <View style={styles.message}>
          {item.title ? <Text style={styles.label}>{item.title}</Text> : null}
          <Text style={styles.muted} selectable>
            {item.rawText}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.lg },
  center: { alignItems: 'center' },
  muted: type.muted,
  hint: type.hint,
  label: type.sectionLabel,
  block: { gap: spacing.sm },
  ticketBlock: { gap: spacing.xs },
  // Notes that need a look: amber on its soft fill (4.6 : 1).
  warnBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.warningSoft,
  },
  warnColumn: { flexDirection: 'column', alignItems: 'stretch' },
  warnHead: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  warnText: { flex: 1, fontSize: fontSize.sm, fontWeight: '600', color: colors.warning },
  suggestion: { fontSize: fontSize.sm, fontWeight: '600', color: colors.people },
  shops: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  actions: { gap: spacing.sm },
  buttonRow: { flexDirection: 'row', gap: spacing.sm },
  flexButton: { flex: 1 },
  message: {
    gap: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
});
