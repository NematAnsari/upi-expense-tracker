// Budgets: a monthly limit for all spending and for each spending category.
// A box is saved when you leave it; an empty box means no limit.

import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { Card } from '../components/basics/Card';
import { ErrorState, LoadingState } from '../components/basics/ScreenStates';
import { INCOME } from '../constants/categories';
import { colors, fontSize, radius, spacing } from '../constants/theme';
import { listBudgets, setBudget } from '../db/budgets';
import { listCategories } from '../db/categories';
import { findCategory, pickableCategories } from '../domain/transactionForm';
import { useFocusQuery } from '../hooks/useFocusQuery';
import { paiseToInputString, parseOptionalAmount } from '../utils/money';
import { showError } from '../utils/notify';

// The key of the all-spending row (categories use their id).
const ALL = 'all';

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

  const textOf = (row) => texts[row.key] ?? data.limits[row.key] ?? '';

  function changeText(row, text) {
    setTexts((current) => ({ ...current, [row.key]: text }));
    setErrors((current) => ({ ...current, [row.key]: null }));
  }

  // Saved when the box loses focus, so there is no Save button to forget.
  async function save(row) {
    if (texts[row.key] == null) {
      return;
    }
    const parsed = parseOptionalAmount(texts[row.key]);
    if (parsed.error) {
      setErrors((current) => ({ ...current, [row.key]: parsed.error }));
      return;
    }
    try {
      await setBudget(db, row.categoryId, parsed.paise);
      reload();
    } catch (saveError) {
      showError('Could not save the limit', saveError);
    }
  }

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
                <TextInput
                  value={textOf(row)}
                  onChangeText={(text) => changeText(row, text)}
                  onEndEditing={() => save(row)}
                  placeholder="No limit"
                  placeholderTextColor={colors.textMuted}
                  keyboardType="decimal-pad"
                  style={[styles.input, errors[row.key] && styles.inputError]}
                  accessibilityLabel={`Monthly limit for ${row.name}, in rupees`}
                />
              </View>
            </View>
            {errors[row.key] ? (
              <Text style={styles.error} accessibilityLiveRegion="polite">
                {errors[row.key]}
              </Text>
            ) : null}
          </View>
        ))}
        <Text style={styles.muted}>Each month starts fresh. Leave a box empty for no limit.</Text>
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
  input: {
    minWidth: 96,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    fontSize: fontSize.md,
    color: colors.text,
    textAlign: 'right',
  },
  inputError: { borderColor: colors.danger },
  error: { fontSize: fontSize.sm, color: colors.danger, textAlign: 'right' },
});
