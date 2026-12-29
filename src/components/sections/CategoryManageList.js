// The Categories list on More > Categories (the "Mint rows" design):
//   (≡) 14 categories · 2 hidden                    ← mint card
//       Tap one to rename, hide, merge or delete it. Hidden ones stay on their entries.
//       [ + Add category ]     (a box to type the name opens under the card)
//   One white card with each category A to Z and how many entries use it,
//   then "Hidden · not in the pickers" with the hidden ones in their own card.

import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { cardEnter } from '../../constants/motion';
import { colors, fontSize, opacity, radius, shadow, size, spacing, type } from '../../constants/theme';
import { MAX_CATEGORY_NAME_LENGTH } from '../../domain/validation';
import { entriesText } from '../../domain/manageCategories';
import { plural } from '../../utils/text';
import { Button } from '../basics/Button';
import { AddNameBox } from '../form/AddNameBox';
import { CategoryIcon } from '../icons/CategoryIcon';
import { Chevron, ICONS, OutlineIcon } from '../icons/icons';
import { MINT_CARD } from './HeroCard';

function CategoryLine({ category, first, onPress }) {
  const subtitle = entriesText(category.entries);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${category.name}, ${subtitle}${category.isHidden ? ', hidden' : ''}. Options`}
      onPress={() => onPress(category)}
      style={({ pressed }) => [styles.row, !first && styles.divider, pressed && styles.pressed]}
    >
      <CategoryIcon categoryName={category.name} />
      <View style={styles.rowText}>
        <Text style={styles.rowTitle} numberOfLines={1}>
          {category.name}
        </Text>
        <Text style={styles.muted}>{subtitle}</Text>
      </View>
      <Chevron />
    </Pressable>
  );
}

/** One white card of category rows. */
function CategoryCard({ categories, onOpen }) {
  return (
    <Animated.View entering={cardEnter} style={styles.card}>
      {categories.map((category, index) => (
        <CategoryLine key={category.id} category={category} first={index === 0} onPress={onOpen} />
      ))}
    </Animated.View>
  );
}

/**
 * categories: from listCategoriesToManage (A to Z). onOpen(category): opens its menu.
 * onAdd(name): saves a new category, or throws with a message to show.
 */
export function CategoryManageList({ categories, onOpen, onAdd }) {
  const [adding, setAdding] = useState(false);
  const shown = categories.filter((category) => !category.isHidden);
  const hidden = categories.filter((category) => category.isHidden);
  const counts =
    hidden.length > 0
      ? `${plural(shown.length, 'category', 'categories')} · ${hidden.length} hidden`
      : plural(shown.length, 'category', 'categories');

  async function add(name) {
    await onAdd(name);
    setAdding(false);
  }

  return (
    <>
      <Animated.View entering={cardEnter} style={[MINT_CARD, styles.mintCard]}>
        <View style={styles.mintTop}>
          <View style={styles.whiteCircle}>
            <OutlineIcon draw={ICONS.reference} color={colors.primary} size={size.iconLarge} />
          </View>
          <View style={styles.rowText}>
            <Text style={styles.cardTitle} accessibilityRole="header">
              {counts}
            </Text>
            <Text style={styles.mintNote}>
              Tap one to rename, hide, merge or delete it. Hidden ones stay on their entries.
            </Text>
          </View>
        </View>
        {/* The button hides while the box to type a name is open. */}
        {adding ? null : <Button label="+ Add category" onPress={() => setAdding(true)} />}
      </Animated.View>

      {adding ? (
        <AddNameBox
          placeholder="New category name"
          spokenLabel="New category name"
          maxLength={MAX_CATEGORY_NAME_LENGTH}
          failText="Could not add the category."
          onAdd={add}
          onCancel={() => setAdding(false)}
        />
      ) : null}

      {shown.length > 0 ? <CategoryCard categories={shown} onOpen={onOpen} /> : null}

      {hidden.length > 0 ? (
        <View style={styles.hiddenGroup}>
          <Text style={styles.sectionLabel}>Hidden · not in the pickers</Text>
          <CategoryCard categories={hidden} onOpen={onOpen} />
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: opacity.pressed },
  muted: type.muted,
  sectionLabel: { ...type.sectionLabel, paddingHorizontal: spacing.xs },
  cardTitle: type.title,
  // Forest green, not grey: grey is too faint on mint.
  mintNote: { fontSize: fontSize.sm, color: colors.primary },
  mintCard: { gap: spacing.md },
  mintTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  whiteCircle: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  card: { backgroundColor: colors.surface, borderRadius: radius.card, paddingHorizontal: spacing.lg, ...shadow.card },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
  rowText: { flex: 1, gap: 2 },
  rowTitle: type.rowTitle,
  hiddenGroup: { gap: spacing.sm },
});
