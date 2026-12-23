// Bottom tabs. '(tabs)' groups screens without changing their URLs.

import { Tabs } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TabIcon } from '../../components/icons/TabIcon';
import { ICONS, OutlineIcon } from '../../components/icons/icons';
import { colors, fontSize, opacity, radius, shadow, size, spacing } from '../../constants/theme';
import { showNotice } from '../../utils/notify';

/** The ⓘ on the Given & Taken title bar: explains why these totals are kept apart. */
function GivenTakenInfo() {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="About money given and taken"
      hitSlop={12}
      onPress={() =>
        showNotice(
          'Money given and taken',
          'Not spending or income. Shows what people will return to you, and what you will return.',
        )
      }
      style={({ pressed }) => [styles.info, pressed && styles.pressed]}
    >
      <OutlineIcon draw={ICONS.info} size={size.iconLarge} color={colors.textMuted} />
    </Pressable>
  );
}

/**
 * tabBarIcon for a tab. React Navigation draws it twice, selected and not,
 * and fades between them: the selected one is a white icon on a green pill.
 */
function iconFor(name) {
  const Icon = ({ focused, color }) =>
    focused ? (
      <View style={styles.activePill}>
        <TabIcon name={name} color={colors.onPrimary} size={20} />
      </View>
    ) : (
      <TabIcon name={name} color={color} size={22} />
    );
  Icon.displayName = `TabIcon(${name})`;
  return Icon;
}

// The floating bar: a white rounded pill on the mint background.
const BAR_HEIGHT = 62;
const BAR_GAP = 8;

export default function TabLayout() {
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarLabelPosition: 'below-icon',
        // Small so the icons lead, and "Given & Taken" fits on narrow phones.
        tabBarLabelStyle: { fontSize: fontSize.xs, fontWeight: '600' },
        tabBarIconStyle: styles.iconSlot,
        // The bar keeps its place below the screen (not on top of it), so no list hides behind it.
        tabBarStyle: {
          height: BAR_HEIGHT + BAR_GAP * 2 + insets.bottom,
          paddingTop: BAR_GAP,
          paddingBottom: BAR_GAP + insets.bottom,
          paddingHorizontal: spacing.lg + spacing.xs,
          backgroundColor: colors.background,
          borderTopWidth: 0,
          elevation: 0,
        },
        tabBarBackground: () => <View style={[styles.barPill, { bottom: BAR_GAP + insets.bottom }]} />,
        headerStyle: { backgroundColor: colors.background },
        headerShadowVisible: false,
        headerTintColor: colors.text,
        sceneStyle: { backgroundColor: colors.background },
      }}
    >
      {/* Two separate areas: everyday expenses and income, and money given to or taken from people. */}
      <Tabs.Screen name="index" options={{ title: 'Expenses', tabBarIcon: iconFor('expenses') }} />
      <Tabs.Screen
        name="given-taken"
        options={{
          title: 'Given & Taken',
          headerRight: GivenTakenInfo,
          tabBarIcon: iconFor('givenTaken'),
        }}
      />
      <Tabs.Screen name="reports" options={{ title: 'Reports', tabBarIcon: iconFor('reports') }} />
      <Tabs.Screen name="more" options={{ title: 'More', tabBarIcon: iconFor('more') }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  info: { paddingHorizontal: spacing.lg },
  pressed: { opacity: opacity.pressed },
  iconSlot: { width: 52, height: 30 },
  activePill: {
    width: 52,
    height: 30,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
  },
  barPill: {
    position: 'absolute',
    top: BAR_GAP,
    left: spacing.md,
    right: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    ...shadow.raised,
  },
});
