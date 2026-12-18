/** Agent Day time formatting — always IST, 12-hour clock. */

import { calendarDateIst } from "@/lib/ist-date";
import { addDays } from "@/lib/format";
import type { AgentDayDatePreset } from "@/components/agent-day/agent-day-period-toolbar";

export function formatDurationSeconds(totalSec: number): string {
  const sec = Math.max(0, Math.round(totalSec));
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  if (m < 60) return s ? `${m}m ${s}s` : `${m}m`;
  const h = Math.floor(m / 60);
  const rm = m % 60;
  return rm ? `${h}h ${rm}m` : `${h}h`;
}

export function formatDurationMinutes(minutes: number): string {
  return formatDurationSeconds(minutes * 60);
}

/** `17 Dec 2026` */
export function formatAgentDayDateIst(dateIst: string): string {
  const d = new Date(`${dateIst}T12:00:00+05:30`);
  if (Number.isNaN(d.getTime())) return dateIst;
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(d);
}

/** `Wed, 17 Dec` */
export function formatAgentDayWeekdayDateIst(dateIst: string): string {
  const d = new Date(`${dateIst}T12:00:00+05:30`);
  if (Number.isNaN(d.getTime())) return dateIst;
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(d);
}

/** `10:06 am` */
export function formatAgentDayClockIst(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const parts = new Intl.DateTimeFormat("en-IN", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  }).formatToParts(d);
  const pick = (t: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === t)?.value ?? "";
  return `${pick("hour")}:${pick("minute")} ${pick("dayPeriod").toLowerCase()}`;
}

/** `10:06 – 10:30 am` */
export function formatAgentDayClockRangeIst(startIso: string, endIso: string): string {
  const start = formatAgentDayClockIst(startIso);
  const end = formatAgentDayClockIst(endIso);
  if (start === "—" || end === "—") return `${start} – ${end}`;
  const startPeriod = start.split(" ").pop();
  const endPeriod = end.split(" ").pop();
  const startTime = start.replace(` ${startPeriod}`, "");
  if (startPeriod === endPeriod) return `${startTime} – ${end}`;
  return `${start} – ${end}`;
}

export type TicketTimeTile = {
  ticketTimeSeconds: number;
  ahtSeconds?: number;
  estimateSeconds?: number;
};

export function formatAhtLabel(seconds: number): string {
  if (seconds <= 0) return "—";
  return formatDurationSeconds(seconds);
}

export function formatEstTicketLabel(seconds: number): string {
  if (seconds <= 0) return "—";
  return `~${formatDurationSeconds(seconds)} est.`;
}

/** Tile / column display for ticket work time */
export function formatTicketTimeDisplay(tiles: TicketTimeTile): { label: string; title: string } {
  const aht = tiles.ahtSeconds ?? 0;
  const est = tiles.estimateSeconds ?? 0;
  const title = `Time on ticket screen (AHT): ${formatAhtLabel(aht)}. Est. ticket work: ${formatEstTicketLabel(est)}. Accounted uses the higher value. AHT pauses on tab switch and under-counts real work.`;
  if (aht > 0 && est > 0) {
    return { label: aht >= est ? formatAhtLabel(aht) : formatEstTicketLabel(est), title };
  }
  if (aht > 0) return { label: formatAhtLabel(aht), title };
  if (est > 0) return { label: formatEstTicketLabel(est), title };
  return { label: "—", title };
}

export function agentDayPeriodHeaderLabel(dateFrom: string, dateTo: string): string {
  if (dateFrom === dateTo) return formatAgentDayDateIst(dateFrom);
  return `${formatAgentDayDateIst(dateFrom)} – ${formatAgentDayDateIst(dateTo)}`;
}

export function agentDayDoneSectionTitle(
  preset: AgentDayDatePreset,
  dateFrom: string,
  dateTo: string,
): string {
  const today = calendarDateIst(new Date());
  const yesterday = addDays(today, -1);
  if (dateFrom === dateTo) {
    if (dateFrom === today) return "Done today";
    if (dateFrom === yesterday) return "Done yesterday";
    return `Done ${formatAgentDayDateIst(dateFrom)}`;
  }
  if (preset === "week") return "Done this week";
  if (preset === "month") return "Done this month";
  return `Done ${formatAgentDayDateIst(dateFrom)} – ${formatAgentDayDateIst(dateTo)}`;
}

export function agentDayDoneEmptyMessage(
  preset: AgentDayDatePreset,
  dateFrom: string,
  dateTo: string,
): string {
  const title = agentDayDoneSectionTitle(preset, dateFrom, dateTo);
  return `No completions logged for ${title.replace(/^Done /, "").toLowerCase()}.`;
}

export function formatPresenceDuration(minutes: number, hasPresenceData: boolean | undefined): string {
  if (hasPresenceData === false) return "No status data";
  return formatDurationMinutes(minutes);
}

export function accountedPctBarClass(pct: number | null | undefined): string {
  if (pct == null) return "bg-muted";
  if (pct < 40) return "bg-red-500";
  if (pct <= 70) return "bg-amber-500";
  return "bg-emerald-500";
}