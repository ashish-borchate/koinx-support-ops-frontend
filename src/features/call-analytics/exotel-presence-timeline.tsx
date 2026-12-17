import { useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { formatIstClock } from "@/components/support-analytics/presence-attendance-shared";
import { formatAgentDayWeekdayDateIst } from "@/lib/format-agent-day";
import { Button } from "@/components/ui/button";

type DayPresence = {
  dateIst: string;
  workStartHour: number;
  workEndHour: number;
  secondsAvailable: number;
  secondsOnCall: number;
  secondsOffline: number;
  segments: Array<{
    state: "available" | "on_call" | "offline";
    from: string;
    to: string | null;
    source?: "poll" | "hub";
    setByName?: string | null;
  }>;
};

const STATE_BAR: Record<string, string> = {
  available: "bg-emerald-500",
  on_call: "bg-amber-500",
  offline: "bg-muted-foreground/35",
};

const STATE_LABEL: Record<string, string> = {
  available: "Online",
  on_call: "On a call",
  offline: "Offline",
};

function fmtDur(sec: number) {
  const m = Math.round(sec / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h}h ${r}m` : `${h}h`;
}

function dayHasPresence(day: DayPresence) {
  if (day.segments.length > 0) return true;
  return day.secondsAvailable + day.secondsOnCall + day.secondsOffline > 0;
}

function DayBar({ day }: { day: DayPresence }) {
  const { start, end } = useMemo(() => {
    const [y, m, d] = day.dateIst.split("-").map(Number);
    const istOffset = 5.5 * 60 * 60 * 1000;
    const winStart = Date.UTC(y!, m! - 1, d!) - istOffset + day.workStartHour * 3600_000;
    const winEnd = Date.UTC(y!, m! - 1, d!) - istOffset + day.workEndHour * 3600_000;
    return { start: winStart, end: winEnd };
  }, [day]);

  const span = Math.max(1, end - start);

  return (
    <div className="space-y-1">
      <p className="text-[10px] font-medium text-muted-foreground">{formatAgentDayWeekdayDateIst(day.dateIst)}</p>
      <div className="relative h-3 w-full overflow-hidden rounded-full bg-muted/40">
        {day.segments.map((seg, i) => {
          const a = Math.max(new Date(seg.from).getTime(), start);
          const b = Math.min(seg.to ? new Date(seg.to).getTime() : Date.now(), end);
          if (b <= a) return null;
          const left = ((a - start) / span) * 100;
          const width = ((b - a) / span) * 100;
          return (
            <label
              key={`${seg.from}-${i}`}
              className={cn("absolute top-0 h-full", STATE_BAR[seg.state])}
              style={{ left: `${left}%`, width: `${width}%` }}
              title={`${STATE_LABEL[seg.state]} ${formatIstClock(seg.from)} – ${seg.to ? formatIstClock(seg.to) : "now"}`}
            />
          );
        })}
      </div>
    </div>
  );
}

export function ExotelPresenceTimeline({
  days,
  loading,
}: {
  days: DayPresence[];
  loading?: boolean;
}) {
  const [showAllEvents, setShowAllEvents] = useState(false);

  const visibleDays = useMemo(() => days.filter(dayHasPresence), [days]);

  const events = useMemo(() => {
    const out: Array<{ at: string; text: string }> = [];
    for (const day of visibleDays) {
      for (const seg of day.segments) {
        const src =
          seg.source === "hub" && seg.setByName ? ` (${seg.setByName}, Hub)` : seg.source === "poll" ? " (Exotel)" : " (Exotel)";
        out.push({
          at: seg.from,
          text: `${formatIstClock(seg.from)} · ${STATE_LABEL[seg.state]?.toLowerCase() ?? seg.state}${src}`,
        });
      }
    }
    return out.sort((a, b) => b.at.localeCompare(a.at));
  }, [visibleDays]);

  const eventsShown = showAllEvents ? events : events.slice(0, 10);

  const totals = useMemo(() => {
    let avail = 0;
    let onCall = 0;
    let off = 0;
    for (const d of visibleDays) {
      avail += d.secondsAvailable;
      onCall += d.secondsOnCall;
      off += d.secondsOffline;
    }
    return { avail, onCall, off };
  }, [visibleDays]);

  if (loading) return <p className="text-sm text-muted-foreground">Loading Exotel presence…</p>;
  if (!visibleDays.length) return <p className="text-sm text-muted-foreground">No Exotel presence for this range.</p>;

  return (
    <div className="space-y-3 rounded-xl border bg-card p-4">
      <h3 className="text-sm font-semibold">Exotel presence</h3>
      <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1">
          <span className="size-2 rounded-full bg-emerald-500" /> Online {fmtDur(totals.avail)}
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="size-2 rounded-full bg-amber-500" /> On a call {fmtDur(totals.onCall)}
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="size-2 rounded-full bg-muted-foreground/50" /> Offline {fmtDur(totals.off)}
        </span>
      </div>
      <div className="space-y-2">
        {visibleDays.map((d) => (
          <DayBar key={d.dateIst} day={d} />
        ))}
      </div>
      {events.length ? (
        <div className="space-y-1">
          <ul className="max-h-40 space-y-0.5 overflow-y-auto text-xs text-muted-foreground">
            {eventsShown.map((e) => (
              <li key={e.at + e.text}>{e.text}</li>
            ))}
          </ul>
          {events.length > 10 ? (
            <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => setShowAllEvents((v) => !v)}>
              {showAllEvents ? "Show less" : "Show all"}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}