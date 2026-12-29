// One place for colors and sizes, so every screen looks the same.

export const colors = {
  // Pale mint screen behind white cards; also the fill of small icon circles.
  background: '#EEF3EE',
  surface: '#FFFFFF',
  text: '#14211A',
  // Captions and hints: 4.86:1 on the mint background, 4.65:1 on primarySoft (4.5:1 is the minimum for small text).
  textMuted: '#5E6D63',
  border: '#DCE5DD',

  // Brand color (forest green) for buttons, links and selections.
  primary: '#1E6B3A',
  primarySoft: '#E3F0E5',
  onPrimary: '#FFFFFF',
  // Brand color that stays readable on a dark background (the Undo bar).
  primaryOnDark: '#8FD4A4',
  // Near-black green for the Undo bar (and a detail in the drawings); its text is onPrimary.
  dark: '#16241B',
  // Dim layer behind pop-up sheets and dialogs.
  backdrop: 'rgba(22, 36, 27, 0.4)',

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
  // Text boxes and boxes that look like one.
  field: 14,
  // White cards on the mint background (no border).
  card: 20,
  pill: 999,
};

// The scrolling content of a screen made of sections: page margin, space
// between sections and room at the end. Lists built row by row set their own.
export const layout = {
  screen: { padding: spacing.lg, gap: spacing.lg, paddingBottom: spacing.xl },
};

// Very soft shadow under white cards and floating bars. Needs Android 9 or
// newer; older phones show the card flat.
export const shadow = {
  card: { boxShadow: '0px 2px 12px rgba(22, 36, 27, 0.06)' },
  raised: { boxShadow: '0px 4px 18px rgba(22, 36, 27, 0.10)' },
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

// Text styles by role, so the same kind of text looks the same on every screen.
// Spread one into a style, then add layout only: { ...type.muted, textAlign: 'center' }.
// Weights: 700 for titles and section labels, 600 for row titles and buttons.
export const type = {
  // Sheet, dialog and card titles.
  title: { fontSize: fontSize.lg, fontWeight: '700', color: colors.text },
  // Small bold grey label above a group ("Payment", "Sort by").
  sectionLabel: { fontSize: fontSize.sm, fontWeight: '700', color: colors.textMuted },
  // The main line of a row or a tile.
  rowTitle: { fontSize: fontSize.md, fontWeight: '600', color: colors.text },
  body: { fontSize: fontSize.md, color: colors.text },
  // Second lines, notes and helper text.
  muted: { fontSize: fontSize.sm, color: colors.textMuted },
  // A centered grey tip, like "Includes ₹1,500 from shops."
  hint: { fontSize: fontSize.sm, color: colors.textMuted, textAlign: 'center' },
  // The smallest grey text, next to a bigger amount.
  caption: { fontSize: fontSize.xs, color: colors.textMuted },
  // Why a field or an action did not work.
  error: { fontSize: fontSize.sm, color: colors.danger },
  // Words on a button; the button sets the color.
  button: { fontSize: fontSize.md, fontWeight: '600' },
  buttonSmall: { fontSize: fontSize.sm, fontWeight: '600' },
};

// How see-through something is while pressed or when it can't be used.
export const opacity = {
  // Rows, links, chips and icons.
  pressed: 0.6,
  // Filled buttons: a lighter fade, so the color stays.
  pressedFilled: 0.85,
  disabled: 0.5,
};

// Heights and widths shared by controls.
export const size = {
  // Buttons.
  control: 46,
  // Smaller buttons inside a card and in-screen tabs.
  controlSmall: 40,
  // Text boxes and boxes that look like one.
  field: 48,
  // Chips and small pills.
  chip: 36,
  // Line icons: small carets, chevrons on rows, the info icon.
  iconSmall: 14,
  icon: 16,
  iconLarge: 20,
};

/** Text color for an amount: red for money paid, green for money received. */
export function amountColor(direction) {
  return direction === 'credit' ? colors.income : colors.expense;
}
