// The Categories list on More > Categories & templates: "+ Add category" on
// top, then each category (A to Z) with how many entries use it. Hidden ones wait in a last line, "Hidden (1): Gifts",
// with "Show ›" to list them.

import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, fontSize, radius, spacing } from '../../constants/theme';
import { MAX_CATEGORY_NAME_LENGTH } from '../../domain/validation';
import { entriesText } from '../../domain/manageCategories';
import { Card } from '../basics/Card';
import { AddNameBox } from '../form/AddNameBox';
import { CategoryIcon } from '../icons/CategoryIcon';
import { ICONS, OutlineIcon } from '../icons/icons';

function CategoryLine({ category, first, onPress }) {
  const subtitle = entriesText(category.entries);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${category.name}, ${subtitle}. Options`}
      onPress={() => onPress(category)}
      style={({ pressed }) => [styles.row, !first && styles.divider, pressed && styles.pressed]}
    >
      <CategoryIcon categoryName={category.name} small />
      <View style={styles.rowText}>
        <Text style={styles.rowTitle}>{category.name}</Text>
        <Text style={styles.muted}>{category.isHidden ? `${subtitle} · Hidden` : subtitle}</Text>
      </View>
      <Text style={styles.chevron}>›</Text>
    </Pressable>
  );
}

/** The first line: tap it to type a new category's name right there. */
function AddCategoryLine({ onAdd }) {
  const [adding, setAdding] = useState(false);

  async function add(name) {
    await onAdd(name);
    setAdding(false);
  }

  if (adding) {
    return (
      <AddNameBox
        placeholder="New category name"
        spokenLabel="New category name"
        maxLength={MAX_CATEGORY_NAME_LENGTH}
        failText="Could not add the category."
        onAdd={add}
        onCancel={() => setAdding(false)}
        style={styles.addBox}
      />
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Add category"
      onPress={() => setAdding(true)}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <View style={styles.addIcon}>
        <OutlineIcon draw={ICONS.plus} color={colors.primary} size={14} />
      </View>
      <Text style={styles.addTitle}>Add category</Text>
    </Pressable>
  );
}

/**
 * categories: from listCategoriesToManage. onOpen(category): opens its menu.
 * onAdd(name): saves a new category, or throws with a message to show.
 */
export function CategoryManageList({ categories, onOpen, onAdd }) {
  const [showHidden, setShowHidden] = useState(false);
  const shown = categories.filter((category) => !category.isHidden);
  const hidden = categories.filter((category) => category.isHidden);

  return (
    <Card>
      <AddCategoryLine onAdd={onAdd} />
      {shown.map((category) => (
        <CategoryLine key={category.id} category={category} first={false} onPress={onOpen} />
      ))}
      {hidden.length > 0 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={showHidden ? 'Show fewer categories' : `Show ${hidden.length} hidden categories`}
          onPress={() => setShowHidden((current) => !current)}
          style={({ pressed }) => [styles.row, styles.divider, pressed && styles.pressed]}
        >
          <Text style={styles.hiddenLabel} numberOfLines={2}>
            {`Hidden (${hidden.length}): ${hidden.map((category) => category.name).join(', ')}`}
          </Text>
          <Text style={styles.link}>{showHidden ? 'Show less' : 'Show ›'}</Text>
        </Pressable>
      ) : null}
      {showHidden
        ? hidden.map((category) => (
            <CategoryLine key={category.id} category={category} first={false} onPress={onOpen} />
          ))
        : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.6 },
  muted: { fontSize: fontSize.sm, color: colors.textMuted },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { fontSize: fontSize.md, fontWeight: '600', color: colors.text },
  chevron: { fontSize: fontSize.lg, color: colors.textMuted },
  hiddenLabel: { flex: 1, fontSize: fontSize.sm, color: colors.textMuted },
  link: { fontSize: fontSize.sm, fontWeight: '600', color: colors.primary },
  addIcon: {
    width: 28,
    height: 28,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primarySoft,
  },
  addTitle: { flex: 1, fontSize: fontSize.md, fontWeight: '600', color: colors.primary },
  addBox: { paddingVertical: spacing.md },
});
