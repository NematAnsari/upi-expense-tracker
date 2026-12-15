// Budgets: a monthly limit for all spending and for each spending category.
// A box is saved when you leave it, tap Done, or leave the screen; an empty box
// (or 0) means no limit.

import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { Card } from '../components/basics/Card';
import { ErrorState, LoadingState } from '../components/basics/ScreenStates';
import { TextField } from '../components/basics/TextField';
import { INCOME } from '../constants/categories';
import { colors, fontSize, spacing } from '../constants/theme';
import { listBudgets, setBudget } from '../db/budgets';
import { listCategories } from '../db/categories';
import { parseLimit } from '../domain/budgets';
import { findCategory, pickableCategories } from '../domain/transactionForm';
import { useFocusQuery } from '../hooks/useFocusQuery';
import { paiseToInputString } from '../utils/money';
import { showError } from '../utils/notify';

// The key of the all-spending row (categories use their id).
const ALL = 'all';

// How long "Saved" shows under a box after its limit is saved.
const SAVED_NOTE_MS = 2000;

export default function BudgetsScreen() {
  const db = useSQLiteContext();
  const loader = useCallback(async () => {
    const [categories, budgets] = await Promise.all([listCategories(db), listBudgets(db)]);
    // Spending categories only: Income is money in, and Loans is never picked by hand.
    const income = findCategory(categories, INCOME);
    const limits = {};
    for (const budget of budgets) {
      limits[budget.categoryId ?? ALL] = paiseToInputString(budget.limitPaise);
    }
    return {
      rows: [
        { key: ALL, categoryId: null, name: 'All spending' },
        // A hidden category with a limit still shows, so the limit can be cleared.
        ...pickableCategories(
          categories,
          budgets.map((budget) => budget.categoryId),
        )
          .filter((category) => category !== income)
          .map((category) => ({ key: String(category.id), categoryId: category.id, name: category.name })),
      ],
      limits,
    };
  }, [db]);
  const { data, error, reload } = useFocusQuery(loader);
  // What is typed in each box, before and after saving; the saved limit shows until then.
  const [texts, setTexts] = useState({});
  const [errors, setErrors] = useState({});
  // The box that was just saved, for a short "Saved" under it.
  const [savedKey, setSavedKey] = useState(null);
  const savedTimer = useRef(null);
  useEffect(() => () => clearTimeout(savedTimer.current), []);
  // The same typed text without waiting for a render, and what was last saved for each
  // box, so leaving the screen can save what is still unsaved (and nothing twice).
  const typed = useRef({});
  const saved = useRef({});
  const rows = useRef([]);
  useEffect(() => {
    rows.current = data?.rows ?? [];
  }, [data]);

  const textOf = (row) => texts[row.key] ?? data.limits[row.key] ?? '';

  function changeText(row, text) {
    typed.current[row.key] = text;
    setTexts((current) => ({ ...current, [row.key]: text }));
    setErrors((current) => ({ ...current, [row.key]: null }));
  }

  // Saved when the box loses focus, on Done, or when leaving the screen, so there is
  // no Save button to forget. On Android, hiding the keyboard with Back does not
  // leave the box, so leaving the screen also saves.
  const save = useCallback(
    async (row) => {
      const text = typed.current[row.key];
      if (text == null || saved.current[row.key] === text) {
        return;
      }
      const parsed = parseLimit(text);
      if (parsed.error) {
        setErrors((current) => ({ ...current, [row.key]: parsed.error }));
        return;
      }
      // Marked saved before waiting, so Done and leaving the box (both fire) save once.
      const previous = saved.current[row.key];
      saved.current[row.key] = text;
      try {
        await setBudget(db, row.categoryId, parsed.paise);
        setSavedKey(row.key);
        clearTimeout(savedTimer.current);
        savedTimer.current = setTimeout(() => setSavedKey(null), SAVED_NOTE_MS);
        reload();
      } catch (saveError) {
        saved.current[row.key] = previous;
        showError('Could not save the limit', saveError);
      }
    },
    [db, reload],
  );

  useFocusEffect(
    useCallback(
      () => () => {
        for (const row of rows.current) {
          save(row);
        }
      },
      [save],
    ),
  );

  if (error) {
    return <ErrorState onRetry={reload} />;
  }
  if (!data) {
    return <LoadingState />;
  }

  return (
    <KeyboardAwareScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      bottomOffset={spacing.xl}
    >
      <Card>
        {data.rows.map((row, index) => (
          <View key={row.key} style={[styles.setupBlock, index > 0 && styles.divider]}>
            <View style={styles.setupRow}>
              <Text style={styles.lineTitle}>{row.name}</Text>
              <View style={styles.setupInput}>
                <Text style={styles.muted}>₹</Text>
                <TextField
                  value={textOf(row)}
                  onChangeText={(text) => changeText(row, text)}
                  onEndEditing={() => save(row)}
                  onSubmitEditing={() => save(row)}
                  returnKeyType="done"
                  placeholder="No limit"
                  keyboardType="decimal-pad"
                  error={Boolean(errors[row.key])}
                  style={styles.input}
                  accessibilityLabel={`Monthly limit for ${row.name}, in rupees`}
                />
              </View>
            </View>
            {errors[row.key] ? (
              <Text style={styles.error} accessibilityLiveRegion="polite">
                {errors[row.key]}
              </Text>
            ) : savedKey === row.key ? (
              <Text style={styles.savedNote} accessibilityLiveRegion="polite">
                Saved
              </Text>
            ) : null}
          </View>
        ))}
        <Text style={styles.muted}>Each month starts fresh. Leave a box empty (or 0) for no limit.</Text>
      </Card>
    </KeyboardAwareScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingBottom: spacing.xl },
  muted: { fontSize: fontSize.sm, color: colors.textMuted },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  lineTitle: { fontSize: fontSize.md, fontWeight: '600', color: colors.text, flexShrink: 1 },
  setupBlock: { paddingVertical: spacing.sm, gap: spacing.xs },
  setupRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  setupInput: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  // Compact, right-aligned, still tall enough to tap.
  input: { minWidth: 96, minHeight: 44, paddingHorizontal: spacing.sm, textAlign: 'right' },
  error: { fontSize: fontSize.sm, color: colors.danger, textAlign: 'right' },
  savedNote: { fontSize: fontSize.sm, color: colors.textMuted, textAlign: 'right' },
});
