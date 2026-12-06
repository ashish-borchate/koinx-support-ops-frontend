import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import type { AgentPresenceDailySummary, PresenceTimelineSegment } from "@/components/support-analytics/presence-daily-types";
import { presenceModalStatusLabel, resolvePresenceDisplayLabel } from "@/components/support-analytics/agent-presence-display";
import type { AgentPresencePublic } from "@/components/support-analytics/agent-presence-display";

/** IST clock: `1:59 PM` */
export function formatIstClock(iso: string | null | undefined): string {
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
  return `${pick("hour")}:${pick("minute")} ${pick("dayPeriod").toUpperCase()}`;
}

export function formatDurationHm(minutes: number): string {
  if (minutes <= 0) return "0m";
  if (minutes < 60) return `${minutes}m`;
  const h = Math.floor(minutes / 60);
  const r = minutes % 60;
  return r ? `${h}h ${r}m` : `${h}h`;
}

/** Re-tick every minute so open status durations stay current in the UI. */
export function useMinuteTicker(): number {
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);
  return nowMs;
}

export function applyPresenceLiveTotals(
  summary: AgentPresenceDailySummary,
  nowMs: number,
  livePresence?: AgentPresencePublic | null,
): AgentPresenceDailySummary {
  const totalsMinutes = { ...summary.totalsMinutes };
  let loginDurationMinutes = summary.loginDurationMinutes ?? 0;
  let loginAt = summary.loginAt;
  const openSeg = summary.timeline.find((s) => !s.end && !isSegmentUnverified(s));
  if (openSeg) {
    const startMs = new Date(openSeg.start).getTime();
    const mins = Math.max(0, Math.round((nowMs - startMs) / 60_000));
    const key = segmentStatusLabel(openSeg);
    totalsMinutes[key] = Math.max(totalsMinutes[key] ?? 0, mins);
    if (key === "Online") loginDurationMinutes = Math.max(loginDurationMinutes, mins);
    if (!loginAt && !Number.isNaN(startMs)) loginAt = openSeg.start;
    return { ...summary, totalsMinutes, loginDurationMinutes, loginAt };
  }
  if (
    (summary.stillLoggedIn ?? summary.stillOnline) &&
    livePresence?.updatedAt &&
    livePresence.label !== "Mixed" &&
    livePresence.label !== "Unknown"
  ) {
    const label = resolvePresenceDisplayLabel(livePresence);
    const startMs = new Date(livePresence.updatedAt).getTime();
    if (!Number.isNaN(startMs)) {
      const mins = Math.max(0, Math.round((nowMs - startMs) / 60_000));
      totalsMinutes[label] = Math.max(totalsMinutes[label] ?? 0, mins);
      if (label === "Online") loginDurationMinutes = Math.max(loginDurationMinutes, mins);
      if (!loginAt) loginAt = livePresence.updatedAt;
    }
  }
  return { ...summary, totalsMinutes, loginDurationMinutes, loginAt };
}

export const ATTENDANCE_STATUS_ORDER = [
  "Online",
  "Lunch",
  "Break",
  "Meeting",
  "Training",
  "Unavailable",
] as const;

export function attendanceStatusLabel(key: string): string {
  if (key === "Training") return "Management Task";
  return key;
}

/** Short labels for compact workload card chips (e.g. Task = Management Task). */
export function attendanceStatusLabelShort(key: string): string {
  if (key === "Training") return "Task";
  return key;
}

type StatusVisual = {
  dot: string;
  bar: string;
  chip: string;
};

const STATUS_VISUAL: Record<string, StatusVisual> = {
  Online: {
    dot: "bg-emerald-500",
    bar: "bg-emerald-500",
    chip: "border-emerald-500/30 bg-emerald-500/10",
  },
  Lunch: {
    dot: "bg-amber-500",
    bar: "bg-amber-500",
    chip: "border-amber-500/30 bg-amber-500/10",
  },
  Break: {
    dot: "bg-orange-500",
    bar: "bg-orange-500",
    chip: "border-orange-500/30 bg-orange-500/10",
  },
  Meeting: {
    dot: "bg-blue-500",
    bar: "bg-blue-500",
    chip: "border-blue-500/30 bg-blue-500/10",
  },
  Training: {
    dot: "bg-violet-500",
    bar: "bg-violet-500",
    chip: "border-violet-500/30 bg-violet-500/10",
  },
  Unavailable: {
    dot: "bg-slate-400",
    bar: "bg-slate-400",
    chip: "border-slate-500/30 bg-slate-500/15",
  },
  Unverified: {
    dot: "bg-slate-300 dark:bg-slate-600",
    bar: "bg-[repeating-linear-gradient(45deg,hsl(var(--muted-foreground)/0.35)_0,hsl(var(--muted-foreground)/0.35)_2px,transparent_2px,transparent_6px)] bg-slate-300/80 dark:bg-slate-600/80",
    chip: "border-dashed border-muted-foreground/40 bg-muted/40",
  },
};

