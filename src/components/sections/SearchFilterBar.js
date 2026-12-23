import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, opacity, radius, size, spacing, type } from '../../constants/theme';
import { TextField } from '../basics/TextField';
import { ICONS, OutlineIcon } from '../icons/icons';

// Below this many items the list fits on a screen, so no search box is shown.
const SEARCH_FROM = 6;

/** The "Filters" button that opens the Filters sheet; green with a count while filters are on. */
export function FilterButton({ count = 0, onPress }) {
  const on = count > 0;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={on ? `Filters, ${count} on` : 'Filters'}
      onPress={onPress}
      style={({ pressed }) => [styles.button, on && styles.buttonOn, pressed && styles.pressed]}
    >
      <OutlineIcon draw={ICONS.filter} color={on ? colors.primary : colors.textMuted} />
      <Text style={[styles.buttonText, on && styles.buttonTextOn]}>{on ? `Filters (${count})` : 'Filters'}</Text>
    </Pressable>
  );
}

/**
 * Search box on the left, Filters button on the right (alone when the list is short).
 * itemCount: how many items the search would go through.
 */
export function SearchFilterBar({ itemCount, search, onSearch, placeholder, filterCount, onOpenFilters }) {
  // Stays while it has text, so a search you typed can always be seen and cleared.
  const showSearch = itemCount >= SEARCH_FROM || Boolean(search.trim());
  return (
    <View style={styles.line}>
      {showSearch ? (
        <TextField
          value={search}
          onChangeText={onSearch}
          placeholder={placeholder}
          returnKeyType="search"
          autoCorrect={false}
          accessibilityLabel={placeholder}
          style={styles.search}
        />
      ) : null}
      <FilterButton count={filterCount} onPress={onOpenFilters} />
    </View>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: opacity.pressed },
  line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: spacing.sm },
  search: { flex: 1 },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: size.controlSmall,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  buttonOn: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  buttonText: { ...type.buttonSmall, color: colors.text },
  buttonTextOn: { color: colors.primary },
});
