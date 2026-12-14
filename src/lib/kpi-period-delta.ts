/** Week-over-week % change; null when either period lacks a comparable numeric value. */
export function kpiWeekOverWeekPercentDelta(
  current: number | null,
  previous: number | null,
  options?: { requirePositiveActuals?: boolean },
): number | null {
  if (current == null || previous == null) return null;
  if (!Number.isFinite(current) || !Number.isFinite(previous)) return null;
  if (options?.requirePositiveActuals && (current <= 0 || previous <= 0)) return null;
  if (previous === 0) return null;
  return ((current - previous) / Math.abs(previous)) * 100;
}

export function formatKpiWeekDeltaPill(delta: number | null): string | null {
  if (delta == null || !Number.isFinite(delta) || Math.abs(delta) < 0.05) return null;
  const sign = delta >= 0 ? "+" : "";
  return `${sign}${Math.round(delta)}% vs last wk`;
}