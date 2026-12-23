// The "More details" rows of the add/edit form, the last part of its second card.

import { Children, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { colors, opacity, radius, size, spacing, type } from '../../constants/theme';
import { MAX_ACCOUNT_NAME_LENGTH } from '../../domain/validation';
import { formatTime, withTimeFrom } from '../../utils/dates';
import { ChoiceCell, IconInCircle } from '../basics/ChoiceCell';
import { SideScrollRow } from '../basics/SideScrollRow';
import { AddNameBox } from './AddNameBox';
import { DatePill, openPicker } from './DatePill';
import { Chevron, ICONS, OutlineIcon } from '../icons/icons';

// Room the icon takes (circle and gap), so the lines between rows start after it.
const ICON_CIRCLE = 32;
const ICON_SPACE = ICON_CIRCLE + spacing.md;

/** A small icon in a soft mint circle, at the start of each row. */
function RowIcon({ draw }) {
  return (
    <View style={styles.rowIcon}>
      <OutlineIcon draw={draw} color={colors.primary} size={size.icon} />
    </View>
  );
}

/**
 * A row of More details: an icon, the label, then the first child (the value
 * or a text box) on the right; other children (suggestions) and an error go
 * underneath. last: no line under it.
 */
export function DetailRow({ icon, label, children, error, last }) {
  const [input, ...below] = Children.toArray(children);
  return (
    <View>
      <View style={styles.detail}>
        <View style={styles.line}>
          <RowIcon draw={icon} />
          <Text style={styles.label}>{label}</Text>
          {input}
        </View>
        {below.length > 0 || error ? (
          <View style={styles.below}>
            {below}
            {error ? (
              <Text style={styles.error} accessibilityLiveRegion="polite">
                {error}
              </Text>
            ) : null}
          </View>
        ) : null}
      </View>
      {last ? null : <View style={styles.separator} />}
    </View>
  );
}

/** One choice: an icon in a circle and a short label. dashed: the "+ New" choice, always green. */
function IconChoice({ label, selected, draw, dashed, onPress }) {
  return (
    <ChoiceCell label={label} selected={selected} accent={dashed} onPress={onPress}>
      <IconInCircle draw={draw} color={selected || dashed ? colors.primary : colors.textMuted} dashed={dashed} />
    </ChoiceCell>
  );
}

/** A row with a text box on the right (UPI ref no., note). */
function InputLine({ icon, label, value, onChange, maxLength, last, placeholder = 'Optional', ...inputProps }) {
  return (
    <DetailRow icon={icon} label={label} last={last}>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        maxLength={maxLength}
        style={styles.input}
        accessibilityLabel={label}
        {...inputProps}
      />
    </DetailRow>
  );
}

/**
 * Bank account: tap the row to show None, your accounts and "+ New" (which
 * adds the account and selects it).
 */
function AccountLine({ accountId, onChange, accounts, onCreateAccount }) {
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const account = accounts.find((candidate) => candidate.id === accountId);
  const value = account?.nickname ?? 'Not set';

  function pick(id) {
    onChange(id);
    setOpen(false);
    setAdding(false);
  }

  async function createAccount(name) {
    const created = await onCreateAccount(name);
    pick(created.id);
  }

  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Bank: ${value}. Change`}
        accessibilityState={{ expanded: open }}
        onPress={() => {
          setOpen(!open);
          setAdding(false);
        }}
        style={({ pressed }) => [styles.line, styles.detail, pressed && styles.pressed]}
      >
        <RowIcon draw={ICONS.bank} />
        <Text style={styles.label}>Bank</Text>
        <Text style={[styles.value, accountId == null && styles.empty]} numberOfLines={1}>
          {value}
        </Text>
        <Chevron direction={open ? 'up' : 'right'} />
      </Pressable>
      {open ? (
        <SideScrollRow style={styles.choices}>
          <IconChoice label="None" selected={accountId == null} draw={ICONS.more} onPress={() => pick(null)} />
          {accounts.map((candidate) => (
            <IconChoice
              key={candidate.id}
              label={candidate.nickname}
              selected={accountId === candidate.id}
              draw={ICONS.bank}
              onPress={() => pick(candidate.id)}
            />
          ))}
          {onCreateAccount ? <IconChoice label="New" dashed draw={ICONS.plus} onPress={() => setAdding(true)} /> : null}
        </SideScrollRow>
      ) : null}
      {open && adding ? (
        <AddNameBox
          placeholder="Account name, e.g. SBI Salary"
          spokenLabel="New account name"
          maxLength={MAX_ACCOUNT_NAME_LENGTH}
          failText="Could not add the account."
          onAdd={createAccount}
          onCancel={() => setAdding(false)}
          style={styles.newAccount}
          errorStyle={styles.newAccountError}
        />
      ) : null}
      <View style={styles.separator} />
    </View>
  );
}

/** Time: one pill that opens Android's time picker. The day is the Date pill under the amount. */
function TimeLine({ value, onChange }) {
  function pick() {
    openPicker({ value: new Date(value), mode: 'time', is24Hour: false }, (picked) =>
      onChange(withTimeFrom(new Date(value), picked).getTime()),
    );
  }
  return (
    <DetailRow icon={ICONS.clock} label="Time">
      <View style={styles.when}>
        <DatePill text={formatTime(value)} spokenLabel={`Time: ${formatTime(value)}. Change time`} onPress={pick} />
      </View>
    </DetailRow>
  );
}

/**
 * The last part of the form's second card. Each row starts with a small icon
 * in a soft mint circle:
 *   More details  (2 added)            ›     tap to open or close
 *   (👤) Paid to             Sample Store     (nameLine: expenses and income only)
 *   (🏦) Bank                    Not set ›
 *   (🕒) Time                   [3:05 PM]
 *   (#)  UPI ref no.             Optional
 *   (📝) Note                  Add a note
 * Source (where a detected payment came from) is not shown: it is still filled
 * in and saved as before, just not edited here.
 * values: { accountId, occurredAt, reference, notes }; onChange(field, value).
 * filledName: the name counts as filled. forceOpen: an error inside, so it stays open.
 * onCreateAccount(name) adds an account and returns it; it is then selected.
 */
export function MoreDetails({ values, onChange, accounts = [], onCreateAccount, nameLine, filledName, forceOpen }) {
  const [userOpen, setUserOpen] = useState(false);
  const open = userOpen || Boolean(forceOpen);
  const filled = [filledName, values.accountId != null, values.reference, values.notes].filter(Boolean).length;

  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={filled > 0 ? `More details, ${filled} added` : 'More details'}
        accessibilityState={{ expanded: open }}
        onPress={() => setUserOpen(!open)}
        style={({ pressed }) => [styles.header, open && styles.headerBorder, pressed && styles.pressed]}
      >
        <Text style={styles.headerText}>More details</Text>
        {filled > 0 ? (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{filled} added</Text>
          </View>
        ) : null}
        <View style={styles.spacer} />
        <Chevron direction={open ? 'up' : 'right'} />
      </Pressable>
      {open ? (
        <>
          {nameLine}
          <AccountLine
            accountId={values.accountId}
            onChange={(id) => onChange('accountId', id)}
            accounts={accounts}
            onCreateAccount={onCreateAccount}
          />
          <TimeLine value={values.occurredAt} onChange={(value) => onChange('occurredAt', value)} />
          <InputLine
            icon={ICONS.reference}
            label="UPI ref no."
            value={values.reference}
            onChange={(text) => onChange('reference', text)}
            maxLength={60}
            autoCapitalize="none"
          />
          <InputLine
            icon={ICONS.notes}
            label="Note"
            placeholder="Add a note"
            value={values.notes}
            onChange={(text) => onChange('notes', text)}
            maxLength={500}
            last
          />
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: opacity.pressed },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 44 },
  headerText: type.rowTitle,
  badge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.pill,
    backgroundColor: colors.primarySoft,
  },
  badgeText: { ...type.caption, fontWeight: '700', color: colors.primary },
  spacer: { flex: 1 },
  detail: { paddingVertical: spacing.sm },
  line: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 40 },
  headerBorder: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  // A thin line between rows, starting after the icon.
  separator: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginLeft: ICON_SPACE },
  rowIcon: {
    width: ICON_CIRCLE,
    height: ICON_CIRCLE,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primarySoft,
  },
  label: { ...type.body, flexShrink: 0 },
  value: { flex: 1, textAlign: 'right', ...type.rowTitle },
  empty: { fontWeight: '400', color: colors.textMuted },
  input: { flex: 1, textAlign: 'right', ...type.body, paddingVertical: spacing.xs },
  below: { gap: spacing.sm, paddingTop: spacing.sm, paddingLeft: ICON_SPACE },
  error: type.error,
  choices: { gap: spacing.xs, paddingBottom: spacing.md, paddingLeft: ICON_SPACE },
  newAccount: { gap: spacing.xs, paddingBottom: spacing.md, paddingLeft: ICON_SPACE },
  newAccountError: { paddingBottom: spacing.sm },
  when: { flex: 1, flexDirection: 'row', justifyContent: 'flex-end' },
});
