// A waiting bank payment on Review payments, added right on the card: the icon
// on the left is the category (tap to change), a row of small equal pills says
// what it was (Spent, Gave, Paid back, Shop...), a note in an amber box when
// something needs a look, then Ignore and Add on one row.

import { memo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { cardEnter } from '../../constants/motion';
import { colors, fontSize, opacity, radius, shadow, size, spacing, type } from '../../constants/theme';
import { handSavedNote } from '../../domain/doubleEntry';
import { isReturnType } from '../../domain/entryTypes';
import { ownTransferNote, spokenPayment } from '../../domain/reviewChoices';
import { openPeopleFor } from '../../domain/people';
import { ACTIVITIES, SHOP_LABEL, activitiesFor, pickableCategories } from '../../domain/transactionForm';
import { AnimatedPressable, usePressAnimation } from '../../hooks/usePressAnimation';
import { formatShortDate, formatTime, getDayKey } from '../../utils/dates';
import { formatINR } from '../../utils/money';
import { sourceAppName } from '../../utils/sourceApps';
import { Chip } from '../basics/Chip';
import { TextField } from '../basics/TextField';
import { PersonLeftLine, PersonPicker } from '../form/PersonPicker';
import { CategoryIcon } from '../icons/CategoryIcon';
import { EqualPills } from '../basics/EqualPills';
import { ICONS, OutlineIcon } from '../icons/icons';

// Short words, shared with the add form. Values are ACTIVITIES keys.
const SHOP_KIND = { value: 'shop', label: SHOP_LABEL };
const kindsFor = (direction) => activitiesFor(direction).map(({ key, label }) => ({ value: key, label }));
const KINDS = { debit: kindsFor('debit'), credit: kindsFor('credit') };

/** "3:05 PM" today, "30 Nov, 3:05 PM" on another day. */
function whenText(ms) {
  return getDayKey(ms) === getDayKey(Date.now()) ? formatTime(ms) : `${formatShortDate(ms)}, ${formatTime(ms)}`;
}

/** A short note when something needs a look: a possible repeat, an entry you typed, or a move between your accounts. */
function cardNote(item) {
  if (item.handMatch) {
    return `${handSavedNote(item.handMatch, item.postedAt)}. Tap ⓘ to link it.`;
  }
  if (item.possibleDuplicate) {
    return 'May be a repeat of a payment already in your list.';
  }
  return ownTransferNote(item);
}

/**
 * item: a waiting payment with its suggestions (see the screen's loader).
 * categories, people: for the category grid and the people with money open.
 * onAdd(item, pick): saves; returns an error to show, or null.
 * pick: { kind (an ACTIVITIES key or 'shop'), categoryId, merchant, shopAccountId }.
 * onIgnore(item), onDetails(item, pick): the ⓘ sheet. busy: an action is running.
 * startPick: what the card starts with (else Spent or Income). shopAccounts: offers
 * Shop for money paid when there are any. onPickChange(item, change): each change
 * you make, as { kind }, { categoryId }, { merchant } or { shopAccountId }.
 * Redraws only when its own props change (see sameCard).
 */
export const WaitingPaymentCard = memo(function WaitingPaymentCard({
  item,
  categories,
  people,
  busy,
  onAdd,
  onIgnore,
  onDetails,
  startPick = null,
  shopAccounts = [],
  onPickChange,
}) {
  const [kind, setKind] = useState(() => startPick?.kind ?? (item.direction === 'credit' ? 'received' : 'paid'));
  const [categoryId, setCategoryId] = useState(startPick?.categoryId ?? item.suggestedCategoryId ?? null);
  const [merchant, setMerchant] = useState(startPick?.merchant ?? item.counterparty ?? '');
  const [shopAccountId, setShopAccountId] = useState(startPick?.shopAccountId ?? shopAccounts[0]?.id ?? null);
  const [picking, setPicking] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [error, setError] = useState(null);
  const ignorePress = usePressAnimation({ dimmed: busy });
  const addPress = usePressAnimation({ dimmed: busy, pressedOpacity: opacity.pressedFilled });

  const paid = item.direction === 'debit';
  const loanType = ACTIVITIES.find((activity) => activity.key === kind)?.loanType ?? null;
  const person = loanType != null;
  const shop = kind === 'shop';
  // What TalkBack adds to each button: "Add, ₹250.00 paid to Raju Tea".
  const spoken = spokenPayment(item, shop ? shopAccount?.name : merchant);
  const shopAccount = shopAccounts.find((one) => one.id === shopAccountId) ?? null;
  const kinds = paid && shopAccounts.length > 0 ? [...KINDS.debit, SHOP_KIND] : KINDS[item.direction];
  const category = categories.find((one) => one.id === categoryId) ?? null;
  const returning = isReturnType(loanType);
  const openPeople = returning ? openPeopleFor(loanType, people) : [];
  const side = loanType === 'lent_repaid' ? 'toReceive' : 'toReturn';
  const note = cardNote(item);
  const source = sourceAppName(item.sourcePackage) ?? 'Notification';
  const pick = { kind, categoryId, merchant, shopAccountId };

  // The screen keeps what you change, for Add all and the full card. Only your changes:
  // it works out what the card starts with itself, so a reload never brings back an old pick.
  function change(next) {
    onPickChange?.(item, next);
    setError(null);
  }

  function choose(next) {
    setKind(next);
    change({ kind: next });
    setPicking(false);
    setEditingName(false);
  }

  function changeName(name) {
    setMerchant(name);
    change({ merchant: name });
  }

  async function add() {
    setError(null);
    const problem = await onAdd(item, pick);
    if (problem) {
      setError(problem);
    }
  }

  return (
    <Animated.View entering={cardEnter} style={styles.card}>
      <View style={styles.head}>
        {person || shop ? (
          <View style={styles.personCircle}>
            <OutlineIcon draw={shop ? ICONS.cup : ICONS.people} color={colors.people} size={20} />
          </View>
        ) : (
          // The icon is the category: tap it to change.
          <Pressable
            onPress={() => setPicking(!picking)}
            accessibilityRole="button"
            accessibilityLabel={`Category: ${category?.name ?? 'none'}. Tap to change`}
            hitSlop={6}
          >
            <CategoryIcon categoryName={category?.name} direction={item.direction} />
            <View style={styles.caret}>
              <OutlineIcon draw={ICONS.chevronDown} size={10} strokeWidth={2.6} />
            </View>
          </Pressable>
        )}
        <View style={styles.flex}>
          <Pressable
            onPress={(person && !returning) || shop ? () => setEditingName(!editingName) : undefined}
            disabled={(!person || returning) && !shop}
            style={styles.nameRow}
            accessibilityLabel={
              person || shop
                ? `${shop ? 'Shop' : 'Person'}: ${(shop ? shopAccount?.name : merchant) || 'none'}. Tap to change`
                : undefined
            }
          >
            <Text style={styles.name} numberOfLines={1}>
              {shop ? (shopAccount?.name ?? 'Choose a shop') : merchant || (paid ? 'Money paid' : 'Money received')}
            </Text>
            {(person && !returning) || shop ? (
              <OutlineIcon draw={ICONS.pencil} size={size.iconSmall} color={colors.primary} />
            ) : null}
          </Pressable>
          <Text style={styles.muted} numberOfLines={1}>
            {shop
              ? `Shop payment · ${whenText(item.postedAt)}`
              : person
                ? `${whenText(item.postedAt)} · ${source}`
                : `${category?.name ?? 'Choose a category'} · ${whenText(item.postedAt)}`}
          </Text>
        </View>
        <View style={styles.amountBox}>
          <Text style={[styles.amount, { color: paid ? colors.expense : colors.income }]}>
            {`${paid ? '−' : '+'}${formatINR(item.amountPaise)}`}
          </Text>
          <Pressable
            onPress={() => onDetails(item, pick)}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={`Details, ${spoken}`}
          >
            <OutlineIcon draw={ICONS.info} size={size.iconLarge} color={colors.textMuted} />
          </Pressable>
        </View>
      </View>

      {note ? (
        <View style={styles.note}>
          <OutlineIcon draw={ICONS.warning} color={colors.warning} size={size.icon} strokeWidth={2} />
          <Text style={styles.noteText}>{note}</Text>
        </View>
      ) : null}

      {picking && !person && !shop ? (
        <View style={styles.grid}>
          {pickableCategories(categories, [categoryId]).map((one) => {
            const on = one.id === categoryId;
            return (
              <Pressable
                key={one.id}
                onPress={() => {
                  setCategoryId(one.id);
                  change({ categoryId: one.id });
                  setPicking(false);
                }}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                style={[styles.cell, on && styles.cellOn]}
              >
                <CategoryIcon categoryName={one.name} small color={on ? colors.primary : colors.text} />
                <Text style={[styles.cellName, on && styles.cellNameOn]} numberOfLines={1}>
                  {one.name}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {shop && editingName ? (
        <View style={styles.chips}>
          {shopAccounts.map((one) => (
            <Chip
              key={one.id}
              label={one.name}
              selected={one.id === shopAccountId}
              onPress={() => {
                setShopAccountId(one.id);
                change({ shopAccountId: one.id });
                setEditingName(false);
              }}
            />
          ))}
        </View>
      ) : null}

      {returning ? (
        <View style={styles.people}>
          <PersonPicker people={openPeople} value={merchant} onChange={changeName} side={side} variant="block" />
          <PersonLeftLine people={openPeople} value={merchant} side={side} />
        </View>
      ) : null}

      {person && !returning && (editingName || !merchant) ? (
        <TextField
          value={merchant}
          onChangeText={(text) => {
            // Stays open while you type (it shows by itself only while the name is empty).
            setEditingName(true);
            changeName(text);
          }}
          placeholder="Person's name"
          maxLength={80}
          accessibilityLabel="Person's name"
        />
      ) : null}

      <EqualPills options={kinds} value={kind} onChange={choose} />

      {error ? (
        <Text style={styles.error} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}

      <View style={styles.buttons}>
        <AnimatedPressable
          onPress={() => onIgnore(item)}
          onPressIn={ignorePress.onPressIn}
          onPressOut={ignorePress.onPressOut}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel={`Ignore, ${spoken}`}
          style={[styles.ignore, ignorePress.animatedStyle]}
        >
          <Text style={styles.ignoreText}>Ignore</Text>
        </AnimatedPressable>
        <AnimatedPressable
          onPress={add}
          onPressIn={addPress.onPressIn}
          onPressOut={addPress.onPressOut}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel={`Add, ${spoken}`}
          style={[styles.add, addPress.animatedStyle]}
        >
          <OutlineIcon draw={ICONS.tick} color={colors.onPrimary} size={size.icon} />
          <Text style={styles.addText}>Add</Text>
        </AnimatedPressable>
      </View>
    </Animated.View>
  );
}, sameCard);

/**
 * True when a card can skip redrawing: every prop is the same, except startPick,
 * which only sets where the card starts (the screen makes a new one on each
 * render). Typing on one card then does not redraw the others.
 */
function sameCard(before, after) {
  const keys = Object.keys(after);
  return (
    keys.length === Object.keys(before).length &&
    keys.every((key) => key === 'startPick' || Object.is(before[key], after[key]))
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    ...shadow.card,
    padding: spacing.lg,
    gap: spacing.md,
  },
  pressed: { opacity: opacity.pressed },
  flex: { flex: 1, gap: 2 },
  muted: type.muted,
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  caret: {
    position: 'absolute',
    right: -4,
    bottom: -4,
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  personCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.peopleSoft,
  },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  name: { flexShrink: 1, fontSize: fontSize.md, fontWeight: '700', color: colors.text },
  amountBox: { alignItems: 'flex-end', gap: 2 },
  amount: { fontSize: fontSize.lg, fontWeight: '700' },
  // Amber on its soft fill reads at 4.6 : 1.
  note: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.warningSoft,
  },
  noteText: { flex: 1, fontSize: fontSize.sm, color: colors.warning },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  cell: { width: '32%', alignItems: 'center', gap: 4, paddingVertical: spacing.sm, borderRadius: radius.md },
  cellOn: { backgroundColor: colors.primarySoft },
  cellName: { fontSize: fontSize.xs, color: colors.text },
  cellNameOn: { color: colors.primary, fontWeight: '700' },
  people: { gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  error: { ...type.error, textAlign: 'center' },
  buttons: { flexDirection: 'row', gap: spacing.sm },
  ignore: {
    minHeight: size.controlSmall,
    paddingHorizontal: spacing.xl,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  ignoreText: { ...type.button, color: colors.text },
  add: {
    flex: 1,
    flexDirection: 'row',
    gap: spacing.xs,
    minHeight: size.controlSmall,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
  },
  addText: { ...type.button, color: colors.onPrimary },
});
