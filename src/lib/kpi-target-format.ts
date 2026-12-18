/** Display-only: stored KPI time targets remain in hours. */

export type KpiTimeTargetMetricId =
  | "frt"
  | "art"
  | "avgResponse"
  | "resolution"
  | "firstResponseHours"
  | "averageResponseHours"
  | "resolutionHours";

function timeTargetKind(metricId: string): "frt" | "art" | "resolution" | null {
  if (metricId === "frt" || metricId === "firstResponseHours") return "frt";
  if (metricId === "art" || metricId === "avgResponse" || metricId === "averageResponseHours") return "art";
  if (metricId === "resolution" || metricId === "resolutionHours") return "resolution";
  return null;
}

/** Threshold only, e.g. `≤ 5m` or `≤ 4h`. */
export function formatKpiTargetThreshold(metricId: string, hours: number | null | undefined): string {
  if (hours == null || Number.isNaN(hours)) return "—";
  const kind = timeTargetKind(metricId);
  if (kind === "frt" || kind === "art") {
    return `≤ ${Math.round(hours * 60)}m`;
  }
  if (kind === "resolution") {
    const h = Math.round(hours * 100) / 100;
    const label = Number.isInteger(h) ? String(h) : String(Math.round(h * 10) / 10);
    return `≤ ${label}h`;
  }
  return `≤ ${hours}h`;
}

/** Full label, e.g. `Target ≤ 5m`. */
export function formatKpiTargetLine(
  metricId: string,
  hours: number | null | undefined,
  options?: { prefix?: string },
): string {
  const prefix = options?.prefix ?? "Target ";
  if (hours == null || Number.isNaN(hours)) return "Target not configured";
  return `${prefix}${formatKpiTargetThreshold(metricId, hours)}`;
}