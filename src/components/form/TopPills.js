// The pills under the amount on the add/edit form: [Spent ▾] [UPI ▾] [Today ▾].

import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { PAYMENT_METHODS } from '../../constants/categories';
import { colors, opacity, radius, size, spacing, type } from '../../constants/theme';
import { formatDayLabel, formatShortDate, withDateFrom } from '../../utils/dates';
import { BottomSheet } from '../basics/BottomSheet';
import { ChoiceCell, IconInCircle } from '../basics/ChoiceCell';
import { openPicker } from './DatePill';
import { Chevron, ICONS, METHOD_ICONS, OutlineIcon } from '../icons/icons';
import { TYPE_ICONS, TypeRow } from './TypeRow';

/** "Today", "Yesterday" or "3 Dec". */
function dayText(ms) {
  const label = formatDayLabel(ms);
  return label === 'Today' || label === 'Yesterday' ? label : formatShortDate(ms);
}

/** A pale pill: optional icon, a word, and a small ▾ when it can be tapped. */
function Pill({ draw, text, spokenLabel, onPress }) {
  const content = (
    <>
      {draw ? <OutlineIcon draw={draw} color={colors.primary} size={size.iconSmall} /> : null}
      <Text style={styles.pillText} numberOfLines={2}>
        {text}
      </Text>
      {onPress ? <Chevron direction="down" small /> : null}
    </>
  );
  if (!onPress) {
    return (
      <View style={styles.pill} accessible accessibilityLabel={spokenLabel}>
        {content}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={spokenLabel}
      onPress={onPress}
      style={({ pressed }) => [styles.pill, pressed && styles.pressed]}
    >
      {content}
    </Pressable>
  );
}

/**
 * The row of pills under the amount: [Spent ▾] [UPI ▾] [Today ▾].
 * Type: typeText is shown; tapping opens a sheet with typeGroups (from typeGroupsFor;
 * empty means the type cannot change, so the pill is plain text). typeValue: the
 * selected ACTIVITIES key; onType(key).
 * Payment mode: method (null: no pill, for an item taken at a shop), onMethod(method). Date: occurredAt (ms), onDate(ms); future
 * days cannot be picked, the time is kept (it is changed in More details).
 */
export function TopPills({ typeText, typeGroups, typeValue, onType, method, onMethod, occurredAt, onDate }) {
  // Which sheet is open: 'type', 'method' or null.
  const [sheet, setSheet] = useState(null);
  const canChangeType = typeGroups.length > 0;
  const day = dayText(occurredAt);

  function pickDate() {
    openPicker({ value: new Date(occurredAt), mode: 'date', maximumDate: new Date() }, (picked) =>
      onDate(withDateFrom(new Date(occurredAt), picked).getTime()),
    );
  }

  function choose(apply, value) {
    apply(value);
    setSheet(null);
  }

  return (
    <View style={styles.row}>
      <Pill
        text={typeText}
        spokenLabel={canChangeType ? `Type: ${typeText}. Change` : typeText}
        onPress={canChangeType ? () => setSheet('type') : null}
      />
      {method != null ? (
        <Pill
          draw={METHOD_ICONS[method] ?? ICONS.more}
          text={method}
          spokenLabel={`Payment mode: ${method}. Change`}
          onPress={() => setSheet('method')}
        />
      ) : null}
      <Pill draw={ICONS.date} text={day} spokenLabel={`Date: ${day}. Change`} onPress={pickDate} />

      <BottomSheet visible={sheet === 'type'} title="Type" onClose={() => setSheet(null)}>
        {typeGroups.map((group) => (
          <View key={group.title} style={styles.group}>
            <Text style={styles.groupTitle}>{group.title}</Text>
            {group.choices.map((choice) => (
              <TypeRow
                key={choice.value}
                icon={TYPE_ICONS[choice.value]}
                label={choice.label}
                hint={choice.hint}
                selected={choice.value === typeValue}
                onPress={() => choose(onType, choice.value)}
              />
            ))}
          </View>
        ))}
      </BottomSheet>

      <BottomSheet visible={sheet === 'method'} title="Payment mode" onClose={() => setSheet(null)}>
        <View style={styles.methods}>
          {PAYMENT_METHODS.map((choice) => {
            const selected = choice === method;
            return (
              <ChoiceCell key={choice} label={choice} selected={selected} onPress={() => choose(onMethod, choice)}>
                <IconInCircle draw={METHOD_ICONS[choice]} color={selected ? colors.primary : colors.textMuted} />
              </ChoiceCell>
            );
          })}
        </View>
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: opacity.pressed },
  // Tight enough that all three pills fit on one line of a small phone.
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: size.chip,
    maxWidth: '100%',
    paddingHorizontal: 10,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    // Pale mint, as the pills sit inside the white amount card.
    backgroundColor: colors.background,
  },
  pillText: { ...type.buttonSmall, color: colors.text, flexShrink: 1 },
  group: { gap: spacing.xs },
  groupTitle: { ...type.sectionLabel, textTransform: 'uppercase', letterSpacing: 0.5, paddingHorizontal: spacing.sm },
  methods: { flexDirection: 'row', justifyContent: 'space-around' },
});
