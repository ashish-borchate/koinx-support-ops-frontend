import { formatAgentDayDateIst } from "@/lib/format-agent-day";
import { calendarDateIst } from "@/lib/ist-date";

export function callAnalyticsRangeSuffix(from: string, to: string): string {
  const today = calendarDateIst(new Date());
  if (from === to) {
    if (from === today) return "today";
    return formatAgentDayDateIst(from);
  }
  const monthStart = `${from.slice(0, 7)}-01`;
  if (from === monthStart && to === today) return "this month";
  const weekMonday = (() => {
    const d = new Date(`${today}T12:00:00+05:30`);
    const day = d.getDay();
    const diff = (day + 6) % 7;
    const mon = new Date(d.getTime() - diff * 86400000);
    return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(mon);
  })();
  if (from === weekMonday && to === today) return "this week";
  return `${formatAgentDayDateIst(from)} – ${formatAgentDayDateIst(to)}`;
}

export function metricLabelWithRange(base: string, from: string, to: string) {
  return `${base} (${callAnalyticsRangeSuffix(from, to)})`;
}