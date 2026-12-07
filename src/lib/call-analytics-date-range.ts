import { addDays, currentWeekStart, lastCompletedWeekStart, monthKey, previousMonthKey } from "@/lib/format";

export type CallAnalyticsDatePreset =
  | "yesterday"
  | "today"
  | "this_week"
  | "last_week"
  | "this_month"
  | "last_month"
  | "custom";

export const HISTORICAL_PRESET_LABELS: Record<Exclude<CallAnalyticsDatePreset, "today">, string> = {
  yesterday: "Yesterday",
  this_week: "This week",
  last_week: "Last week",
  this_month: "This month",
  last_month: "Last month",
  custom: "Custom range",
};

export function calendarDateIst(d = new Date()) {
  return new Date(d.getTime() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function lastMonthRange() {
  const mk = previousMonthKey(monthKey());
  const [y, m] = mk.split("-").map(Number);
  const lastDay = new Date(Date.UTC(y!, m!, 0)).getUTCDate();
  return { from: `${mk}-01`, to: `${mk}-${String(lastDay).padStart(2, "0")}` };
}

export function resolveCallAnalyticsPresetRange(p: CallAnalyticsDatePreset): { from: string; to: string } {
  const today = calendarDateIst();
  const y = addDays(today, -1);
  if (p === "yesterday") return { from: y, to: y };
  if (p === "today") return { from: today, to: today };
  if (p === "this_week") {
    const weekStart = currentWeekStart();
    return { from: weekStart, to: today < weekStart ? weekStart : today };
  }
  if (p === "last_week") {
    const w = lastCompletedWeekStart();
    return { from: w, to: addDays(w, 6) };
  }
  if (p === "this_month") {
    const monthStart = `${monthKey()}-01`;
    return { from: monthStart, to: today < monthStart ? monthStart : today };
  }
  if (p === "last_month") return lastMonthRange();
  return { from: today, to: today };
}