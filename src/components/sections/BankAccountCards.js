// The parts of the Bank accounts screen (the "Tiles" design, with "Select"
// to merge or delete, picked on a practice screen on 2026-12-29).
//   BankTotalCard:      the mint card: how many accounts, where they come from,
//                       and + Add account.
//   BankTiles:          the accounts as tiles, two a row, then a dashed "Add
//                       account" tile. Tap one to rename it; while selecting,
//                       tap to pick it (a round check).
//   SelectBar:          while selecting: "2 selected", Merge, Delete, Cancel.
//   KeepAccountSheet:   Merge asks which selected account to keep.
//   RenameAccountSheet: the sheet that renames one account.

import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { cardEnter } from '../../constants/motion';
import { colors, fontSize, opacity, radius, shadow, size, spacing, type } from '../../constants/theme';
import { accountDetail } from '../../domain/manageAccounts';
import { MAX_ACCOUNT_NAME_LENGTH } from '../../domain/validation';
import { plural } from '../../utils/text';
import { BottomSheet } from '../basics/BottomSheet';
import { Button } from '../basics/Button';
import { TextField } from '../basics/TextField';
import { TextLink } from '../basics/TextLink';
import { Chevron, ICONS, OutlineIcon } from '../icons/icons';
import { MINT_CARD } from './HeroCard';

const ICON_CIRCLE = 40;

/** "Kotak Mahindra Bank · ending 1234", or "Added by you" for one with no digits. */
function bankLine(account) {
  return account.last4 ? `${account.bankName ?? 'Unknown bank'} · ending ${account.last4}` : 'Added by you';
}

/** The bank drawing in a round circle: white on the mint card, pale green on a white tile. */
function BankCircle({ onMint = false }) {
  return (
    <View style={[styles.circle, onMint ? styles.circleOnMint : styles.circleOnWhite]}>
      <OutlineIcon draw={ICONS.bank} color={colors.primary} size={size.iconLarge} />
    </View>
  );
}

/**
 *   (bank) 3 bank accounts
 *          Found in bank SMS (last 4 digits only), or add one.
 *   [ + Add account ]          (left out while the add box is open)
 * onAdd: null hides the button.
 */
export function BankTotalCard({ count, onAdd }) {
  return (
    <Animated.View entering={cardEnter} style={[MINT_CARD, styles.mintCard]}>
      <View style={styles.row}>
        <BankCircle onMint />
        <View style={styles.text}>
          <Text style={styles.cardTitle} accessibilityRole="header">
            {count > 0 ? plural(count, 'bank account', 'bank accounts') : 'No bank accounts yet'}
          </Text>
          <Text style={styles.mintNote}>Found in bank SMS (last 4 digits only), or add one.</Text>
        </View>
      </View>
      {onAdd ? <Button label="+ Add account" onPress={onAdd} /> : null}
    </Animated.View>
  );
}

/** While selecting, a round check (filled when picked) takes the place of the arrow. */
function AccountTile({ account, selecting, selected, onPress }) {
  return (
    <Pressable
      accessibilityRole={selecting ? 'checkbox' : 'button'}
      accessibilityState={selecting ? { checked: selected } : undefined}
      accessibilityLabel={`${account.nickname}, ${bankLine(account)}`}
      accessibilityHint={selecting ? undefined : 'Opens rename'}
      onPress={onPress}
      style={({ pressed }) => [
        styles.tile,
        styles.tileShadow,
        selected && styles.tileSelected,
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.tileTop}>
        <BankCircle />
        {selecting ? (
          <View style={[styles.check, selected && styles.checkOn]}>
            {selected ? <OutlineIcon draw={ICONS.tick} color={colors.onPrimary} size={14} /> : null}
          </View>
        ) : (
          <Chevron />
        )}
      </View>
      <Text style={styles.rowTitle} numberOfLines={1}>
        {account.nickname}
      </Text>
      <Text style={styles.muted} numberOfLines={1}>
        {account.last4 ? `••${account.last4}` : 'Added by you'}
      </Text>
    </Pressable>
  );
}

function AddTile({ onPress }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Add account"
      onPress={onPress}
      style={({ pressed }) => [styles.tile, styles.addTile, pressed && styles.pressed]}
    >
      <View style={[styles.circle, styles.circleOnWhite]}>
        <OutlineIcon draw={ICONS.plus} color={colors.primary} size={size.iconLarge} />
      </View>
      <Text style={styles.addText}>Add account</Text>
    </Pressable>
  );
}

/**
 * The accounts two a row, then the Add tile (left out while the add box is open
 * or while selecting). accounts: from listAccountsToManage. onRename(account): a
 * tile tapped. onAdd: null hides Add. selectedIds: the picked accounts while
 * selecting (null when not selecting); onToggle(account) picks or unpicks one.
 */
export function BankTiles({ accounts, onRename, onAdd, selectedIds = null, onToggle }) {
  const selecting = selectedIds != null;
  const tiles = accounts.map((account) => ({ key: String(account.id), account }));
  if (onAdd) {
    tiles.push({ key: 'add' });
  }
  const rows = [];
  for (let index = 0; index < tiles.length; index += 2) {
    rows.push(tiles.slice(index, index + 2));
  }
  return (
    <Animated.View entering={cardEnter} style={styles.tiles}>
      {rows.map((row) => (
        <View key={row[0].key} style={styles.tileRow}>
          {row.map((tile) =>
            tile.account ? (
              <AccountTile
                key={tile.key}
                account={tile.account}
                selecting={selecting}
                selected={selecting && selectedIds.includes(tile.account.id)}
                onPress={() => (selecting ? onToggle(tile.account) : onRename(tile.account))}
              />
            ) : (
              <AddTile key="add" onPress={onAdd} />
            ),
          )}
          {/* An odd last tile keeps its half width. */}
          {row.length === 1 ? <View style={styles.tileGap} /> : null}
        </View>
      ))}
    </Animated.View>
  );
}

