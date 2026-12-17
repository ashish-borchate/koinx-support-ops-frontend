/** Agent Day time formatting — always IST, 12-hour clock. */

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

/** `10:06 – 10:30 am` (drops duplicate am/pm on start when same period) */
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
  ticketTimeSource?: "timer" | "estimate" | "none";
  ticketTimerSeconds?: number;
};

export function formatTicketTimeDisplay(
  tiles: TicketTimeTile,
  opts?: { estimateTooltip?: string },
): { label: string; title?: string } {
  const { ticketTimeSeconds, ticketTimeSource, ticketTimerSeconds } = tiles;
  if (ticketTimeSource === "estimate" && ticketTimeSeconds > 0) {
    return {
      label: `~${formatDurationSeconds(ticketTimeSeconds)} est.`,
      title:
        opts?.estimateTooltip ??
        "Estimated from replies, notes, and resolves when Freshdesk timers were not used.",
    };
  }
  if (ticketTimeSeconds > 0 || (ticketTimerSeconds ?? 0) > 0) {
    return { label: formatDurationSeconds(ticketTimeSeconds || ticketTimerSeconds || 0) };
  }
  return { label: "—" };
}

export function formatPresenceDuration(minutes: number, hasPresenceData: boolean | undefined): string {
  if (!hasPresenceData) return "No status data";
  return formatDurationMinutes(minutes);
}

export function accountedPctBarClass(pct: number | null | undefined): string {
  if (pct == null) return "bg-muted";
  if (pct < 40) return "bg-red-500";
  if (pct <= 70) return "bg-amber-500";
  return "bg-emerald-500";
}