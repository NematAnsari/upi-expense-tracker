// The cards of the Shop accounts screens (the "Quick add" design).
//   ShopTotalCard:     the mint card on the list: how many shops, the total due,
//                      and + New shop account.
//   ShopQuickCard:     one shop on the list, with + ₹40 and Pay right there.
//   ShopAccountHeader: the mint card on a shop's page: name and ✎, what is due,
//                      how it adds up, + ₹40 and Pay.

import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { cardEnter } from '../../constants/motion';
import { colors, fontSize, opacity, radius, shadow, spacing, type } from '../../constants/theme';
import { addShopPayment, addShopPurchase, checkShopPayment } from '../../db/shopAccounts';
import { dueText, shopPaymentTime } from '../../domain/shopAccounts';
import { showMessage } from '../../utils/notify';
import { formatShortMonth, shiftMonth } from '../../utils/dates';
import { formatINR, formatINRShort, paiseToInputString } from '../../utils/money';
import { plural } from '../../utils/text';
import { Amount } from '../basics/Amount';
import { AmountSheet } from '../form/AmountSheet';
import { Button } from '../basics/Button';
import { RoundIconButton } from '../basics/RoundIconButton';
import { CategoryIcon } from '../icons/CategoryIcon';
import { Chevron, ICONS } from '../icons/icons';
import { MINT_CARD } from './HeroCard';

/**
 * Add (one more tea) and Pay for a shop account: returns openSheet('add' | 'pay'),
 * the two sheets to render, and the add button's label ("+ ₹40").
 * account: from listShopAccounts or getShopAccount. onChanged(): reload.
 */
function useAddAndPaySheets(account, onChanged) {
  const db = useSQLiteContext();
  // Which sheet is open, and a fresh key each time so it starts clean.
  const [sheet, setSheet] = useState(null);
  const [sheetKey, setSheetKey] = useState(0);
  const usualPaise = account.usualAmountPaise;

  function openSheet(kind) {
    setSheetKey((key) => key + 1);
    setSheet(kind);
  }

  async function addPurchase(amountPaise, method, occurredAt, purpose) {
    await addShopPurchase(db, account.id, amountPaise, occurredAt, purpose);
    setSheet(null);
    showMessage(`Added ${formatINR(amountPaise)} at ${account.name}`);
    onChanged();
    return null;
  }

  async function pay(amountPaise, method, pickedAt, purpose) {
    // A payment for an earlier day goes after everything taken that day.
    const occurredAt = shopPaymentTime(pickedAt);
    const tooMuch = await checkShopPayment(db, account.id, amountPaise, { at: occurredAt });
    if (tooMuch) {
      return tooMuch;
    }
    await addShopPayment(db, account, {
      amountPaise,
      accountId: null,
      purpose,
      occurredAt,
      paymentMethod: method,
      reference: null,
      notes: null,
    });
    setSheet(null);
    showMessage(`Paid ${formatINR(amountPaise)} to ${account.name}`);
    onChanged();
    return null;
  }

  const sheets = (
    <>
      <AmountSheet
        key={`add-${sheetKey}`}
        visible={sheet === 'add'}
        title={`Add at ${account.name}`}
        note="Counted as spending on the day picked. Paid later from this account."
        initialAmountText={usualPaise ? paiseToInputString(usualPaise) : ''}
        withDate
        withPurpose
        purposeHint="For example: tea, biscuits"
        submitLabel="Add"
        onSubmit={addPurchase}
        onClose={() => setSheet(null)}
      />
      <AmountSheet
        key={`pay-${sheetKey}`}
        visible={sheet === 'pay'}
        title={`Pay ${account.name}`}
        note={`${formatINR(account.duePaise)} due. Paying lowers what is due; it is not counted as spending again.`}
        initialAmountText={paiseToInputString(account.duePaise)}
        withMethod
        withDate
        withPurpose
        purposeHint="For example: October bill"
        submitLabel="Pay"
        onSubmit={pay}
        onClose={() => setSheet(null)}
      />
    </>
  );

  return { openSheet, sheets, addLabel: usualPaise ? `+ ${formatINRShort(usualPaise)}` : '+ Add' };
}

/** [ + ₹40 ]  [ Pay ] (Pay is off while nothing is due), with their sheets. */
function AddAndPayButtons({ account, onChanged }) {
  const { openSheet, sheets, addLabel } = useAddAndPaySheets(account, onChanged);
  return (
    <View style={styles.buttons}>
      <Button label={addLabel} onPress={() => openSheet('add')} style={styles.flex} />
      <Button
        label="Pay"
        variant="secondary"
        onPress={() => openSheet('pay')}
        disabled={account.duePaise <= 0}
        style={styles.flex}
      />
      {sheets}
    </View>
  );
}

/** "₹2,500.00 due" in red, "₹200.00 paid ahead" in green (old data only), or "Nothing due" in grey. */
function DueText({ paise }) {
  if (paise === 0) {
    return <Text style={styles.muted}>Nothing due</Text>;
  }
  return (
    <Text>
      <Amount paise={Math.abs(paise)} direction={paise > 0 ? 'debit' : 'credit'} size="sm" />
      <Text style={styles.muted}>{paise > 0 ? ' due' : ' paid ahead'}</Text>
    </Text>
  );
}

