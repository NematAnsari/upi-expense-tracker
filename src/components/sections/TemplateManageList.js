// The Templates list on More > Categories & templates: each template with its
// category and amount ("Amount typed each time" when it has none).

import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, fontSize, spacing } from '../../constants/theme';
import { formatINR } from '../../utils/money';
import { Card } from '../basics/Card';
import { CategoryIcon } from '../icons/CategoryIcon';

/** "Food & Dining · ₹15.00", or "Travel · Amount typed each time". */
export function templateDetails(template) {
  const amount = template.amountPaise != null ? formatINR(template.amountPaise) : 'Amount typed each time';
  return `${template.categoryName} · ${amount}`;
}

/** templates: from listTemplates. onOpen(template): opens its menu. */
export function TemplateManageList({ templates, onOpen }) {
  return (
    <Card>
      {templates.map((template, index) => (
        <Pressable
          key={template.id}
          accessibilityRole="button"
          accessibilityLabel={`${template.name}, ${templateDetails(template)}. Options`}
          onPress={() => onOpen(template)}
          style={({ pressed }) => [styles.row, index > 0 && styles.divider, pressed && styles.pressed]}
        >
          <CategoryIcon categoryName={template.categoryName} small />
          <View style={styles.rowText}>
            <Text style={styles.rowTitle}>{template.name}</Text>
            <Text style={styles.muted}>{templateDetails(template)}</Text>
          </View>
          <Text style={styles.chevron}>›</Text>
        </Pressable>
      ))}
      <Text style={styles.footnote}>
        {templates.length > 0
          ? 'Tap a template to rename it, change its amount or category, or delete it.'
          : 'No templates yet. On Add Expense, tap "Save as template" to keep one here.'}
      </Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.6 },
  muted: { fontSize: fontSize.sm, color: colors.textMuted },
  footnote: { fontSize: fontSize.sm, color: colors.textMuted, textAlign: 'center', marginTop: spacing.sm },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { fontSize: fontSize.md, fontWeight: '600', color: colors.text },
  chevron: { fontSize: fontSize.lg, color: colors.textMuted },
});
