// The parts of the Bank accounts screen (the "Tiles" design).
//   BankTotalCard:      the mint card: how many accounts, where they come from,
//                       and + Add account.
//   BankTiles:          the accounts as tiles, two a row, then a dashed "Add
//                       account" tile. Tap one to rename it.
//   RenameAccountSheet: the sheet that renames one account.

import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { cardEnter } from '../../constants/motion';
import { colors, fontSize, opacity, radius, shadow, size, spacing, type } from '../../constants/theme';
import { MAX_ACCOUNT_NAME_LENGTH } from '../../domain/validation';
import { plural } from '../../utils/text';
import { BottomSheet } from '../basics/BottomSheet';
import { Button } from '../basics/Button';
import { TextField } from '../basics/TextField';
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

function AccountTile({ account, onPress }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${account.nickname}, ${bankLine(account)}`}
      accessibilityHint="Opens rename"
      onPress={onPress}
      style={({ pressed }) => [styles.tile, styles.tileShadow, pressed && styles.pressed]}
    >
      <View style={styles.tileTop}>
        <BankCircle />
        <Chevron />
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
 * The accounts two a row, then the Add tile (left out while the add box is open).
 * accounts: from listAccounts. onRename(account): a tile tapped. onAdd: null hides Add.
 */
export function BankTiles({ accounts, onRename, onAdd }) {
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
              <AccountTile key={tile.key} account={tile.account} onPress={() => onRename(tile.account)} />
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
  tile: { flex: 1, gap: spacing.xs, padding: spacing.lg, borderRadius: radius.card, backgroundColor: colors.surface },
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
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.primary,
    backgroundColor: 'transparent',
  },
  addText: { ...type.buttonSmall, color: colors.primary, marginTop: spacing.xs },
  sheet: { gap: spacing.md },
});
