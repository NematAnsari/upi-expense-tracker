// Choosing the person for money received back or money returned: one field
// that opens a sheet listing only the people with money open on that side,
// with what is left. No typing, so the name always matches.

import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors, fontSize, radius, spacing } from '../../constants/theme';
import { LEFT_TEXT, personKey } from '../../domain/people';
import { formatINR } from '../../utils/money';
import { initials } from '../../utils/text';
import { BottomSheet } from '../basics/BottomSheet';

const SHEET_TITLE = { toReceive: 'Who paid you back?', toReturn: 'Who did you pay back?' };
const NO_ONE = {
  toReceive: 'No one has money to return to you right now.',
  toReturn: 'You have no money to return to anyone right now.',
};

function Avatar({ name, on = false }) {
  return (
    <View style={[styles.avatar, on && styles.avatarOn]}>
      <Text style={[styles.avatarText, on && styles.avatarTextOn]}>{initials(name, '?')}</Text>
    </View>
  );
}

/** The person in `people` with this name, or undefined. */
export function findOpenPerson(people, name) {
  return people.find((open) => personKey(open.name) === personKey(name));
}

/**
 * people: [{ name, amountPaise }] from openPeopleFor. value: the chosen name.
 * side: 'toReceive' (money received back) or 'toReturn' (money returned).
 * variant: 'inline' (right side of a form line) or 'block' (a full-width field on a card).
 */
export function PersonPicker({ people, value, onChange, side, variant = 'inline' }) {
  const [open, setOpen] = useState(false);
  const chosen = findOpenPerson(people, value);
  const none = people.length === 0;
  const shown = chosen?.name ?? (value || (none ? 'No one' : 'Choose a person'));
  const block = variant === 'block';

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        disabled={none}
        accessibilityRole="button"
        accessibilityLabel={`Person: ${value || 'none'}. Tap to choose`}
        style={({ pressed }) => [block ? styles.block : styles.inline, pressed && styles.pressed]}
      >
        {value ? <Avatar name={value} /> : null}
        <Text style={[styles.value, block && styles.valueBlock, !value && styles.placeholder]} numberOfLines={1}>
          {shown}
        </Text>
        {none ? null : <Text style={styles.caret}>▾</Text>}
      </Pressable>

      <BottomSheet visible={open} title={SHEET_TITLE[side]} onClose={() => setOpen(false)}>
        <ScrollView style={styles.list}>
          {people.map((person, index) => {
            const on = person === chosen;
            return (
              <Pressable
                key={person.name}
                onPress={() => {
                  onChange(person.name);
                  setOpen(false);
                }}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                style={({ pressed }) => [
                  styles.row,
                  index > 0 && styles.divider,
                  on && styles.rowOn,
                  pressed && styles.pressed,
                ]}
              >
                <Avatar name={person.name} on={on} />
                <Text style={styles.rowName} numberOfLines={1}>
                  {person.name}
                </Text>
                <View style={styles.rowAmount}>
                  <Text style={styles.amount}>{formatINR(person.amountPaise)}</Text>
                  <Text style={styles.left}>{LEFT_TEXT[side]}</Text>
                </View>
              </Pressable>
            );
          })}
        </ScrollView>
      </BottomSheet>
    </>
  );
}

/** The line under the field: "₹800.00 left to receive", a hint, or nothing. */
export function PersonLeftLine({ people, value, side }) {
  if (people.length === 0) {
    return <Text style={styles.hint}>{NO_ONE[side]}</Text>;
  }
  const chosen = findOpenPerson(people, value);
  if (chosen) {
    return <Text style={styles.leftLine}>{`${formatINR(chosen.amountPaise)} ${LEFT_TEXT[side]}`}</Text>;
  }
  return value ? <Text style={styles.hint}>Not one of the people with money open. Choose a person.</Text> : null;
}

const styles = StyleSheet.create({
  inline: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: spacing.sm },
  block: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 48,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  pressed: { opacity: 0.6 },
  value: { flexShrink: 1, fontSize: fontSize.md, fontWeight: '600', color: colors.text },
  valueBlock: { flex: 1 },
  placeholder: { fontWeight: '400', color: colors.textMuted },
  caret: { fontSize: fontSize.sm, color: colors.textMuted },
  avatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.peopleSoft,
  },
  avatarOn: { backgroundColor: colors.primary },
  avatarText: { fontSize: fontSize.xs, fontWeight: '700', color: colors.people },
  avatarTextOn: { color: colors.onPrimary },
  list: { maxHeight: 420 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.sm,
  },
  rowOn: { backgroundColor: colors.primarySoft, borderRadius: radius.md },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  rowName: { flex: 1, fontSize: fontSize.md, fontWeight: '600', color: colors.text },
  rowAmount: { alignItems: 'flex-end' },
  amount: { fontSize: fontSize.md, fontWeight: '600', color: colors.text },
  left: { fontSize: fontSize.xs, color: colors.textMuted },
  leftLine: { fontSize: fontSize.sm, color: colors.textMuted, textAlign: 'right' },
  hint: { fontSize: fontSize.sm, color: colors.textMuted },
});