/**
 *   3 shop accounts
 *   ₹3,700.00
 *   due in total. Take now, pay later.
 *   [ + New shop account ]          (left out while the form is open)
 * accounts: from listShopAccounts. onNew: null hides the button.
 */
export function ShopTotalCard({ accounts, onNew }) {
  // A shop paid ahead (below zero) does not lower what the others still need.
  const totalPaise = accounts.reduce((sum, account) => sum + Math.max(account.duePaise, 0), 0);
  let note = 'Take now, pay later.';
  if (accounts.length === 0) {
    note = 'Take now, pay later. Paying only lowers what is due.';
  } else if (totalPaise > 0) {
    note = 'due in total. Take now, pay later.';
  }
  return (
    <Animated.View entering={cardEnter} style={[MINT_CARD, styles.mintCard]}>
      <Text style={styles.mintTitle}>
        {accounts.length > 0 ? plural(accounts.length, 'shop account', 'shop accounts') : 'No shop accounts yet'}
      </Text>
      <View style={styles.amountBlock} accessible>
        {totalPaise > 0 ? <Amount paise={totalPaise} direction="debit" size="xxl" /> : null}
        {accounts.length > 0 && totalPaise <= 0 ? <Text style={styles.nothing}>Nothing due</Text> : null}
        <Text style={styles.mintNote}>{note}</Text>
      </View>
      {onNew ? <Button label="+ New shop account" onPress={onNew} /> : null}
    </Animated.View>
  );
}

/**
 *   (icon) XYZ Tea              ₹2,500.00 due  ›   ← tap: the shop's page
 *   [ + ₹40 ]            [ Pay ]
 * account: from listShopAccounts. onChanged(): reload.
 */
export function ShopQuickCard({ account, onOpen, onChanged }) {
  return (
    <Animated.View entering={cardEnter} style={styles.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${account.name}, ${dueText(account.duePaise)}`}
        accessibilityHint="Opens its statement"
        onPress={onOpen}
        style={({ pressed }) => [styles.quickTop, pressed && styles.pressed]}
      >
        <CategoryIcon categoryName={account.categoryName} direction="debit" />
        <Text style={[styles.shopName, styles.flex]} numberOfLines={1}>
          {account.name}
        </Text>
        <DueText paise={account.duePaise} />
        <Chevron />
      </Pressable>
      <AddAndPayButtons account={account} onChanged={onChanged} />
    </Animated.View>
  );
}

/**
 * The top of the Statement page:
 *   (cup) XYZ Tea                       (✎)
 *   ₹2,500.00
 *   ₹1,000 from Oct + ₹1,500 in Nov   (the first month: "₹1,000 already due + ...")
 *   [ + ₹40 ]            [ Pay ]
 * account: from getShopAccount (months oldest first). onEdit: null hides ✎
 * (while the edit card is open).
 */
export function ShopAccountHeader({ account, onChanged, onEdit }) {
  const month = account.months.at(-1);
  const carriedFrom = month.fromOpening ? 'already due' : `from ${formatShortMonth(shiftMonth(month.monthKey, -1))}`;
  const carried = month.carriedInPaise > 0 ? `${formatINRShort(month.carriedInPaise)} ${carriedFrom} + ` : '';
  const paid = month.paidPaise > 0 ? ` − ${formatINRShort(month.paidPaise)} paid` : '';
  const breakdown = `${carried}${formatINRShort(month.purchasesPaise)} in ${formatShortMonth(month.monthKey)}${paid}`;
  return (
    <Animated.View entering={cardEnter} style={[MINT_CARD, styles.mintCard]}>
      <View style={styles.headerTop}>
        <CategoryIcon categoryName={account.categoryName} direction="debit" />
        <Text style={[styles.headerName, styles.flex]} numberOfLines={1} accessibilityRole="header">
          {account.name}
        </Text>
        {onEdit ? <RoundIconButton draw={ICONS.pencil} spokenLabel="Edit account" onPress={onEdit} /> : null}
      </View>
      <View style={styles.amountBlock} accessible accessibilityLabel={`${dueText(account.duePaise)}. ${breakdown}`}>
        {account.duePaise > 0 ? <Amount paise={account.duePaise} direction="debit" size="xxl" /> : null}
        {account.duePaise < 0 ? (
          <Text>
            <Amount paise={-account.duePaise} direction="credit" size="xxl" />
            <Text style={styles.nothing}> paid ahead</Text>
          </Text>
        ) : null}
        {account.duePaise === 0 ? <Text style={styles.nothing}>Nothing due</Text> : null}
        <Text style={styles.mintNote}>{breakdown}</Text>
      </View>
      <AddAndPayButtons account={account} onChanged={onChanged} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: opacity.pressed },
  flex: { flex: 1 },
  muted: type.muted,
  card: {
    gap: spacing.md,
    padding: spacing.lg,
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    ...shadow.card,
  },
  mintCard: { gap: spacing.md },
  mintTitle: { ...type.muted, fontWeight: '600', color: colors.primary },
  // Forest green, not grey: grey is too faint on mint.
  mintNote: { fontSize: fontSize.sm, color: colors.primary },
  amountBlock: { gap: spacing.xs },
  nothing: { fontSize: fontSize.xl, fontWeight: '700', color: colors.textMuted },
  quickTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  shopName: type.rowTitle,
  headerTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  headerName: { fontSize: fontSize.lg, fontWeight: '700', color: colors.text },
  buttons: { flexDirection: 'row', gap: spacing.md },
});
