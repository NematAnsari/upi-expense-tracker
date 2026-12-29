// The Filters sheet, with a side menu like shopping apps: groups on the left
// with an icon (a green dot when one is on); the right side shows only the open
// group's choices as cards. Used by Expenses (each choice shows how many entries
// it would give), History and Given & Taken. Each screen passes its groups,
// built with the helpers below.

import { useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import Animated, { FadeIn, Keyframe, ReduceMotion, ZoomIn } from 'react-native-reanimated';
import { PAYMENT_METHODS } from '../../constants/categories';
import { colors, fontSize, opacity, radius, shadow, size, spacing, type } from '../../constants/theme';
import { AMOUNT_RANGES, isAmountOn, NO_AMOUNT } from '../../domain/amountFilter';
import { countFor } from '../../domain/filterCounts';
import { plural } from '../../utils/text';
import { Button } from '../basics/Button';
import { StyledSheet } from '../basics/StyledSheet';
import { TextField } from '../basics/TextField';
import { categoryDrawing } from '../icons/CategoryIcon';
import { ICONS, METHOD_ICONS, OutlineIcon } from '../icons/icons';

// The body is this share of the screen, so switching groups does not make the sheet jump.
const BODY_SHARE = 0.55;

// Small, quick movements; with the phone's "Remove animations" on, things just appear.
const pillIn = FadeIn.duration(180).reduceMotion(ReduceMotion.System);
const tickIn = ZoomIn.duration(160).reduceMotion(ReduceMotion.System);
const choicesIn = FadeIn.duration(200).reduceMotion(ReduceMotion.System);
// The Show button pops a little each time its text changes.
const showPop = new Keyframe({
  0: { transform: [{ scale: 0.96 }] },
  60: { transform: [{ scale: 1.03 }] },
  100: { transform: [{ scale: 1 }] },
})
  .duration(240)
  .reduceMotion(ReduceMotion.System);

/** A group on the left: an icon over its name. open: on a mint pill. on: a green dot. */
function MenuItem({ label, draw, open, on, onPress }) {
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={on ? `${label}, on` : label}
      accessibilityState={{ selected: open }}
      onPress={onPress}
      style={({ pressed }) => [styles.menuItem, pressed && styles.pressed]}
    >
      {open ? <Animated.View entering={pillIn} style={styles.menuPill} /> : null}
      <OutlineIcon draw={draw} color={open ? colors.primary : colors.textMuted} size={20} strokeWidth={1.8} />
      <Text style={[styles.menuText, open && styles.menuTextOpen]} numberOfLines={2}>
        {label}
      </Text>
      {on ? <View style={styles.menuDot} /> : null}
    </Pressable>
  );
}

/**
 * A choice card: an icon, the name and, when given, how many entries it would show.
 * Picked: mint with a green outline and a ✓ badge. A choice with 0 is faded but still works.
 * several: one of several that can be on together (a checkbox for screen readers).
 */
export function ChoiceCard({ label, draw, count, selected, spokenLabel, several = false, onPress }) {
  const empty = count === 0 && !selected;
  return (
    <Pressable
      accessibilityRole={several ? 'checkbox' : 'radio'}
      accessibilityLabel={`${spokenLabel ?? label}${count == null ? '' : `, ${plural(count, 'entry', 'entries')}`}`}
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        selected && styles.cardOn,
        empty && styles.cardEmpty,
        pressed && styles.pressed,
      ]}
    >
      {draw ? (
        <View style={[styles.cardIcon, selected && styles.cardIconOn]}>
          <OutlineIcon draw={draw} color={colors.primary} size={size.icon} strokeWidth={1.8} />
        </View>
      ) : null}
      <Text style={[styles.cardText, selected && styles.cardTextOn]} numberOfLines={2}>
        {label}
      </Text>
      {count == null ? null : (
        <View style={[styles.count, selected && styles.countOn]}>
          <Text style={[styles.countText, selected && styles.countTextOn]}>{count}</Text>
        </View>
      )}
      {selected ? (
        <Animated.View entering={tickIn} style={styles.tick}>
          <OutlineIcon draw={ICONS.tick} color={colors.onPrimary} size={10} strokeWidth={2.8} />
        </Animated.View>
      ) : null}
    </Pressable>
  );
}

/**
 * A group where exactly one choice is picked (Sort, Show). It counts as on
 * while anything but the first choice is picked.
 * options: [{ value, label, draw }]; onSelect(value).
 */
export function pickOneGroup({ key, label, draw, options, value, onSelect }) {
  return {
    key,
    label,
    draw,
    on: value !== options[0].value,
    choices: options.map((option) => (
      <ChoiceCard
        key={option.value}
        label={option.label}
        spokenLabel={`${label}: ${option.label}`}
        draw={option.draw}
        selected={value === option.value}
        onPress={() => onSelect(option.value)}
      />
    )),
  };
}

