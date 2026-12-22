import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { cardEnter } from '../../constants/motion';
import { colors, fontSize, radius, shadow, spacing, type } from '../../constants/theme';
import { addShopPayment, addShopPurchase, checkShopPayment } from '../../db/shopAccounts';
import { showMessage } from '../../utils/notify';
import { formatShortMonth, shiftMonth } from '../../utils/dates';
import { formatINR, formatINRShort, paiseToInputString } from '../../utils/money';
import { Amount } from '../basics/Amount';
import { AmountSheet } from '../form/AmountSheet';
import { Button } from '../basics/Button';
import { CategoryIcon } from '../icons/CategoryIcon';

/**
 * Add (one more tea) and Pay for a shop account: returns openSheet('add' | 'pay'),
 * the two sheets to render, and the add button's label ("+ ₹40").
 * account: from listShopAccounts. onChanged(): reload.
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

  async function pay(amountPaise, method, occurredAt, purpose) {
    const tooMuch = await checkShopPayment(db, account.id, amountPaise);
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
        note="Counted as spending today. Paid later from this account."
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

/**
 * The top of the Statement page:
 *   (cup) XYZ Tea
 *            ₹2,500.00
 *               due
 *     ₹1,000 from Oct + ₹1,500 in Nov
 *   [ + ₹40 ]            [ Pay ]
 */
export function ShopAccountHeader({ account, onChanged }) {
  const { openSheet, sheets, addLabel } = useAddAndPaySheets(account, onChanged);
  const { month } = account;
  const carried =
    month.carriedInPaise > 0
      ? `${formatINRShort(month.carriedInPaise)} from ${formatShortMonth(shiftMonth(month.monthKey, -1))} + `
      : '';
  const paid = month.paidPaise > 0 ? ` − ${formatINRShort(month.paidPaise)} paid` : '';
  const breakdown = `${carried}${formatINRShort(month.purchasesPaise)} in ${formatShortMonth(month.monthKey)}${paid}`;
  return (
    <Animated.View entering={cardEnter} style={styles.hero}>
      <View style={styles.heroTop}>
        <CategoryIcon categoryName={account.categoryName} direction="debit" />
        <Text style={styles.name} numberOfLines={1}>
          {account.name}
        </Text>
      </View>
      <View
        style={styles.heroAmount}
        accessible
        accessibilityLabel={`${formatINR(account.duePaise)} due. ${breakdown}`}
      >
        {account.duePaise > 0 ? (
          <Amount paise={account.duePaise} direction="debit" size="xxl" />
        ) : (
          <Text style={styles.nothing}>Nothing due</Text>
        )}
        {account.duePaise > 0 ? <Text style={styles.muted}>due</Text> : null}
        <Text style={[styles.muted, styles.centered]}>{breakdown}</Text>
      </View>
      <View style={styles.heroButtons}>
        <Button label={addLabel} onPress={() => openSheet('add')} style={styles.flex} />
        <Button
          label="Pay"
          variant="secondary"
          onPress={() => openSheet('pay')}
          disabled={account.duePaise <= 0}
          style={styles.flex}
        />
      </View>
      {sheets}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  muted: type.muted,
  centered: { textAlign: 'center', marginTop: spacing.xs },
  name: { flexShrink: 1, fontSize: fontSize.md, fontWeight: '700', color: colors.text },
  hero: {
    gap: spacing.lg,
    padding: spacing.lg,
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    ...shadow.card,
  },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  heroAmount: { alignItems: 'center', gap: 2 },
  nothing: { fontSize: fontSize.xl, fontWeight: '700', color: colors.textMuted },
  heroButtons: { flexDirection: 'row', gap: spacing.md },
});
