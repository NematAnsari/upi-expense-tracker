// The sheet that opens when you tap a template on More > Categories & templates:
// Rename, Change amount, Change category, Delete. Each change opens inside the sheet.

import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, fontSize, spacing } from '../../constants/theme';
import { MAX_TEMPLATE_NAME_LENGTH } from '../../domain/validation';
import { paiseToInputString, parseOptionalAmount } from '../../utils/money';
import { showError } from '../../utils/notify';
import { BottomSheet } from '../basics/BottomSheet';
import { Button } from '../basics/Button';
import { MenuLine } from '../basics/MenuLine';
import { TextField } from '../basics/TextField';
import { CategoryIconRow } from '../form/CategoryIconRow';
import { ICONS } from '../icons/icons';

/** One box with Save and Cancel. onSave(text) throws with a message to show. */
function EditBox({ startText, hint, spokenLabel, maxLength, keyboardType, onSave, onCancel }) {
  const [text, setText] = useState(startText);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  async function save() {
    if (saving) {
      return;
    }
    setSaving(true);
    try {
      await onSave(text);
    } catch (saveError) {
      setError(saveError.message || 'Could not save the template.');
      setSaving(false);
    }
  }

  return (
    <View style={styles.box}>
      <TextField
        value={text}
        onChangeText={(value) => {
          setText(value);
          setError(null);
        }}
        maxLength={maxLength}
        keyboardType={keyboardType}
        autoFocus
        selectTextOnFocus
        returnKeyType="done"
        onSubmitEditing={save}
        error={error}
        accessibilityLabel={spokenLabel}
      />
      {error ? (
        <Text style={styles.error} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : hint ? (
        <Text style={styles.hint}>{hint}</Text>
      ) : null}
      <View style={styles.buttons}>
        <Button label="Cancel" variant="secondary" onPress={onCancel} style={styles.button} />
        <Button label="Save" onPress={save} loading={saving} style={styles.button} />
      </View>
    </View>
  );
}

/**
 * template: a row from listTemplates. categories: the ones to pick from.
 * onSave(changes) saves { name, amountPaise, categoryId } changes and throws with
 * a message when refused. onDelete() asks first. onCreateCategory(name) is "+ New".
 */
export function TemplateMenuSheet({ template, categories, onClose, onSave, onDelete, onCreateCategory }) {
  // 'menu', 'rename', 'amount' or 'category'.
  const [step, setStep] = useState('menu');
  const backToMenu = () => setStep('menu');

  async function saveAmount(text) {
    const parsed = parseOptionalAmount(text);
    if (parsed.error) {
      throw new Error(parsed.error);
    }
    await onSave({ amountPaise: parsed.paise });
  }

  // Saved as soon as one is tapped; a refusal shows as a message.
  function saveCategory(categoryId) {
    onSave({ categoryId }).catch((error) => showError('Could not change the category', error));
  }

  const titles = {
    menu: template.name,
    rename: `Rename ${template.name}`,
    amount: 'Change amount',
    category: 'Change category',
  };

  return (
    <BottomSheet
      visible
      title={titles[step]}
      onClose={onClose}
      aboveKeyboard={step === 'rename' || step === 'amount'}
      style={styles.sheet}
    >
      {step === 'menu' ? (
        <View>
          <MenuLine icon={ICONS.pencil} label="Rename" onPress={() => setStep('rename')} />
          <MenuLine icon={ICONS.reference} label="Change amount" onPress={() => setStep('amount')} />
          <MenuLine icon={ICONS.filter} label="Change category" onPress={() => setStep('category')} />
          <MenuLine icon={ICONS.plus} turnIcon danger label="Delete" onPress={onDelete} />
        </View>
      ) : null}
      {step === 'rename' ? (
        <EditBox
          startText={template.name}
          spokenLabel="Template name"
          maxLength={MAX_TEMPLATE_NAME_LENGTH}
          onSave={(name) => onSave({ name })}
          onCancel={backToMenu}
        />
      ) : null}
      {step === 'amount' ? (
        <EditBox
          startText={template.amountPaise != null ? paiseToInputString(template.amountPaise) : ''}
          hint="Leave it empty to type the amount each time."
          spokenLabel="Amount in rupees"
          keyboardType="decimal-pad"
          onSave={saveAmount}
          onCancel={backToMenu}
        />
      ) : null}
      {step === 'category' ? (
        <View style={styles.box}>
          <CategoryIconRow
            categories={categories}
            selectedId={template.categoryId}
            onSelect={saveCategory}
            onCreate={onCreateCategory}
          />
          <Button label="Cancel" variant="secondary" onPress={backToMenu} />
        </View>
      ) : null}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  sheet: { gap: spacing.sm, paddingBottom: spacing.xl },
  box: { gap: spacing.sm },
  error: { fontSize: fontSize.sm, color: colors.danger },
  hint: { fontSize: fontSize.sm, color: colors.textMuted },
  buttons: { flexDirection: 'row', gap: spacing.sm },
  button: { flex: 1 },
});