export function statusVisual(statusLabel: string, unverified?: boolean): StatusVisual {
  if (unverified) return STATUS_VISUAL.Unverified;
  const key = statusLabel === "Management Task" ? "Training" : statusLabel;
  return STATUS_VISUAL[key] ?? STATUS_VISUAL.Unavailable;
}

export function segmentStatusLabel(seg: PresenceTimelineSegment): string {
  return presenceModalStatusLabel(seg.displayStatus ?? seg.status);
}

export function isSegmentUnverified(seg: PresenceTimelineSegment): boolean {
  return seg.segmentConfidence === "unverified" || Boolean(seg.durationExcludedFromCompliance);
}

export function timelineBounds(summary: AgentPresenceDailySummary): { start: Date; end: Date } {
  const shiftStart = summary.shiftStart ? new Date(summary.shiftStart) : null;
  const shiftEnd = summary.shiftEnd ? new Date(summary.shiftEnd) : null;
  let start = shiftStart?.getTime() ?? Number.POSITIVE_INFINITY;
  let end = shiftEnd?.getTime() ?? Number.NEGATIVE_INFINITY;
  for (const seg of summary.timeline) {
    const s = new Date(seg.start).getTime();
    const e = seg.end ? new Date(seg.end).getTime() : Date.now();
    if (s < start) start = s;
    if (e > end) end = e;
  }
  if (!Number.isFinite(start)) start = Date.now() - 8 * 3600_000;
  if (!Number.isFinite(end)) end = Date.now();
  if (end <= start) end = start + 3600_000;
  return { start: new Date(start), end: new Date(end) };
}

function pctInRange(t: number, start: number, end: number): number {
  const span = end - start;
  if (span <= 0) return 0;
  return Math.max(0, Math.min(100, ((t - start) / span) * 100));
}

export function hourTicksIst(start: Date, end: Date): Array<{ label: string; pct: number }> {
  const ticks: Array<{ label: string; pct: number }> = [];
  const rangeStart = start.getTime();
  const rangeEnd = end.getTime();
  const cursor = new Date(start);
  cursor.setUTCMinutes(0, 0, 0);
  while (cursor.getTime() <= rangeEnd + 3600_000) {
    const t = cursor.getTime();
    if (t >= rangeStart - 3600_000 && t <= rangeEnd + 3600_000) {
      const label = new Intl.DateTimeFormat("en-IN", {
        hour: "numeric",
        hour12: true,
        timeZone: "Asia/Kolkata",
      })
        .format(cursor)
        .replace(/\s/g, "");
      ticks.push({ label, pct: pctInRange(t, rangeStart, rangeEnd) });
    }
    cursor.setTime(cursor.getTime() + 3600_000);
  }
  return ticks;
}

export function StatusBreakdownChips({
  summary,
  className,
}: {
  summary: AgentPresenceDailySummary;
  className?: string;
}) {
  const unverifiedMin = summary.totalUnverifiedMinutes ?? 0;
  return (
    <div className={cn("flex flex-wrap gap-2", className)}>
      {ATTENDANCE_STATUS_ORDER.map((key) => {
        const minutes = summary.totalsMinutes[key] ?? 0;
        const label = attendanceStatusLabel(key);
        const vis = statusVisual(label);
        return (
          <StatusChip key={key} label={label} minutes={minutes} visual={vis} muted={minutes === 0} />
        );
      })}
      <StatusChip
        label="Unverified"
        minutes={unverifiedMin}
        visual={statusVisual("Unverified", true)}
        muted={unverifiedMin === 0}
      />
    </div>
  );
}

