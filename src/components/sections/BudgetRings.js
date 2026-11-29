// The Expenses tab's budget rings: one small ring per limit, swipe for more.

import { Pressable, StyleSheet, Text } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { colors, fontSize, radius, spacing } from '../../constants/theme';
import { budgetColor, budgetLeftText, budgetShare } from '../../domain/budgets';
import { SideScrollRow } from '../basics/SideScrollRow';

const RADIUS = 22;
const LENGTH = 2 * Math.PI * RADIUS;

/** A grey track with the used share drawn over it, from the top, clockwise. */
function Ring({ spentPaise, limitPaise }) {
  const share = budgetShare(spentPaise, limitPaise);
  return (
    <Svg width={56} height={56} viewBox="0 0 56 56" accessible={false}>
      <Circle cx={28} cy={28} r={RADIUS} stroke={colors.border} strokeWidth={6} fill="none" />
      {/* Nothing spent draws no arc (a round cap alone would show a dot). */}
      {share > 0 ? (
        <Circle
          cx={28}
          cy={28}
          r={RADIUS}
          stroke={budgetColor(spentPaise, limitPaise)}
          strokeWidth={6}
          fill="none"
          strokeDasharray={`${share * LENGTH} ${LENGTH}`}
          strokeLinecap="round"
          transform="rotate(-90 28 28)"
        />
      ) : null}
    </Svg>
  );
}

/**
 * rings: from budgetRings() in domain/budgets.js ("All" first).
 * onOpen(ring): opens what was spent (History for the month or the category).
 */
export function BudgetRings({ rings, onOpen }) {
  return (
    <SideScrollRow>
      {rings.map((ring) => {
        const left = budgetLeftText(ring.spentPaise, ring.limitPaise);
        return (
          <Pressable
            key={ring.key}
            accessibilityRole="button"
            accessibilityLabel={`${ring.name === 'All' ? 'All spending' : ring.name}: ${left}. Show entries`}
            onPress={() => onOpen(ring)}
            style={({ pressed }) => [styles.ringCard, pressed && styles.pressed]}
          >
            <Ring spentPaise={ring.spentPaise} limitPaise={ring.limitPaise} />
            <Text style={styles.ringName} numberOfLines={1}>
              {ring.name}
            </Text>
            <Text style={[styles.ringLeft, { color: budgetColor(ring.spentPaise, ring.limitPaise) }]} numberOfLines={1}>
              {left}
            </Text>
          </Pressable>
        );
      })}
    </SideScrollRow>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.6 },
  ringCard: {
    width: 104,
    alignItems: 'center',
    gap: 4,
    padding: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  ringName: { fontSize: fontSize.sm, fontWeight: '600', color: colors.text },
  ringLeft: { fontSize: fontSize.xs, fontWeight: '700' },
});
