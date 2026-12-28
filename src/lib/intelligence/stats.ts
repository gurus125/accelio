/**
 * Small, shared statistics for "is this difference real or chance?".
 * Pure. Used by offer results, the leak finder and the forecast check, so
 * every screen that compares two groups does it the same careful way.
 */

/**
 * The gap between two rates (x1 of n1 vs x2 of n2), how far it is from zero
 * in standard errors (`z`), and the range it is likely in for a given z.
 *
 * Each group first gets one extra "yes" and one extra "no" (Agresti–Caffo).
 * That keeps tiny groups from looking certain: 0 of 3 is not proof of 0%.
 * It is still an approximation: callers set their own minimum group sizes
 * before trusting `z` (3 against 3 says nothing, whatever the numbers).
 */
export function proportionGap(x1: number, n1: number, x2: number, n2: number, zRange = 1.2816): { gap: number; z: number; low: number; high: number } {
  const p1 = (x1 + 1) / (n1 + 2);
  const p2 = (x2 + 1) / (n2 + 2);
  const se = Math.sqrt((p1 * (1 - p1)) / (n1 + 2) + (p2 * (1 - p2)) / (n2 + 2));
  const gap = p1 - p2;
  return { gap, z: se > 0 ? gap / se : 0, low: gap - zRange * se, high: gap + zRange * se };
}

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
