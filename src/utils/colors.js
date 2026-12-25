// Small color helpers for drawing.

/** "#C62828" at 40% as "rgba(198, 40, 40, 0.4)". */
export function tint(hex, alpha) {
  const value = parseInt(hex.slice(1), 16);
  return `rgba(${value >> 16}, ${(value >> 8) & 255}, ${value & 255}, ${alpha})`;
}