/**
 *   2 selected                       (or "Tap accounts to select them")
 *   [ Merge ]  [ Delete ]
 *   Cancel
 * Merge needs two or more; Delete one or more. busy greys both out while one runs.
 */
export function SelectBar({ count, busy, onMerge, onDelete, onCancel }) {
  return (
    <Animated.View entering={cardEnter} style={[styles.selectBar, styles.tileShadow]}>
      <Text style={styles.rowTitle} accessibilityLiveRegion="polite">
        {count > 0 ? `${count} selected` : 'Tap accounts to select them'}
      </Text>
      <View style={styles.buttons}>
        <Button label="Merge" variant="secondary" onPress={onMerge} disabled={count < 2 || busy} style={styles.flex} />
        <Button label="Delete" variant="danger" onPress={onDelete} disabled={count === 0 || busy} style={styles.flex} />
      </View>
      <TextLink label="Cancel" onPress={onCancel} />
    </Animated.View>
  );
}

/**
 * Merge: which of the selected accounts to keep; the others join it.
 * accounts: the selected ones (null: closed). onPick(account) asks first, then merges.
 */
export function KeepAccountSheet({ accounts, onPick, onClose }) {
  return (
    <BottomSheet visible={accounts != null} title="Keep which one?" onClose={onClose} style={styles.sheet}>
      <Text style={styles.muted}>The others join it, with their entries.</Text>
      <ScrollView style={styles.keepList}>
        {(accounts ?? []).map((account, index) => (
          <Pressable
            key={account.id}
            accessibilityRole="button"
            accessibilityLabel={`Keep ${account.nickname}, ${accountDetail(account)}`}
            onPress={() => onPick(account)}
            style={({ pressed }) => [styles.keepRow, index > 0 && styles.divider, pressed && styles.pressed]}
          >
            <View style={[styles.smallCircle, styles.circleOnWhite]}>
              <OutlineIcon draw={ICONS.bank} color={colors.primary} size={18} />
            </View>
            <View style={styles.text}>
              <Text style={styles.rowTitle} numberOfLines={1}>
                {account.nickname}
              </Text>
              <Text style={styles.muted}>{accountDetail(account)}</Text>
            </View>
          </Pressable>
        ))}
      </ScrollView>
    </BottomSheet>
  );
}

/**
 * The rename sheet for one account (null: closed). onSave(account, name) resolves
 * true when saved (the sheet then closes; on false it stays open to try again).
 * Give it a key per account, so its box starts with that account's name.
 */
export function RenameAccountSheet({ account, onSave, onClose }) {
  const [name, setName] = useState(account?.nickname ?? '');
  const [saving, setSaving] = useState(false);
  const changed = name.trim() !== '' && name.trim() !== account?.nickname;

  async function save() {
    setSaving(true);
    try {
      if (await onSave(account, name)) {
        onClose();
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <BottomSheet visible={account != null} title="Rename account" onClose={onClose} aboveKeyboard style={styles.sheet}>
      {account ? <Text style={styles.muted}>{bankLine(account)}</Text> : null}
      <TextField
        value={name}
        onChangeText={setName}
        placeholder="e.g. Kotak Salary"
        maxLength={MAX_ACCOUNT_NAME_LENGTH}
        autoFocus
        returnKeyType="done"
        onSubmitEditing={changed && !saving ? save : undefined}
        accessibilityLabel={account?.last4 ? `Name for account ending ${account.last4}` : 'Account name'}
      />
      <Button label="Save" onPress={save} disabled={!changed} loading={saving} />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: opacity.pressed },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  text: { flex: 1, gap: 2 },
  mintCard: { gap: spacing.md },
  cardTitle: type.title,
  rowTitle: type.rowTitle,
  muted: type.muted,
  // Forest green, not grey: grey is too faint on mint.
  mintNote: { fontSize: fontSize.sm, color: colors.primary },
  circle: {
    width: ICON_CIRCLE,
    height: ICON_CIRCLE,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  circleOnMint: { backgroundColor: colors.surface },
  circleOnWhite: { backgroundColor: colors.primarySoft },
  tiles: { gap: spacing.md },
  tileRow: { flexDirection: 'row', gap: spacing.md },
  tileGap: { flex: 1 },
  // The 2 dp border is clear until the tile is picked, so picking does not move anything.
  tile: {
    flex: 1,
    gap: spacing.xs,
    padding: spacing.lg - 2,
    borderWidth: 2,
    borderColor: 'transparent',
    borderRadius: radius.card,
    backgroundColor: colors.surface,
  },
  tileSelected: { borderColor: colors.primary },
  check: {
    width: 24,
    height: 24,
    borderRadius: radius.pill,
    borderWidth: 2,
    borderColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkOn: { backgroundColor: colors.primary },
  selectBar: { gap: spacing.md, padding: spacing.lg, borderRadius: radius.card, backgroundColor: colors.surface },
  buttons: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
  keepList: { maxHeight: 320 },
  keepRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  smallCircle: { width: 32, height: 32, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  tileShadow: shadow.card,
  tileTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  addTile: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg - 1,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.primary,
    backgroundColor: 'transparent',
  },
  addText: { ...type.buttonSmall, color: colors.primary, marginTop: spacing.xs },
  sheet: { gap: spacing.md },
});
