import { useEffect, useMemo, useState, type ReactNode } from "react";
import { formatCallOutcomeLabel } from "@/lib/format-call-outcome";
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
  ticketTimers?: TicketTimer[];
  callBlocks: CallBlock[];
  idleGaps: IdleGap[];
  eventMarks: EventMark[];
  estimateWorkBlocks?: Array<{ start: string; seconds: number; ticketFreshdeskId?: number }>;
  /** Pin timeline to 9am–9pm IST (Agent Day drawer). */
  fixedIstDayWindow?: boolean;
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

function shiftWindowMs(
  dateIst: string,
  shiftStart: string | null,
  shiftEnd: string | null,
  fixedIstDayWindow?: boolean,
) {
  const dayStart = new Date(`${dateIst}T09:00:00+05:30`).getTime();
  const dayEnd = new Date(`${dateIst}T21:00:00+05:30`).getTime();
  if (fixedIstDayWindow) return { min: dayStart, max: dayEnd };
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
  ticketTimers: _ticketTimers = [],
  callBlocks,
  idleGaps,
  eventMarks,
  estimateWorkBlocks: _estimateWorkBlocks = [],
  fixedIstDayWindow = false,
}: Props) {
  type DetailRow = { headline: string; body: string; href?: string };
  const [detail, setDetail] = useState<DetailRow | null>(null);
  const [pinned, setPinned] = useState(false);

  const hoverDetail = (row: DetailRow | null) => {
    if (pinned) return;
    setDetail(row);
  };
  const selectDetail = (row: DetailRow, pin = false) => {
    setDetail(row);
    if (pin) setPinned(true);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && pinned) {
        setPinned(false);
        setDetail(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pinned]);

  const timeWindow = useMemo(() => {
    const base = shiftWindowMs(dateIst, shiftStart, shiftEnd, fixedIstDayWindow);
    return { ...base, span: base.max - base.min };
  }, [dateIst, shiftStart, shiftEnd, fixedIstDayWindow]);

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

  const clip = "relative overflow-hidden rounded-lg border bg-muted/20";

  return (
    <div className="space-y-3" data-testid="agent-day-timeline">
      <div className={cn("relative pt-4", clip)}>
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
              detail={{
                headline: "Status",
                body: `${seg.displayStatus || seg.status} · ${formatAgentDayClockRangeIst(seg.start, seg.end || new Date().toISOString())}`,
              }}
              onPointerDetail={hoverDetail}
              onSelectDetail={(d) => selectDetail(d, true)}
            />
          ))}
        </TimelineLane>

        {idleGaps.map((g, i) => (
          <IdleShade
            key={`ig-${i}`}
            left={leftPct(g.start)}
            width={widthPct(g.start, g.end, g.minutes * 60)}
            detail={{
              headline: "Idle gap",
              body: `${formatAgentDayClockRangeIst(g.start, g.end)} · ${g.minutes}m available without ticket or call`,
            }}
            onPointerDetail={hoverDetail}
            onSelectDetail={(d) => selectDetail(d, true)}
          />
        ))}

        <LaneLabel>Tickets</LaneLabel>
        <TimelineLane className="h-8">
          {eventMarks.map((m, i) => {
            const markShape =
              m.type === "resolved" ? "bg-emerald-600 w-2.5 h-2.5 rotate-45"
              : m.type === "note" ? "bg-slate-500 w-2 h-2 rounded-full"
              : m.type === "assigned" ? "bg-indigo-600 w-2 h-2 rotate-45"
              : m.type === "reply" ? "bg-sky-500 w-2 h-2 rounded-full"
              : "bg-foreground w-0.5 h-5 rounded-full";
            return (
              <button
                key={`mk-${i}`}
                type="button"
                className={cn("absolute bottom-1", markShape)}
                style={{ left: `${leftPct(m.at)}%` }}
                onMouseEnter={() =>
                  hoverDetail({
                    headline: m.type,
                    body: `${formatAgentDayClockIst(m.at)}${m.ticketDisplayId ? ` · #${m.ticketDisplayId}` : ""}${m.subject ? ` · ${m.subject}` : ""}`,
                    href: m.ticketFreshdeskId ? `https://koinx.freshdesk.com/a/tickets/${m.ticketFreshdeskId}` : undefined,
                  })
                }
                onMouseLeave={() => hoverDetail(null)}
                onClick={() => {
                  selectDetail(
                    {
                      headline: m.type,
                      body: `${formatAgentDayClockIst(m.at)}${m.ticketDisplayId ? ` · #${m.ticketDisplayId}` : ""}${m.subject ? ` · ${m.subject}` : ""}`,
                      href: m.ticketFreshdeskId ? `https://koinx.freshdesk.com/a/tickets/${m.ticketFreshdeskId}` : undefined,
                    },
                    true,
                  );
                }}
              />
            );
          })}
        </TimelineLane>

        <LaneLabel>Calls</LaneLabel>
        <TimelineLane className="h-9">
          {callBlocks.map((c) => (
            <Bar
              key={c.id}
              left={leftPct(c.startAt)}
              width={widthPct(c.startAt, null, c.totalSeconds)}
              className={cn(
                c.direction === "inbound" ? "bg-blue-600/90" : "bg-orange-500/90",
                c.outcome !== "connected" && "ring-1 ring-red-500/80",
              )}
              detail={{
                headline: `${c.direction} call`,
                body: `${formatAgentDayClockRangeIst(c.startAt, new Date((ms(c.startAt) ?? 0) + c.totalSeconds * 1000).toISOString())} · ${formatCallOutcomeLabel(c.outcome)} · ${formatDurationSeconds(c.talkSeconds)}`,
              }}
              onPointerDetail={hoverDetail}
              onSelectDetail={(d) => selectDetail(d, true)}
            />
          ))}
        </TimelineLane>
      </div>

      <div
        className="min-h-[4.5rem] rounded-md border bg-muted/30 px-3 py-2 text-xs"
        data-testid="agent-day-timeline-detail"
      >
        {detail ?
          <div className="space-y-1">
            <p className="font-medium capitalize">{detail.headline}</p>
            <p className="text-muted-foreground">{detail.body}</p>
            {detail.href ?
              <a className="text-primary hover:underline" href={detail.href} target="_blank" rel="noreferrer">
                Open in Freshdesk
              </a>
            : null}
            {pinned ? <p className="text-[10px] text-muted-foreground">Pinned · Esc to clear</p> : null}
          </div>
        : <p className="text-muted-foreground">Hover or click a timeline segment for details.</p>}
      </div>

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
          <span className="h-2 w-2 rounded-full bg-sky-500" /> Reply
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-slate-500" /> Note
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rotate-45 bg-indigo-600" /> Assigned
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rotate-45 bg-emerald-600" /> Resolved
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-5 rounded bg-blue-600/90" /> Inbound call
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-5 rounded bg-orange-500/90" /> Outbound call
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-5 rounded bg-red-500/25" /> Idle gap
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

