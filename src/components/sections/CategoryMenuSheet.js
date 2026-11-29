// The sheet that opens when you tap a category on More > Categories & templates:
// Rename, Hide from the pickers, Merge into another category, Delete. Rename
// and the "move to" list open inside the same sheet.

import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors, fontSize, spacing } from '../../constants/theme';
import { deleteLabel, entriesText, isBuiltInCategory, usesText } from '../../domain/manageCategories';
import { MAX_CATEGORY_NAME_LENGTH } from '../../domain/validation';
import { BottomSheet } from '../basics/BottomSheet';
import { Button } from '../basics/Button';
import { MenuLine } from '../basics/MenuLine';
import { TextField } from '../basics/TextField';
import { CategoryIcon } from '../icons/CategoryIcon';
import { ICONS } from '../icons/icons';

/** A box to type the new name, with Save and Cancel. onSave(name) throws with a message to show. */
function RenameBox({ category, onSave, onCancel }) {
  const [name, setName] = useState(category.name);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  async function save() {
    if (saving) {
      return;
    }
    setSaving(true);
    try {
      await onSave(name);
    } catch (saveError) {
      setError(saveError.message || 'Could not rename the category.');
      setSaving(false);
    }
  }

  return (
    <View style={styles.box}>
      <TextField
        value={name}
        onChangeText={(text) => {
          setName(text);
          setError(null);
        }}
        maxLength={MAX_CATEGORY_NAME_LENGTH}
        autoFocus
        selectTextOnFocus
        returnKeyType="done"
        onSubmitEditing={save}
        error={error}
        accessibilityLabel="Category name"
      />
      {error ? (
        <Text style={styles.error} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
      <View style={styles.buttons}>
        <Button label="Cancel" variant="secondary" onPress={onCancel} style={styles.button} />
        <Button label="Save" onPress={save} loading={saving} style={styles.button} />
      </View>
    </View>
  );
}

/** The categories everything can be moved to. onPick(target) asks first, then moves. */
function TargetList({ targets, onPick, onCancel }) {
  return (
    <>
      <ScrollView style={styles.targets}>
        {targets.map((target, index) => (
          <Pressable
            key={target.id}
            accessibilityRole="button"
            accessibilityLabel={`Move to ${target.name}`}
            onPress={() => onPick(target)}
            style={({ pressed }) => [styles.targetRow, index > 0 && styles.divider, pressed && styles.pressed]}
          >
            <CategoryIcon categoryName={target.name} small />
            <Text style={styles.targetName}>{target.name}</Text>
          </Pressable>
        ))}
      </ScrollView>
      <Button label="Cancel" variant="secondary" onPress={onCancel} />
    </>
  );
}

/**
 * category: a row from listCategoriesToManage. targets: the categories it can
 * be moved into (shown ones, not itself). onRename(name), onSetHidden(hidden),
 * onMove(target) and onDelete() do the work; the screen asks before moving or deleting.
 */
export function CategoryMenuSheet({ category, targets, onClose, onRename, onSetHidden, onMove, onDelete }) {
  // 'menu', 'rename', or 'merge' / 'delete' (both pick where everything goes).
  const [step, setStep] = useState('menu');
  const builtIn = isBuiltInCategory(category.name);
  const used = usesText(category) !== '';

  const titles = {
    menu: `${category.name} · ${entriesText(category.entries)}`,
    rename: `Rename ${category.name}`,
    merge: `Merge ${category.name} into`,
    delete: `Move its ${usesText(category)} to`,
  };

  return (
    <BottomSheet visible title={titles[step]} onClose={onClose} aboveKeyboard={step === 'rename'} style={styles.sheet}>
      {step === 'menu' && builtIn ? (
        <Text style={styles.note}>Built-in category. The app uses it by name, so it cannot be changed.</Text>
      ) : null}
      {step === 'menu' && !builtIn ? (
        <View>
          <MenuLine icon={ICONS.pencil} label="Rename" onPress={() => setStep('rename')} />
          <MenuLine
            icon={ICONS.settled}
            label={category.isHidden ? 'Show in the pickers' : 'Hide from the pickers'}
            onPress={() => onSetHidden(!category.isHidden)}
          />
          <MenuLine icon={ICONS.people} label="Merge into another category" onPress={() => setStep('merge')} />
          <MenuLine
            icon={ICONS.plus}
            turnIcon
            danger
            label={deleteLabel(category)}
            onPress={() => (used ? setStep('delete') : onDelete())}
          />
        </View>
      ) : null}
      {step === 'rename' ? <RenameBox category={category} onSave={onRename} onCancel={() => setStep('menu')} /> : null}
      {step === 'merge' || step === 'delete' ? (
        <TargetList targets={targets} onPick={onMove} onCancel={() => setStep('menu')} />
      ) : null}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  sheet: { gap: spacing.sm, paddingBottom: spacing.xl },
  note: { fontSize: fontSize.md, color: colors.textMuted, paddingVertical: spacing.sm },
  box: { gap: spacing.sm },
  error: { fontSize: fontSize.sm, color: colors.danger },
  buttons: { flexDirection: 'row', gap: spacing.sm },
  button: { flex: 1 },
  targets: { maxHeight: 320 },
  targetRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
  targetName: { flex: 1, fontSize: fontSize.md, color: colors.text },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  pressed: { opacity: 0.6 },
});
