// The category on the full Review card, as a dropdown:
//   (🛒) Shopping                                ▾
// Tap it to open every category under it with its full name, in the order of
// orderCategories (the one picked when the card opened first, then the recently
// used, Income last for money paid), the picked one mint with a ✓, and
// "+ New category" last (saved, then picked). Picking one closes the list.
// With no category picked yet it starts open.

import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors, fontSize, opacity, radius, shadow, size, spacing, type } from '../../constants/theme';
import { orderCategories } from '../../domain/categoryOrder';
import { MAX_CATEGORY_NAME_LENGTH } from '../../domain/validation';
import { AddNameBox } from '../form/AddNameBox';
import { CategoryIcon } from '../icons/CategoryIcon';
import { Chevron, ICONS, OutlineIcon } from '../icons/icons';

/** One line of the list: (icon) Full name ✓. The picked one is mint. */
function CategoryLine({ category, selected, onPress }) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={category.name}
      onPress={onPress}
      style={({ pressed }) => [styles.line, selected && styles.lineOn, pressed && styles.pressed]}
    >
      <CategoryIcon categoryName={category.name} small color={selected ? colors.primary : colors.textMuted} />
      <Text style={[styles.lineName, selected && styles.lineNameOn]} numberOfLines={1}>
        {category.name}
      </Text>
      {selected ? <OutlineIcon draw={ICONS.tick} color={colors.primary} size={size.icon} strokeWidth={2.4} /> : null}
    </Pressable>
  );
}

/**
 * categories: the ones you can pick. direction: of the payment (Income goes
 * last for money paid). onCreate(name) saves a category and returns it, or
 * throws with a message.
 */
export function CategoryDropdown({ categories, selectedId, onSelect, onCreate, direction }) {
  const [open, setOpen] = useState(selectedId == null);
  const [addingNew, setAddingNew] = useState(false);
  // Ordered by what was picked when the card opened, so the list does not jump around.
  const [firstPick] = useState(selectedId);
  const ordered = orderCategories(categories, { pickedId: firstPick, direction });
  const picked = categories.find((category) => category.id === selectedId) ?? null;

  function pick(id) {
    onSelect(id);
    setOpen(false);
  }

  async function addCategory(name) {
    const category = await onCreate(name);
    onSelect(category.id);
    setAddingNew(false);
  }

  return (
    <View style={styles.container}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`Category: ${picked?.name ?? 'none'}`}
        onPress={() => setOpen(!open)}
        style={({ pressed }) => [styles.field, open && styles.fieldOpen, pressed && styles.pressed]}
      >
        <CategoryIcon categoryName={picked?.name} small color={picked ? colors.primary : colors.textMuted} />
        <Text style={[styles.fieldText, !picked && styles.none]} numberOfLines={1}>
          {picked?.name ?? 'Choose a category'}
        </Text>
        <Chevron direction={open ? 'up' : 'down'} color={colors.primary} />
      </Pressable>

      {open ? (
        <View style={styles.panel}>
          {/* Scrolls inside the card's sheet (Android needs nested scrolling switched on). */}
          <ScrollView nestedScrollEnabled style={styles.scroll} keyboardShouldPersistTaps="handled">
            {ordered.map((category) => (
              <CategoryLine
                key={category.id}
                category={category}
                selected={category.id === selectedId}
                onPress={() => pick(category.id)}
              />
            ))}
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setOpen(false);
                setAddingNew(true);
              }}
              style={({ pressed }) => [styles.line, pressed && styles.pressed]}
            >
              <View style={styles.newCircle}>
                <OutlineIcon draw={ICONS.plus} color={colors.primary} size={14} />
              </View>
              <Text style={[styles.lineName, styles.newText]}>New category</Text>
            </Pressable>
          </ScrollView>
        </View>
      ) : null}

      {addingNew ? (
        <AddNameBox
          placeholder="New category name"
          spokenLabel="New category name"
          maxLength={MAX_CATEGORY_NAME_LENGTH}
          failText="Could not add the category."
          onAdd={addCategory}
          onCancel={() => setAddingNew(false)}
          style={styles.container}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.sm },
  pressed: { opacity: opacity.pressed },
  none: { color: colors.textMuted },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: size.field + 4,
    paddingHorizontal: spacing.md,
    borderRadius: radius.field,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  fieldOpen: { borderColor: colors.primary, borderWidth: 1.5 },
  fieldText: { ...type.rowTitle, flex: 1 },
  panel: {
    borderRadius: radius.field,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    ...shadow.raised,
  },
  scroll: { maxHeight: 288, padding: spacing.xs },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 48,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
  },
  lineOn: { backgroundColor: colors.primarySoft },
  lineName: { flex: 1, fontSize: fontSize.md, color: colors.text },
  lineNameOn: { fontWeight: '700', color: colors.primary },
  newCircle: {
    width: 30,
    height: 30,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.primary,
  },
  newText: { color: colors.primary, fontWeight: '600' },
});