type TimelineDetail = { headline: string; body: string; href?: string };

function IdleShade({
  left,
  width,
  detail,
  onPointerDetail,
  onSelectDetail,
}: {
  left: number;
  width: number;
  detail: TimelineDetail;
  onPointerDetail: (d: TimelineDetail | null) => void;
  onSelectDetail: (d: TimelineDetail) => void;
}) {
  return (
    <button
      type="button"
      className="absolute inset-y-0 z-[5] bg-red-500/15"
      style={{ left: `${left}%`, width: `${width}%` }}
      onMouseEnter={() => onPointerDetail(detail)}
      onMouseLeave={() => onPointerDetail(null)}
      onClick={() => onSelectDetail(detail)}
      aria-label={detail.headline}
    />
  );
}

function Bar({
  left,
  width,
  className,
  detail,
  onPointerDetail,
  onSelectDetail,
  href,
}: {
  left: number;
  width: number;
  className?: string;
  detail: TimelineDetail;
  onPointerDetail: (d: TimelineDetail | null) => void;
  onSelectDetail: (d: TimelineDetail) => void;
  href?: string;
}) {
  const style = { left: `${left}%`, width: `${width}%` };
  const handlers = {
    onMouseEnter: () => onPointerDetail(detail),
    onMouseLeave: () => onPointerDetail(null),
    onClick: () => onSelectDetail(detail),
  };
  if (href) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className={cn("absolute top-0 h-full min-w-[2px]", className)}
        style={style}
        {...handlers}
      />
    );
  }
  return (
    <button
      type="button"
      className={cn("absolute top-0 h-full min-w-[2px] p-0", className)}
      style={style}
      aria-label={detail.headline}
      {...handlers}
    />
  );
}

type FeedEvent = {
  at: string;
  type: string;
  durationSeconds?: number;
  subject?: string;
  ticketFreshdeskId?: number;
  ticketDisplayId?: number | null;
  direction?: string;
  outcome?: string;
  customerPhone?: string;
  recordingUrl?: string | null;
};

const EVENT_CHIPS = [
  { id: "all", label: "All" },
  { id: "reply", label: "Replies" },
  { id: "note", label: "Notes" },
  { id: "assigned", label: "Assigned" },
  { id: "resolved", label: "Resolved" },
  { id: "call", label: "Calls" },
] as const;

