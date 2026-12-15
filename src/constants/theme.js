// One place for colors and sizes, so every screen looks the same.

export const colors = {
  background: '#F4F6F8',
  surface: '#FFFFFF',
  text: '#111827',
  textMuted: '#6B7280',
  border: '#E5E7EB',

  // Brand color for buttons, links and selected chips.
  primary: '#0F766E',
  primarySoft: '#E6F4F2',
  onPrimary: '#FFFFFF',
  // Brand color that stays readable on a dark background (the Undo bar).
  primaryOnDark: '#7DD3C0',

  // Money. Always use these (or the Amount component) for amounts:
  // money paid is red, money received is green, everywhere in the app.
  expense: '#C62828',
  expenseSoft: '#FDECEA',
  income: '#2E7D32',
  incomeSoft: '#E8F5E9',
  // Money given and taken: a quiet accent for its labels only. Its amounts
  // still follow the red paid / green received rule.
  people: '#4A5A9C',
  peopleSoft: '#EEF0F8',

  // Status messages (e.g. "Notification access is ON") and errors/destructive
  // actions such as delete. Not for amounts.
  success: '#15803D',
  danger: '#B91C1C',
  dangerSoft: '#FDECEC',
  warning: '#B45309',
  warningSoft: '#FEF3C7',
};

// Reports ring chart: one color per category slice, in this fixed order
// (largest first), then grey for the rest. Checked for color-blind safety
// on the white card; every slice is also named with its % next to it.
export const chartColors = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4'];
export const chartOtherColor = '#c3c2b7';

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
};

export const radius = {
  sm: 8,
  md: 12,
  // White cards on the grey background (no border).
  card: 18,
  pill: 999,
};

export const fontSize = {
  // Only for small labels next to a bigger amount (e.g. "left to receive").
  xs: 11,
  sm: 13,
  md: 15,
  lg: 17,
  xl: 22,
  xxl: 30,
};

/** Text color for an amount: red for money paid, green for money received. */
export function amountColor(direction) {
  return direction === 'credit' ? colors.income : colors.expense;
}
