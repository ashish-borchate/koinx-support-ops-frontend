import { useMemo, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { PresenceTimelineSegment } from "@/components/support-analytics/presence-daily-types";
import { formatAgentDayClockIst, formatAgentDayClockRangeIst, formatDurationSeconds } from "@/lib/format-agent-day";
import { FreshdeskTicketLink } from "@/lib/freshdesk-ticket";
import { calendarDateIst } from "@/lib/ist-date";

type TicketTimer = {
  id?: string;
  start: string;
  end: string | null;
  seconds: number;
  ticketDisplayId?: number | null;
  ticketFreshdeskId?: number | null;
  subject?: string;
};

type CallBlock = {
  id: string;
  direction: string;
  outcome: string;
  startAt: string;
  talkSeconds: number;
  totalSeconds: number;
};

type IdleGap = { start: string; end: string; minutes: number };

type EventMark = {
  at: string;
  type: string;
  ticketFreshdeskId?: number;
  ticketDisplayId?: number;
  subject?: string;
  durationSeconds?: number;
};

type Props = {
  dateIst: string;
  status: "live" | "final";
  shiftStart: string | null;
  shiftEnd: string | null;
  presenceTimeline: PresenceTimelineSegment[];
  ticketTimers: TicketTimer[];
  callBlocks: CallBlock[];
  idleGaps: IdleGap[];
  eventMarks: EventMark[];
  estimateWorkBlocks?: Array<{ start: string; seconds: number; ticketFreshdeskId?: number }>;
};

function ms(iso: string) {
  const t = new Date(iso).getTime();
  return Number.isNaN(t) ? null : t;
}

function statusLaneClass(seg: PresenceTimelineSegment): string {
  const g = seg.statusGroup;
  const label = (seg.displayStatus || seg.status || "").toLowerCase();
  if (g === "available" || label.includes("online")) return "bg-emerald-500/85";
  if (label.includes("busy")) return "bg-blue-500/85";
  if (g === "unavailable" || /away|break|lunch|meeting/.test(label)) return "bg-amber-500/80";
  return "bg-slate-400/75";
}

function shiftWindowMs(dateIst: string, shiftStart: string | null, shiftEnd: string | null) {
  const dayStart = new Date(`${dateIst}T09:00:00+05:30`).getTime();
  const dayEnd = new Date(`${dateIst}T21:00:00+05:30`).getTime();
  const st = shiftStart ? ms(shiftStart) : dayStart;
  const en = shiftEnd ? ms(shiftEnd) : dayEnd;
  const min = st ?? dayStart;
  const max = en ?? dayEnd;
  return { min: Math.min(min, max), max: Math.max(min + 60_000, max) };
}

export function AgentDayTimeline({
  dateIst,
  status,
  shiftStart,
  shiftEnd,
  presenceTimeline,
  ticketTimers,
  callBlocks,
  idleGaps,
  eventMarks,
  estimateWorkBlocks = [],
}: Props) {
  const [hoverTip, setHoverTip] = useState<string | null>(null);

  const timeWindow = useMemo(() => {
    const base = shiftWindowMs(dateIst, shiftStart, shiftEnd);
    return { ...base, span: base.max - base.min };
  }, [dateIst, shiftStart, shiftEnd]);

  const hourTicks = useMemo(() => {
    const ticks: number[] = [];
    const startHour = new Date(timeWindow.min).toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
      hour: "numeric",
      hour12: false,
    });
    let h = Number.parseInt(startHour, 10);
    if (Number.isNaN(h)) h = 9;
    for (let i = 0; i <= 12; i++) {
      const tick = new Date(`${dateIst}T${String(Math.min(21, h + i)).padStart(2, "0")}:00:00+05:30`).getTime();
      if (tick >= timeWindow.min && tick <= timeWindow.max) ticks.push(tick);
    }
    return ticks;
  }, [timeWindow.min, timeWindow.max, dateIst]);

  const leftPct = (iso: string) => {
    const t = ms(iso);
    if (t == null) return 0;
    return Math.max(0, Math.min(100, ((t - timeWindow.min) / timeWindow.span) * 100));
  };
  const widthPct = (startIso: string, endIso: string | null, fallbackSec: number) => {
    const st = ms(startIso) ?? timeWindow.min;
    const en = endIso ? ms(endIso) : st + fallbackSec * 1000;
    const width = (((en ?? st) - st) / timeWindow.span) * 100;
    return Math.max(0.35, Math.min(100 - leftPct(startIso), width));
  };

  const isToday = dateIst === calendarDateIst(new Date());
  const nowPct =
    status === "live" && isToday ?
      Math.max(0, Math.min(100, ((Date.now() - timeWindow.min) / timeWindow.span) * 100))
    : null;

  const clip = "overflow-hidden rounded-lg border bg-muted/20";

  return (
    <div className="space-y-3" data-testid="agent-day-timeline">
      <div className={cn("relative", clip)}>
        <HourGrid hourTicks={hourTicks} window={timeWindow} />
        {nowPct != null ? (
          <div
            className="pointer-events-none absolute inset-y-0 z-30 w-0.5 bg-red-500"
            style={{ left: `${nowPct}%` }}
            title="Now (IST)"
          />
        ) : null}

        <LaneLabel>Status</LaneLabel>
        <TimelineLane className="h-9">
          {presenceTimeline.map((seg, i) => (
            <Bar
              key={`st-${i}`}
              left={leftPct(seg.start)}
              width={widthPct(seg.start, seg.end, seg.durationMinutes * 60)}
              className={statusLaneClass(seg)}
              title={`${seg.displayStatus || seg.status} · ${formatAgentDayClockRangeIst(seg.start, seg.end || new Date().toISOString())}`}
              onHover={setHoverTip}
            />
          ))}
        </TimelineLane>

        <LaneLabel>Work</LaneLabel>
        <TimelineLane className="h-12">
          {ticketTimers.map((t, i) => (
            <Bar
              key={`tt-${i}`}
              left={leftPct(t.start)}
              width={widthPct(t.start, t.end, t.seconds)}
              className="cursor-pointer bg-violet-600/90 hover:bg-violet-600"
              title={`${formatAgentDayClockIst(t.start)} · Ticket timer #${t.ticketDisplayId ?? ""} ${t.subject ?? ""} · ${formatDurationSeconds(t.seconds)}`}
              onHover={setHoverTip}
              href={
                t.ticketFreshdeskId ?
                  `https://koinx.freshdesk.com/a/tickets/${t.ticketFreshdeskId}`
                : undefined
              }
            />
          ))}
          {estimateWorkBlocks.map((b, i) => (
            <Bar
              key={`est-${i}`}
              left={leftPct(b.start)}
              width={widthPct(b.start, null, b.seconds)}
              className="cursor-default bg-violet-600/35 [background-image:repeating-linear-gradient(-45deg,transparent,transparent_4px,rgb(139_92_246/0.35)_4px,rgb(139_92_246/0.35)_8px)]"
              title={`Est. ticket work · ${formatAgentDayClockIst(b.start)} · ${formatDurationSeconds(b.seconds)}`}
              onHover={setHoverTip}
            />
          ))}
          {callBlocks.map((c) => (
            <Bar
              key={c.id}
              left={leftPct(c.startAt)}
              width={widthPct(c.startAt, null, c.totalSeconds)}
              className={cn(
                "top-auto bottom-1 h-4",
                c.direction === "inbound" ? "bg-blue-600/90" : "bg-orange-500/90",
                c.outcome !== "connected" && "opacity-60",
              )}
              title={`${formatAgentDayClockRangeIst(c.startAt, new Date((ms(c.startAt) ?? 0) + c.totalSeconds * 1000).toISOString())} · ${c.direction} call ${formatDurationSeconds(c.talkSeconds)}`}
              onHover={setHoverTip}
            />
          ))}
          {idleGaps.map((g, i) => (
            <Bar
              key={`ig-${i}`}
              left={leftPct(g.start)}
              width={widthPct(g.start, g.end, g.minutes * 60)}
              className="bg-red-500/30 ring-1 ring-red-500/40"
              title={`${formatAgentDayClockRangeIst(g.start, g.end)} · Idle ${g.minutes}m (Available)`}
              onHover={setHoverTip}
            />
          ))}
        </TimelineLane>

        <LaneLabel>Actions</LaneLabel>
        <TimelineLane className="h-8">
          {eventMarks.map((m, i) => {
            const markShape =
              m.type === "resolved" ? "bg-emerald-600 w-2 h-2 rotate-45"
              : m.type === "note" ? "bg-amber-500 w-2 h-2 rounded-sm"
              : m.type === "assigned" ? "bg-indigo-500 w-1.5 h-4 rounded-sm"
              : m.type === "reply" ? "bg-sky-500 w-0.5 h-5 rounded-full"
              : "bg-foreground w-0.5 h-5 rounded-full";
            return (
              <button
                key={`mk-${i}`}
                type="button"
                className={cn("absolute bottom-1", markShape)}
                style={{ left: `${leftPct(m.at)}%` }}
                title={`${formatAgentDayClockIst(m.at)} · ${m.type}${m.ticketDisplayId ? ` on #${m.ticketDisplayId}` : ""}${m.subject ? ` '${m.subject.slice(0, 48)}'` : ""}`}
                onMouseEnter={() =>
                  setHoverTip(
                    `${formatAgentDayClockIst(m.at)} · ${m.type}${m.ticketDisplayId ? ` on #${m.ticketDisplayId}` : ""} ${m.subject ?? ""}`,
                  )
                }
                onMouseLeave={() => setHoverTip(null)}
                onClick={() => {
                  if (m.ticketFreshdeskId) {
                    window.open(`https://koinx.freshdesk.com/a/tickets/${m.ticketFreshdeskId}`, "_blank", "noopener");
                  }
                }}
              />
            );
          })}
        </TimelineLane>
      </div>

      {hoverTip ? (
        <p className="rounded-md border bg-popover px-3 py-2 text-xs shadow-sm" data-testid="agent-day-timeline-tooltip">
          {hoverTip}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-5 rounded bg-emerald-500/85" /> Available
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-5 rounded bg-blue-500/85" /> Busy
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-5 rounded bg-amber-500/80" /> Away / Break / Lunch
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-5 rounded bg-slate-400/75" /> Offline
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-5 rounded bg-violet-600/90" /> Ticket timer / est.
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-5 rounded bg-red-500/30 ring-1 ring-red-500/40" /> Idle gap
        </span>
      </div>
    </div>
  );
}

function LaneLabel({ children }: { children: ReactNode }) {
  return (
    <div className="border-b border-border/50 bg-muted/30 px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
      {children}
    </div>
  );
}

function TimelineLane({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("relative w-full border-b border-border/40", className)}>{children}</div>;
}

function HourGrid({ hourTicks, window }: { hourTicks: number[]; window: { min: number; span: number } }) {
  return (
    <div className="pointer-events-none absolute inset-0 z-0">
      {hourTicks.map((t) => {
        const left = ((t - window.min) / window.span) * 100;
        const label = new Intl.DateTimeFormat("en-IN", {
          timeZone: "Asia/Kolkata",
          hour: "numeric",
          hour12: false,
        }).format(new Date(t));
        return (
          <div key={t} className="absolute inset-y-0 border-l border-border/40" style={{ left: `${left}%` }}>
            <span className="absolute -top-0 left-0.5 text-[9px] text-muted-foreground">{label}</span>
          </div>
        );
      })}
    </div>
  );
}

function Bar({
  left,
  width,
  className,
  title,
  onHover,
  href,
}: {
  left: number;
  width: number;
  className?: string;
  title: string;
  onHover: (t: string | null) => void;
  href?: string;
}) {
  const style = { left: `${left}%`, width: `${width}%` };
  const handlers = {
    onMouseEnter: () => onHover(title),
    onMouseLeave: () => onHover(null),
  };
  if (href) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className={cn("absolute top-0 h-full min-w-[2px]", className)}
        style={style}
        title={title}
        {...handlers}
      />
    );
  }
  return <div className={cn("absolute top-0 h-full min-w-[2px]", className)} style={style} title={title} {...handlers} />;
}