function maskPhone(p: string) {
  const d = p.replace(/\D/g, "");
  if (d.length < 4) return p || "—";
  return `${d.slice(0, 4)}…${d.slice(-3)}`;
}

export function AgentDayEventsFeed({
  ticketEvents,
  callBlocks: _callBlocks,
}: {
  ticketEvents: FeedEvent[];
  callBlocks: Array<{ id: string; direction: string; outcome: string; startAt: string; talkSeconds: number; customerPhone?: string; recordingUrl?: string | null }>;
}) {
  const [filter, setFilter] = useState<(typeof EVENT_CHIPS)[number]["id"]>("all");
  const events = ticketEvents;
  const filtered = useMemo(() => {
    const list = [...events].sort((a, b) => b.at.localeCompare(a.at));
    if (filter === "all") return list;
    return list.filter((e) => e.type === filter);
  }, [events, filter]);

  const grouped = useMemo(() => {
    const out: Array<{ kind: "ticket"; ticketId: number; events: FeedEvent[] } | { kind: "call"; event: FeedEvent }> = [];
    const byTicket = new Map<number, FeedEvent[]>();
    for (const e of filtered) {
      if (e.type === "call") {
        out.push({ kind: "call", event: e });
        continue;
      }
      if (!e.ticketFreshdeskId) continue;
      const list = byTicket.get(e.ticketFreshdeskId) ?? [];
      list.push(e);
      byTicket.set(e.ticketFreshdeskId, list);
    }
    for (const [ticketId, evs] of byTicket) {
      out.push({ kind: "ticket", ticketId, events: evs.sort((a, b) => b.at.localeCompare(a.at)) });
    }
    out.sort((a, b) => {
      const ta = a.kind === "call" ? a.event.at : a.events[0]?.at ?? "";
      const tb = b.kind === "call" ? b.event.at : b.events[0]?.at ?? "";
      return tb.localeCompare(ta);
    });
    return out;
  }, [filtered]);

  return (
    <div className="space-y-3" data-testid="agent-day-event-log">
      <div className="flex flex-wrap gap-2">
        {EVENT_CHIPS.map((c) => (
          <button
            key={c.id}
            type="button"
            className={cn(
              "rounded-full border px-2.5 py-0.5 text-xs",
              filter === c.id ? "border-primary bg-primary/10 text-foreground" : "border-border text-muted-foreground",
            )}
            onClick={() => setFilter(c.id)}
          >
            {c.label}
          </button>
        ))}
      </div>
      <ul className="space-y-3 text-sm">
        {grouped.length === 0 ? <li className="text-muted-foreground">No events for this filter.</li> : null}
        {grouped.map((item, idx) => {
          if (item.kind === "call") {
            const e = item.event;
            const dir = e.direction === "inbound" ? "Inbound call" : "Outbound call";
            const status =
              e.outcome === "connected" ? "Connected" : e.outcome === "missed" || e.outcome !== "connected" ? "Missed" : e.outcome || "";
            return (
              <li key={`call-${e.at}-${idx}`} className="flex flex-wrap items-center gap-2 rounded-lg border px-3 py-2">
                <span className="tabular-nums text-muted-foreground">{formatAgentDayClockIst(e.at)}</span>
                <span>
                  {dir} · {maskPhone(e.customerPhone || "")} · {status} · {formatDurationSeconds(e.durationSeconds ?? 0)}
                </span>
                {e.recordingUrl ?
                  <a href={e.recordingUrl} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline" aria-label="Play recording">
                    ▶
                  </a>
                : null}
              </li>
            );
          }
          const head = item.events[0]!;
          const display = head.ticketDisplayId ?? head.ticketFreshdeskId ?? item.ticketId;
          return (
            <li key={`ticket-${item.ticketId}`} className="rounded-lg border">
              <div className="border-b bg-muted/30 px-3 py-2">
                <FreshdeskTicketLink ticketRef={display} className="font-medium text-primary hover:underline" />
                {item.events.length > 1 ? <span className="text-muted-foreground"> · {item.events.length} events</span> : null}
              </div>
              <ul className="divide-y">
                {item.events.map((e, i) => (
                  <li key={`${e.at}-${i}`} className="flex gap-2 px-3 py-2">
                    <span className="w-16 shrink-0 tabular-nums text-xs text-muted-foreground">{formatAgentDayClockIst(e.at)}</span>
                    <span className="capitalize">{e.type}</span>
                  </li>
                ))}
              </ul>
            </li>
          );
        })}
      </ul>
    </div>
  );
}