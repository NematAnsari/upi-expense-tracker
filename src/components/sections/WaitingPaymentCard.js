// A waiting bank payment (Review payments and Payment detection), added right
// on the card: the icon on the left is the category (tap to change), round
// buttons say what it was (Spent, Gave, Paid back, Shop...), then Ignore or
// Add. Few words, mostly icons.

import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { cardEnter } from '../../constants/motion';
import { colors, fontSize, opacity, radius, shadow, size, spacing, type } from '../../constants/theme';
import { handSavedNote } from '../../domain/doubleEntry';
import { isReturnType } from '../../domain/entryTypes';
import { startKind } from '../../domain/reviewChoices';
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
import { ICONS, OutlineIcon } from '../icons/icons';

// Short words (shared with the add form), one icon each. Values are ACTIVITIES keys.
const KIND_ICONS = {
  paid: ICONS.card,
  gave: ICONS.people,
  returned: ICONS.back,
  received: ICONS.download,
  took: ICONS.people,
  back: ICONS.back,
};
const SHOP_KIND = { value: 'shop', label: SHOP_LABEL, icon: ICONS.cup };
const kindsFor = (direction) =>
  activitiesFor(direction).map(({ key, label }) => ({ value: key, label, icon: KIND_ICONS[key] }));
const KINDS = { debit: kindsFor('debit'), credit: kindsFor('credit') };

/** "3:05 PM" today, "30 Nov, 3:05 PM" on another day. */
function whenText(ms) {
  return getDayKey(ms) === getDayKey(Date.now()) ? formatTime(ms) : `${formatShortDate(ms)}, ${formatTime(ms)}`;
}

/** A short note when something needs a look: a possible repeat, or an entry you typed. */
function cardNote(item) {
  if (item.handMatch) {
    return `${handSavedNote(item.handMatch, item.postedAt)}. Tap ⓘ to link it.`;
  }
  if (item.possibleDuplicate) {
    return 'May be a repeat of a payment already in your list.';
  }
  return null;
}

function KindButton({ kind, on, onPress }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      accessibilityLabel={kind.label}
      style={styles.kind}
    >
      <View style={[styles.kindCircle, on && styles.kindCircleOn]}>
        <OutlineIcon draw={kind.icon} color={on ? colors.onPrimary : colors.textMuted} size={22} strokeWidth={1.8} />
      </View>
      <Text style={[styles.kindLabel, on && styles.kindLabelOn]}>{kind.label}</Text>
    </Pressable>
  );
}

/**
 * item: a waiting payment with its suggestions (see the screen's loader).
 * categories, people: for the category grid and the people with money open.
 * onAdd(item, pick): saves; returns an error to show, or null.
 * pick: { kind (an ACTIVITIES key or 'shop'), categoryId, merchant, shopAccountId }.
 * onIgnore(item), onDetails(item, pick): the ⓘ sheet. busy: an action is running.
 * startPick: what the card starts with (else the suggestion). shopAccounts: offers
 * Shop for money paid when there are any. onPickChange(item, pick): every change.
 */
export function WaitingPaymentCard({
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
  const [kind, setKind] = useState(() => startPick?.kind ?? startKind(item));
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
  const shopAccount = shopAccounts.find((one) => one.id === shopAccountId) ?? null;
  const kinds = paid && shopAccounts.length > 0 ? [...KINDS.debit, SHOP_KIND] : KINDS[item.direction];
  const category = categories.find((one) => one.id === categoryId) ?? null;
  const returning = isReturnType(loanType);
  const openPeople = returning ? openPeopleFor(loanType, people) : [];
  const side = loanType === 'lent_repaid' ? 'toReceive' : 'toReturn';
  const note = cardNote(item);
  const source = sourceAppName(item.sourcePackage) ?? 'Notification';
  const pick = { kind, categoryId, merchant, shopAccountId };

  // The screen keeps what is picked, for Add all.
  useEffect(() => {
    onPickChange?.(item, { kind, categoryId, merchant, shopAccountId });
  }, [onPickChange, item, kind, categoryId, merchant, shopAccountId]);

  function choose(next) {
    setKind(next);
    setError(null);
    setPicking(false);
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
            accessibilityLabel="Details and more options"
          >
            <OutlineIcon draw={ICONS.info} size={size.iconLarge} color={colors.textMuted} />
          </Pressable>
        </View>
      </View>

      {note ? <Text style={styles.note}>{note}</Text> : null}

      {picking && !person && !shop ? (
        <View style={styles.grid}>
          {pickableCategories(categories, [categoryId]).map((one) => {
            const on = one.id === categoryId;
            return (
              <Pressable
                key={one.id}
                onPress={() => {
                  setCategoryId(one.id);
                  setPicking(false);
                  setError(null);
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
                setEditingName(false);
                setError(null);
              }}
            />
          ))}
        </View>
      ) : null}

      {returning ? (
        <View style={styles.people}>
          <PersonPicker
            people={openPeople}
            value={merchant}
            onChange={(name) => {
              setMerchant(name);
              setError(null);
            }}
            side={side}
            variant="block"
          />
          <PersonLeftLine people={openPeople} value={merchant} side={side} />
        </View>
      ) : null}

      {person && !returning && (editingName || !merchant) ? (
        <TextField
          value={merchant}
          onChangeText={(text) => {
            setMerchant(text);
            setError(null);
          }}
          placeholder="Person's name"
          maxLength={80}
          accessibilityLabel="Person's name"
        />
      ) : null}

      <View style={styles.kinds}>
        {kinds.map((one) => (
          <KindButton key={one.value} kind={one} on={one.value === kind} onPress={() => choose(one.value)} />
        ))}
      </View>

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
          style={[styles.add, addPress.animatedStyle]}
        >
          <Text style={styles.addText}>Add</Text>
        </AnimatedPressable>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    ...shadow.card,
    padding: spacing.lg,
    gap: spacing.lg,
  },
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
  note: { fontSize: fontSize.sm, color: colors.people, marginTop: -spacing.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  cell: { width: '32%', alignItems: 'center', gap: 4, paddingVertical: spacing.sm, borderRadius: radius.md },
  cellOn: { backgroundColor: colors.primarySoft },
  cellName: { fontSize: fontSize.xs, color: colors.text },
  cellNameOn: { color: colors.primary, fontWeight: '700' },
  people: { gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  kinds: { flexDirection: 'row', justifyContent: 'space-around' },
  kind: { alignItems: 'center', gap: 6, minWidth: 64 },
  kindCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
  kindCircleOn: { backgroundColor: colors.primary },
  kindLabel: type.muted,
  kindLabelOn: { color: colors.primary, fontWeight: '700' },
  error: { ...type.error, textAlign: 'center' },
  buttons: { flexDirection: 'row', gap: spacing.sm },
  ignore: {
    minHeight: size.control,
    paddingHorizontal: spacing.xl,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
  ignoreText: { ...type.button, color: colors.textMuted },
  add: {
    flex: 1,
    minHeight: size.control,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
  },
  addText: { ...type.button, color: colors.onPrimary },
});