function StatusChip({
  label,
  minutes,
  visual,
  muted,
}: {
  label: string;
  minutes: number;
  visual: StatusVisual;
  muted: boolean;
}) {
  return (
    <div
      className={cn(
        "inline-flex items-center gap-2 rounded-full border px-2.5 py-1 text-xs",
        visual.chip,
        muted && "opacity-55",
      )}
    >
      <span className={cn("size-2 shrink-0 rounded-full", visual.dot)} aria-hidden />
      <span className="font-medium text-foreground">{label}</span>
      <span className="tabular-nums text-muted-foreground">{formatDurationHm(minutes)}</span>
    </div>
  );
}

export function AttendanceTimelineBar({
  summary,
  heightClass = "h-3",
  showTicks = true,
  className,
}: {
  summary: AgentPresenceDailySummary;
  heightClass?: string;
  showTicks?: boolean;
  className?: string;
}) {
  const { start, end } = timelineBounds(summary);
  const t0 = start.getTime();
  const t1 = end.getTime();
  const ticks = showTicks ? hourTicksIst(start, end) : [];

  const shiftStartPct =
    summary.shiftStart != null ? pctInRange(new Date(summary.shiftStart).getTime(), t0, t1) : null;
  const shiftEndPct =
    summary.shiftEnd != null ? pctInRange(new Date(summary.shiftEnd).getTime(), t0, t1) : null;

  return (
    <div className={cn("space-y-1", className)}>
      <div className={cn("relative w-full overflow-hidden rounded-md bg-muted/50", heightClass)}>
        {summary.timeline.map((seg, i) => {
          const segStart = new Date(seg.start).getTime();
          const segEnd = seg.end ? new Date(seg.end).getTime() : Date.now();
          const left = pctInRange(segStart, t0, t1);
          const width = Math.max(0.4, pctInRange(segEnd, t0, t1) - left);
          const label = segmentStatusLabel(seg);
          const unverified = isSegmentUnverified(seg);
          const vis = statusVisual(label, unverified);
          const tip = `${label} · ${formatIstClock(seg.start)} – ${seg.end ? formatIstClock(seg.end) : "now"} · ${
            unverified ? "Excluded" : formatDurationHm(seg.durationMinutes)
          }`;
          return (
            <div
              key={`${seg.start}-${i}`}
              className={cn("absolute top-0 h-full", vis.bar)}
              style={{ left: `${left}%`, width: `${width}%` }}
              title={tip}
              role="img"
              aria-label={tip}
            />
          );
        })}
        {shiftStartPct != null ? (
          <div
            className="pointer-events-none absolute top-0 h-full w-px bg-foreground/50"
            style={{ left: `${shiftStartPct}%` }}
            title="Shift start"
          />
        ) : null}
        {shiftEndPct != null ? (
          <div
            className="pointer-events-none absolute top-0 h-full w-px bg-foreground/50"
            style={{ left: `${shiftEndPct}%` }}
            title="Shift end"
          />
        ) : null}
      </div>
      {showTicks && ticks.length > 0 ? (
        <div className="relative h-4 text-[10px] tabular-nums text-muted-foreground">
          {ticks.map((tick) => (
            <span
              key={tick.label + tick.pct}
              className="absolute -translate-x-1/2 whitespace-nowrap"
              style={{ left: `${tick.pct}%` }}
            >
              {tick.label}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** Cumulative durations in fixed order for workload cards (non-zero only). */
export function cardStatusDurationChips(summary: AgentPresenceDailySummary): Array<{ label: string; minutes: number }> {
  const rows: Array<{ label: string; minutes: number }> = [];
  for (const key of ATTENDANCE_STATUS_ORDER) {
    const minutes = summary.totalsMinutes[key] ?? 0;
    if (minutes <= 0) continue;
    rows.push({ label: attendanceStatusLabelShort(key), minutes });
  }
  const unverified = summary.totalUnverifiedMinutes ?? 0;
  if (unverified > 0) rows.push({ label: "Unverified", minutes: unverified });
  return rows;
}

export function topStatusChips(summary: AgentPresenceDailySummary, max = 3): Array<{ label: string; minutes: number }> {
  const rows: Array<{ label: string; minutes: number }> = [];
  for (const key of ATTENDANCE_STATUS_ORDER) {
    const m = summary.totalsMinutes[key] ?? 0;
    if (m > 0) rows.push({ label: attendanceStatusLabel(key), minutes: m });
  }
  rows.sort((a, b) => b.minutes - a.minutes);
  if ((summary.totalUnverifiedMinutes ?? 0) > 0) {
    rows.push({ label: "Unverified", minutes: summary.totalUnverifiedMinutes! });
  }
  return rows.slice(0, max);
}