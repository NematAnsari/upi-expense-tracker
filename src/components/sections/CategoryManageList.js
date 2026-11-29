// The Categories list on More > Categories & templates: each category with
// how many entries use it. Hidden ones wait in a last line, "Hidden (1): Gifts",
// with "Show ›" to list them.

import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, fontSize, spacing } from '../../constants/theme';
import { entriesText } from '../../domain/manageCategories';
import { Card } from '../basics/Card';
import { CategoryIcon } from '../icons/CategoryIcon';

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

/** categories: from listCategoriesToManage. onOpen(category): opens its menu. */
export function CategoryManageList({ categories, onOpen }) {
  const [showHidden, setShowHidden] = useState(false);
  const shown = categories.filter((category) => !category.isHidden);
  const hidden = categories.filter((category) => category.isHidden);

  return (
    <Card>
      {shown.map((category, index) => (
        <CategoryLine key={category.id} category={category} first={index === 0} onPress={onOpen} />
      ))}
      {hidden.length > 0 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={showHidden ? 'Show fewer categories' : `Show ${hidden.length} hidden categories`}
          onPress={() => setShowHidden((current) => !current)}
          style={({ pressed }) => [styles.row, shown.length > 0 && styles.divider, pressed && styles.pressed]}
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
  chevron: { fontSize: 22, color: colors.textMuted },
  hiddenLabel: { flex: 1, fontSize: fontSize.sm, color: colors.textMuted },
  link: { fontSize: fontSize.sm, fontWeight: '600', color: colors.primary },
});