/**
 * The Category, Mode and Bank groups (Bank only when banks are saved). Tap a
 * choice to filter, tap it again to clear it; the filters combine.
 * filters: { categoryId, paymentMethod, accountId }; onToggle(key, value).
 * counts: from filterCounts() to show a count on each choice; left out, no counts.
 */
export function paymentGroups({ filters, onToggle, categories, accounts = [], counts }) {
  const countOf = (group, value) => (counts ? countFor(counts, group, value) : null);
  return [
    {
      key: 'category',
      label: 'Category',
      draw: ICONS.grid,
      on: filters.categoryId != null,
      choices: categories.map((item) => (
        <ChoiceCard
          key={item.id}
          label={item.name}
          spokenLabel={`Category: ${item.name}`}
          draw={categoryDrawing(item.name)}
          count={countOf('categoryId', item.id)}
          selected={filters.categoryId === item.id}
          onPress={() => onToggle('categoryId', item.id)}
        />
      )),
    },
    {
      key: 'method',
      label: 'Mode',
      draw: ICONS.card,
      on: filters.paymentMethod != null,
      choices: PAYMENT_METHODS.map((method) => (
        <ChoiceCard
          key={method}
          label={method}
          spokenLabel={`Payment mode: ${method}`}
          draw={METHOD_ICONS[method] ?? ICONS.more}
          count={countOf('paymentMethod', method)}
          selected={filters.paymentMethod === method}
          onPress={() => onToggle('paymentMethod', method)}
        />
      )),
    },
    accounts.length > 0 && {
      key: 'bank',
      label: 'Bank',
      draw: ICONS.bank,
      on: filters.accountId != null,
      choices: accounts.map((item) => (
        <ChoiceCard
          key={item.id}
          label={item.nickname}
          spokenLabel={`Bank: ${item.nickname}`}
          draw={ICONS.bank}
          count={countOf('accountId', item.id)}
          selected={filters.accountId === item.id}
          onPress={() => onToggle('accountId', item.id)}
        />
      )),
    },
  ].filter(Boolean);
}

/**
 * The Amount group: Any amount, the ranges, then Min ₹ / Max ₹ boxes. Tapping a
 * range empties the boxes (tap it again to clear it); typing turns the range off.
 * amount: { range, minText, maxText }; onAmount(next). counts: as in paymentGroups.
 */
export function amountGroup({ amount, onAmount, counts }) {
  const countOf = (value) => (counts ? countFor(counts, 'amount', value) : null);
  const pickRange = (value) => onAmount({ ...NO_AMOUNT, range: amount.range === value ? null : value });
  const typeAmount = (key, text) => onAmount({ ...amount, range: null, [key]: text });
  return {
    key: 'amount',
    label: 'Amount',
    draw: ICONS.rupee,
    on: isAmountOn(amount),
    choices: (
      <>
        <ChoiceCard
          label="Any amount"
          draw={ICONS.rupee}
          count={countOf('any')}
          selected={!isAmountOn(amount)}
          onPress={() => onAmount(NO_AMOUNT)}
        />
        {AMOUNT_RANGES.map((option) => (
          <ChoiceCard
            key={option.value}
            label={option.label}
            spokenLabel={`Amount: ${option.label}`}
            draw={ICONS.rupee}
            count={countOf(option.value)}
            selected={amount.range === option.value}
            onPress={() => pickRange(option.value)}
          />
        ))}
        <Text style={styles.typeLabel}>Or type an amount</Text>
        <View style={styles.boxes}>
          <TextField
            value={amount.minText}
            onChangeText={(text) => typeAmount('minText', text)}
            placeholder="Min ₹"
            keyboardType="decimal-pad"
            accessibilityLabel="Smallest amount in rupees"
            style={styles.box}
          />
          <Text style={styles.dash}>–</Text>
          <TextField
            value={amount.maxText}
            onChangeText={(text) => typeAmount('maxText', text)}
            placeholder="Max ₹"
            keyboardType="decimal-pad"
            accessibilityLabel="Largest amount in rupees"
            style={styles.box}
          />
        </View>
      </>
    ),
  };
}

/**
 *  Filters [2 on]                 Reset  ✕
 *  ┌─────────┬──────────────────────────┐
 *  │   ⇅     │ ╭ 🛒 Groceries   12 ✓ ╮  │  picked: mint, green outline
 *  │  Sort   │ ╭ 🍔 Food         8   ╮  │
 *  │ (▦ Cat●)│ ╭ ✈ Travel        0   ╮  │  0: faded
 *  │   ▭     │                          │
 *  │  Mode   │                          │
 *  └─────────┴──────────────────────────┘
 *  [            Show 12 entries         ]   pops when its text changes
 * groups: [{ key, label, draw, on, choices }] in menu order (see the helpers above).
 * startGroup: the group open at first (the first group when left out).
 * showLabel: the button's text ("Show 12 entries"); it closes the sheet.
 * onClear: Reset (shown while any group is on).
 */
