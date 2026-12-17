import { useMemo } from "react";
import { cn } from "@/lib/utils";
import type { PresenceTimelineSegment } from "@/components/support-analytics/presence-daily-types";
import { formatIstClock } from "@/components/support-analytics/presence-attendance-shared";
import { FreshdeskTicketLink } from "@/lib/freshdesk-ticket";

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

type Props = {
  shiftStart: string | null;
  shiftEnd: string | null;
  presenceTimeline: PresenceTimelineSegment[];
  ticketTimers: TicketTimer[];
  callBlocks: CallBlock[];
  idleGaps: IdleGap[];
  eventMarks: { at: string; type: string; ticketFreshdeskId?: number }[];
};

const STATUS_BG: Record<string, string> = {
  Online: "bg-emerald-500/80",
  Lunch: "bg-amber-500/80",
  Break: "bg-amber-400/70",
  Meeting: "bg-sky-500/70",
  Away: "bg-slate-400/70",
};

function ms(iso: string) {
  const t = new Date(iso).getTime();
  return Number.isNaN(t) ? null : t;
}

export function AgentDayTimeline({
  shiftStart,
  shiftEnd,
  presenceTimeline,
  ticketTimers,
  callBlocks,
  idleGaps,
  eventMarks,
}: Props) {
  const window = useMemo(() => {
    const candidates = [
      shiftStart,
      shiftEnd,
      ...presenceTimeline.map((s) => s.start),
      ...ticketTimers.map((t) => t.start),
      ...callBlocks.map((c) => c.startAt),
    ]
      .map((x) => (x ? ms(x) : null))
      .filter((x): x is number => x != null);
    if (!candidates.length) return null;
    const min = Math.min(...candidates);
    const max = Math.max(...candidates, min + 60_000);
    return { min, max, span: Math.max(max - min, 60_000) };
  }, [shiftStart, shiftEnd, presenceTimeline, ticketTimers, callBlocks]);

  if (!window) {
    return <p className="text-sm text-muted-foreground">No timeline data for this day.</p>;
  }

  const leftPct = (iso: string) => {
    const t = ms(iso);
    if (t == null) return 0;
    return ((t - window.min) / window.span) * 100;
  };
  const widthPct = (startIso: string, endIso: string | null, fallbackSec: number) => {
    const st = ms(startIso) ?? window.min;
    const en = endIso ? ms(endIso) : st + fallbackSec * 1000;
    return Math.max(0.4, (((en ?? st) - st) / window.span) * 100);
  };

  return (
    <div className="space-y-2" data-testid="agent-day-timeline">
      <div className="flex justify-between text-xs text-muted-foreground tabular-nums">
        <span>{formatIstClock(new Date(window.min).toISOString())}</span>
        <span>{formatIstClock(new Date(window.max).toISOString())}</span>
      </div>
      <div className="relative h-8 rounded-md bg-muted/40 overflow-hidden">
        {presenceTimeline.map((seg, i) => (
          <div
            key={`${seg.start}-${i}`}
            title={`${seg.displayStatus || seg.status} · ${formatIstClock(seg.start)}`}
            className={cn(
              "absolute top-0 h-full border-r border-background/20",
              STATUS_BG[seg.displayStatus || seg.status] || "bg-slate-500/60",
            )}
            style={{
              left: `${leftPct(seg.start)}%`,
              width: `${widthPct(seg.start, seg.end, seg.durationMinutes * 60)}%`,
            }}
          />
        ))}
        {idleGaps.map((g, i) => (
          <div
            key={`gap-${i}`}
            className="absolute top-0 h-full bg-red-500/25 pointer-events-none"
            style={{
              left: `${leftPct(g.start)}%`,
              width: `${widthPct(g.start, g.end, g.minutes * 60)}%`,
            }}
          />
        ))}
      </div>
      <div className="relative h-10 rounded-md bg-muted/20">
        {ticketTimers.map((t, i) => (
          <a
            key={`tt-${i}`}
            href={t.ticketDisplayId ? undefined : undefined}
            title={t.subject || "Ticket timer"}
            className="absolute top-1 h-8 rounded bg-violet-600/80 hover:bg-violet-600 px-1 text-[10px] text-white truncate"
            style={{
              left: `${leftPct(t.start)}%`,
              width: `${widthPct(t.start, t.end, t.seconds)}%`,
            }}
          >
            {t.ticketDisplayId ? `#${t.ticketDisplayId}` : "Timer"}
          </a>
        ))}
        {callBlocks.map((c) => (
          <div
            key={c.id}
            title={`${c.direction} call · ${c.outcome}`}
            className={cn(
              "absolute bottom-1 h-3 rounded-sm",
              c.direction === "inbound" ? "bg-blue-600/90" : "bg-orange-500/90",
              c.outcome !== "connected" && "opacity-50",
            )}
            style={{
              left: `${leftPct(c.startAt)}%`,
              width: `${widthPct(c.startAt, null, c.totalSeconds)}%`,
            }}
          />
        ))}
        {eventMarks.map((m, i) => (
          <div
            key={`mk-${i}`}
            className="absolute bottom-0 w-0.5 h-4 bg-foreground/70"
            style={{ left: `${leftPct(m.at)}%` }}
            title={m.type}
          />
        ))}
      </div>
      <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-6 rounded bg-violet-600/80" /> Ticket timer
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-6 rounded bg-blue-600/90" /> Inbound call
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-6 rounded bg-orange-500/90" /> Outbound call
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-6 rounded bg-red-500/25" /> Idle gap
        </span>
      </div>
    </div>
  );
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
                <td className="p-2 tabular-nums">{formatIstClock(e.at)}</td>
                <td className="p-2">{e.type}</td>
                <td className="p-2">
                  {e.ticketFreshdeskId ? (
                    <FreshdeskTicketLink ticketRef={e.ticketFreshdeskId} />
                  ) : (
                    "—"
                  )}
                </td>
                <td className="p-2 tabular-nums">
                  {e.durationSeconds ? `${e.durationSeconds}s` : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}