export function AgentDayEventLog({
  events,
  filter,
  onFilter,
}: {
  events: { at: string; type: string; durationSeconds?: number; subject?: string; ticketFreshdeskId?: number }[];
  filter: string;
  onFilter: (v: string) => void;
}) {
  const types = [...new Set(events.map((e) => e.type))].sort();
  const rows = filter === "all" ? events : events.filter((e) => e.type === filter);
  return (
    <div className="space-y-3" data-testid="agent-day-event-log">
      <div className="flex items-center gap-2">
        <label className="text-sm text-muted-foreground">Filter</label>
        <select
          className="h-9 rounded-md border bg-background px-2 text-sm"
          value={filter}
          onChange={(e) => onFilter(e.target.value)}
        >
          <option value="all">All</option>
          {types.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </div>
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left">
            <tr>
              <th className="p-2 font-medium">Time (IST)</th>
              <th className="p-2 font-medium">Type</th>
              <th className="p-2 font-medium">Ticket</th>
              <th className="p-2 font-medium">Duration</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((e, i) => (
              <tr key={i} className="border-t">
                <td className="p-2 tabular-nums">{formatAgentDayClockIst(e.at)}</td>
                <td className="p-2">{e.type}</td>
                <td className="p-2">
                  {e.ticketFreshdeskId ? <FreshdeskTicketLink ticketRef={e.ticketFreshdeskId} /> : "—"}
                </td>
                <td className="p-2 tabular-nums">{e.durationSeconds ? formatDurationSeconds(e.durationSeconds) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}