export function SideFilterSheet({ visible, onClose, onClear, groups, startGroup, showLabel }) {
  const { height } = useWindowDimensions();
  const [openGroup, setOpenGroup] = useState(startGroup ?? groups[0].key);

  const onCount = groups.filter((group) => group.on).length;
  // A group can go away (Bank with no banks saved); then the first one opens.
  const open = groups.find((group) => group.key === openGroup) ?? groups[0];

  const titleExtra =
    onCount > 0 ? (
      <View style={styles.titleExtra}>
        <View style={styles.onBadge}>
          <Text style={styles.onBadgeText}>{onCount} on</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Reset all filters"
          onPress={onClear}
          hitSlop={12}
          style={({ pressed }) => pressed && styles.pressed}
        >
          <Text style={styles.reset}>Reset</Text>
        </Pressable>
      </View>
    ) : null;

  const footer = (
    <Animated.View key={showLabel} entering={showPop}>
      <Button label={showLabel} onPress={onClose} />
    </Animated.View>
  );

  return (
    <StyledSheet
      visible={visible}
      onClose={onClose}
      closeLabel="Close filters"
      title="Filters"
      subtitle={onCount > 0 ? null : 'Pick what to show'}
      titleExtra={titleExtra}
      bodyHeight={Math.round(height * BODY_SHARE)}
      footer={footer}
    >
      <View style={styles.split}>
        <View style={styles.menu} accessibilityRole="tablist">
          {groups.map((group) => (
            <MenuItem
              key={group.key}
              label={group.label}
              draw={group.draw}
              open={open.key === group.key}
              on={group.on}
              onPress={() => setOpenGroup(group.key)}
            />
          ))}
        </View>
        <Animated.View key={open.key} entering={choicesIn} style={styles.choices}>
          {/* Scrolls a typed box (Min ₹ / Max ₹) into view above the keyboard. */}
          <KeyboardAwareScrollView contentContainerStyle={styles.choicesContent} keyboardShouldPersistTaps="handled">
            {open.choices}
          </KeyboardAwareScrollView>
        </Animated.View>
      </View>
    </StyledSheet>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: opacity.pressed },
  titleExtra: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  onBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.pill,
    backgroundColor: colors.primarySoft,
  },
  onBadgeText: { fontSize: fontSize.xs, fontWeight: '700', color: colors.primary },
  reset: { ...type.buttonSmall, color: colors.primary },
  split: { flex: 1, flexDirection: 'row' },
  menu: {
    width: 88,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surface,
    borderRightWidth: StyleSheet.hairlineWidth,
    borderRightColor: colors.border,
  },
  menuItem: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    minHeight: 68,
    paddingHorizontal: spacing.xs,
  },
  menuPill: {
    position: 'absolute',
    top: spacing.xs,
    bottom: spacing.xs,
    left: spacing.sm,
    right: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft,
  },
  menuText: { fontSize: fontSize.xs, color: colors.textMuted, textAlign: 'center' },
  menuTextOpen: { color: colors.primary, fontWeight: '700' },
  menuDot: {
    position: 'absolute',
    top: spacing.md,
    right: spacing.md,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.primary,
  },
  choices: { flex: 1 },
  choicesContent: { gap: spacing.sm, padding: spacing.md },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: size.field + 6,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md + 2,
    borderWidth: 1.5,
    borderColor: 'transparent',
    backgroundColor: colors.surface,
    ...shadow.card,
  },
  cardOn: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  cardEmpty: { opacity: 0.5 },
  cardIcon: {
    width: 34,
    height: 34,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
  cardIconOn: { backgroundColor: colors.surface },
  cardText: { flex: 1, fontSize: fontSize.md, color: colors.text },
  cardTextOn: { fontWeight: '700', color: colors.primary },
  count: {
    minWidth: 28,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.pill,
    alignItems: 'center',
    backgroundColor: colors.background,
  },
  countOn: { backgroundColor: colors.primary },
  countText: { fontSize: fontSize.xs, fontWeight: '700', color: colors.textMuted },
  countTextOn: { color: colors.onPrimary },
  tick: {
    position: 'absolute',
    top: -6,
    right: -6,
    width: 18,
    height: 18,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
    borderWidth: 2,
    borderColor: colors.background,
  },
  typeLabel: { ...type.sectionLabel, marginTop: spacing.sm },
  boxes: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  box: { flex: 1 },
  dash: { color: colors.textMuted },
});
