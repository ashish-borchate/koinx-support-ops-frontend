import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { cn } from "@/lib/utils";
import { api } from "@/lib/api";
import { STALE } from "@/lib/query-client";
import { ExotelAvailabilityToggle } from "@/components/exotel-availability-toggle";

export type ExotelPresenceState = "on_call" | "available" | "offline";

export type PresenceAgent = {
  hubUserId: string;
  hubUserName: string;
  agentPhone: string;
  state: ExotelPresenceState;
  stateLabel: string;
  since: string;
  deviceOn: boolean;
};

export type PresenceDaily = {
  dateIst: string;
  workStartHour: number;
  workEndHour: number;
  firstAvailableAt: string | null;
  lastAvailableAt: string | null;
  secondsAvailable: number;
  secondsOnCall: number;
  secondsOffline: number;
  segments: Array<{
    state: ExotelPresenceState;
    from: string;
    to: string | null;
    source?: "poll" | "hub";
    setByName?: string | null;
  }>;
};

export type PresencePayload = {
  asOf: string;
  agents: PresenceAgent[];
  viewer: { deviceOn: boolean | null; state: ExotelPresenceState | null; stateLabel: string | null };
  byAgentPhone: PresenceAgent | null;
  daily: PresenceDaily | null;
};

const STATE_DOT: Record<ExotelPresenceState, string> = {
  on_call: "bg-amber-500",
  available: "bg-emerald-500",
  offline: "bg-muted-foreground/50",
};

const STATE_LABEL: Record<ExotelPresenceState, string> = {
  available: "Available",
  on_call: "On a call",
  offline: "Offline",
};

const STATE_BAR: Record<ExotelPresenceState, string> = {
  available: "bg-emerald-500/80",
  on_call: "bg-amber-500/80",
  offline: "bg-muted/60",
};

const STATE_TEXT: Record<ExotelPresenceState, string> = {
  available: "text-emerald-700 dark:text-emerald-400",
  on_call: "text-amber-700 dark:text-amber-400",
  offline: "text-muted-foreground",
};

export function useCallAnalyticsPresence(opts: {
  enabled: boolean;
  hubUserId?: string;
  agentPhone?: string;
}) {
  const [visible, setVisible] = useState(() =>
    typeof document !== "undefined" ? document.visibilityState === "visible" : true,
  );
  useEffect(() => {
    const onVis = () => setVisible(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  const params = new URLSearchParams();
  if (opts.hubUserId) params.set("hubUserId", opts.hubUserId);
  if (opts.agentPhone) params.set("agentPhone", opts.agentPhone);
  const qs = params.toString();

  return useQuery({
    queryKey: ["call-analytics-presence", opts.hubUserId ?? "", opts.agentPhone ?? ""],
    queryFn: () => api<PresencePayload>(`/api/call-analytics/presence${qs ? `?${qs}` : ""}`),
    enabled: opts.enabled,
    staleTime: STALE.operational,
    refetchInterval: opts.enabled && visible ? 30_000 : false,
  });
}

export function presenceByPhone(agents: PresenceAgent[] | undefined): Map<string, PresenceAgent> {
  const m = new Map<string, PresenceAgent>();
  for (const a of agents ?? []) {
    const d = a.agentPhone.replace(/\D/g, "").slice(-10);
    if (d.length >= 10) m.set(d, a);
  }
  return m;
}

export function fmtSinceHm(iso: string) {
  return new Date(iso).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

export function fmtAsOf(iso: string) {
  return new Date(iso).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });
}

function fmtDurationSec(sec: number) {
  if (sec < 60) return `${sec}s`;
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0 && s > 0) return `${m}m ${s}s`;
  return `${m}m`;
}

function fmtIstTime(iso: string, opts?: { hour12?: boolean }) {
  return new Date(iso).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "numeric",
    minute: "2-digit",
    hour12: opts?.hour12 ?? true,
  });
}

type TimelineRow = {
  state: ExotelPresenceState;
  label: string;
  fromIso: string;
  toIso: string | null;
  startLabel: string;
  endLabel: string;
  durationSec: number;
  durationLabel: string;
  ongoing: boolean;
  sourceLabel: string | null;
};

function buildTimelineRows(
  segments: PresenceDaily["segments"],
  dateIst: string,
  nowMs = Date.now(),
): TimelineRow[] {
  const dayStart = new Date(`${dateIst}T00:00:00+05:30`).getTime();
  const dayEnd = dayStart + 24 * 60 * 60 * 1000;
  return segments
    .map((seg) => {
      const fromMs = new Date(seg.from).getTime();
      const toMs = seg.to ? new Date(seg.to).getTime() : nowMs;
      if (toMs <= dayStart || fromMs >= dayEnd) return null;
      const ongoing = seg.to == null;
      const durationSec = Math.max(0, Math.round((toMs - fromMs) / 1000));
      const sourceLabel =
        seg.source === "hub" && seg.setByName ? `Set by ${seg.setByName}` : seg.source === "hub" ? "Set from Hub" : null;
      return {
        state: seg.state,
        label: STATE_LABEL[seg.state],
        fromIso: seg.from,
        toIso: seg.to,
        startLabel: fmtIstTime(seg.from),
        endLabel: ongoing ? "—" : fmtIstTime(seg.to!),
        durationSec,
        durationLabel: fmtDurationSec(durationSec),
        ongoing,
        sourceLabel,
      };
    })
    .filter(Boolean)
    .sort((a, b) => new Date(a!.fromIso).getTime() - new Date(b!.fromIso).getTime()) as TimelineRow[];
}

function PresenceMetaBar({ asOf, title }: { asOf: string; title: string }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <h3 className="text-sm font-semibold">{title}</h3>
      <span className="text-[11px] text-muted-foreground">as of {fmtAsOf(asOf)}</span>
    </div>
  );
}

export function ExotelPresenceInline({
  agent,
  compact,
}: {
  agent: PresenceAgent | null | undefined;
  compact?: boolean;
}) {
  if (!agent) return <span className="text-xs text-muted-foreground">—</span>;
  return (
    <span className={cn("inline-flex flex-wrap items-center gap-1.5", compact ? "text-xs" : "text-sm")}>
      <span className={cn("size-2 shrink-0 rounded-full", STATE_DOT[agent.state])} aria-hidden />
      <span className="font-medium">{agent.stateLabel}</span>
      {!compact ? <span className="text-muted-foreground">· since {fmtSinceHm(agent.since)}</span> : null}
    </span>
  );
}

/** Rich team availability (used in Exotel status sheet). */
export function ExotelTeamAvailabilityPanel({
  agents,
  asOf,
  canToggleOthers,
}: {
  agents: PresenceAgent[];
  asOf: string;
  canToggleOthers?: boolean;
}) {
  const groups = useMemo(() => {
    const order: ExotelPresenceState[] = ["available", "on_call", "offline"];
    const g = new Map<ExotelPresenceState, PresenceAgent[]>();
    for (const s of order) g.set(s, []);
    for (const a of agents) g.get(a.state)!.push(a);
    return order.map((state) => ({ state, items: g.get(state)! }));
  }, [agents]);

  const CARD: Record<ExotelPresenceState, string> = {
    available: "border-emerald-500/30 bg-emerald-500/5",
    on_call: "border-amber-500/30 bg-amber-500/5",
    offline: "border-border bg-muted/20",
  };

  if (!agents.length) {
    return <p className="text-sm text-muted-foreground">No mapped agents in Exotel presence.</p>;
  }

  return (
    <section className="space-y-3">
      <PresenceMetaBar asOf={asOf} title="Who's available now" />
      <div className="grid grid-cols-3 gap-3 items-stretch">
        {groups.map((g) => (
          <TeamStateCard
            key={g.state}
            state={g.state}
            count={g.items.length}
            cardClass={CARD[g.state]}
            items={g.items}
            canToggleOthers={canToggleOthers}
          />
        ))}
      </div>
    </section>
  );
}

function TeamStateCard({
  state,
  count,
  cardClass,
  items,
  canToggleOthers,
}: {
  state: ExotelPresenceState;
  count: number;
  cardClass: string;
  items: PresenceAgent[];
  canToggleOthers?: boolean;
}) {
  return (
    <div className={cn("flex h-full min-w-0 flex-col rounded-xl border p-3", cardClass)}>
      <div className="mb-2 flex shrink-0 items-center gap-2">
        <span className={cn("size-2.5 rounded-full", STATE_DOT[state])} />
        <span className="text-sm font-semibold">{STATE_LABEL[state]}</span>
        <span className="ml-auto text-xs tabular-nums text-muted-foreground">{count}</span>
      </div>
      {items.length ? (
        <ul className="flex min-h-0 flex-1 flex-col gap-1">
          {items.map((a) => (
            <li
              key={a.hubUserId}
              className="flex items-center justify-between gap-2 rounded-md border border-border/50 bg-card/80 px-2 py-1 text-xs shadow-sm"
              title={`${a.hubUserName || a.agentPhone} · ${a.agentPhone} · since ${fmtSinceHm(a.since)}`}
            >
              <span className="min-w-0 truncate">
                <span className="font-medium">{a.hubUserName || a.agentPhone}</span>
                <span className="text-muted-foreground"> · since {fmtSinceHm(a.since)}</span>
              </span>
              {canToggleOthers ? (
                <ExotelAvailabilityToggle
                  hubUserId={a.hubUserId}
                  agentName={a.hubUserName}
                  agentPhone={a.agentPhone}
                  compact
                  className="shrink-0"
                />
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-muted-foreground">None</p>
      )}
    </div>
  );
}

/** @deprecated use ExotelTeamAvailabilityPanel in status sheet */
export function ExotelPresenceStrip({ agents, asOf }: { agents: PresenceAgent[]; asOf: string }) {
  return <ExotelTeamAvailabilityPanel agents={agents} asOf={asOf} />;
}

export function ExotelAgentPresenceDay({ daily, asOf }: { daily: PresenceDaily | null | undefined; asOf: string }) {
  const start = daily?.workStartHour ?? 9;
  const end = daily?.workEndHour ?? 21;
  const windowMs = (end - start) * 3600_000;

  const bars = useMemo(() => {
    if (!daily) return [];
    const dayStart = new Date(`${daily.dateIst}T00:00:00+05:30`).getTime();
    const winStart = dayStart + start * 3600_000;
    const winEnd = dayStart + end * 3600_000;
    return daily.segments
      .map((seg) => {
        const from = new Date(seg.from).getTime();
        const to = seg.to ? new Date(seg.to).getTime() : Date.now();
        const a = Math.max(from, winStart);
        const b = Math.min(to, winEnd);
        if (b <= a) return null;
        const left = ((a - winStart) / windowMs) * 100;
        const width = ((b - a) / windowMs) * 100;
        return { state: seg.state, left, width, from: seg.from, to: seg.to };
      })
      .filter(Boolean) as Array<{
        state: ExotelPresenceState;
        left: number;
        width: number;
        from: string;
        to: string | null;
      }>;
  }, [daily, end, start, windowMs]);

  const timelineRows = useMemo(
    () => (daily ? buildTimelineRows(daily.segments, daily.dateIst) : []),
    [daily],
  );

  const hourTicks = useMemo(() => {
    const ticks: number[] = [];
    for (let h = start; h <= end; h += 3) ticks.push(h);
    if (ticks[ticks.length - 1] !== end) ticks.push(end);
    return ticks;
  }, [end, start]);

  if (!daily) return null;

  return (
    <section className="space-y-3 rounded-lg border bg-muted/10 p-3">
      <PresenceMetaBar asOf={asOf} title={`Exotel presence · ${daily.dateIst}`} />
      <p className="text-[11px] text-muted-foreground">
        Working hours {start}:00–{end}:00 IST · First available {daily.firstAvailableAt ?? "—"} · Last available{" "}
        {daily.lastAvailableAt ?? "—"}
      </p>

      <div className="flex flex-wrap gap-3 text-xs">
        {(["available", "on_call", "offline"] as const).map((state) => (
          <div key={state} className="flex items-center gap-1.5">
            <span className={cn("size-2.5 rounded-sm", STATE_BAR[state])} aria-hidden />
            <span className="text-muted-foreground">{STATE_LABEL[state]}</span>
            <span className="font-medium tabular-nums">
              {fmtDurationSec(
                state === "available"
                  ? daily.secondsAvailable
                  : state === "on_call"
                    ? daily.secondsOnCall
                    : daily.secondsOffline,
              )}
            </span>
          </div>
        ))}
      </div>

      <div>
        <div className="relative h-7 overflow-hidden rounded-md bg-muted/40">
          {bars.map((b, i) => (
            <div
              key={i}
              className={cn("absolute top-0 h-full border-r border-background/20", STATE_BAR[b.state])}
              style={{ left: `${b.left}%`, width: `${Math.max(b.width, 0.35)}%` }}
              title={`${STATE_LABEL[b.state]} · ${fmtIstTime(b.from)} – ${b.to ? fmtIstTime(b.to) : "now"}`}
            />
          ))}
        </div>
        <div className="mt-0.5 flex justify-between text-[10px] tabular-nums text-muted-foreground">
          {hourTicks.map((h) => (
            <span key={h}>{h}:00</span>
          ))}
        </div>
      </div>

      {timelineRows.length ? (
        <div>
          <h4 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Status log</h4>
          <div className="overflow-auto rounded-md border bg-card">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b bg-muted/30 text-left text-[10px] uppercase tracking-wide text-muted-foreground">
                  <th className="px-2 py-1.5 font-semibold">Status</th>
                  <th className="px-2 py-1.5 font-semibold">Start</th>
                  <th className="px-2 py-1.5 font-semibold">End</th>
                  <th className="px-2 py-1.5 font-semibold">Duration</th>
                  <th className="px-2 py-1.5 font-semibold">Source</th>
                </tr>
              </thead>
              <tbody>
                {timelineRows.map((row, i) => (
                  <tr key={`${row.fromIso}-${i}`} className="border-b border-border/40 last:border-0">
                    <td className={cn("px-2 py-1.5 font-medium", STATE_TEXT[row.state])}>
                      <span className={cn("mr-1.5 inline-block size-1.5 rounded-full align-middle", STATE_DOT[row.state])} />
                      {row.label}
                      {row.ongoing ? (
                        <span className="ml-1 text-[10px] font-normal text-muted-foreground">(current)</span>
                      ) : null}
                    </td>
                    <td className="px-2 py-1.5 tabular-nums">{row.startLabel}</td>
                    <td className="px-2 py-1.5 tabular-nums text-muted-foreground">{row.endLabel}</td>
                    <td className="px-2 py-1.5 tabular-nums">{row.durationLabel}</td>
                    <td className="px-2 py-1.5 text-muted-foreground">{row.sourceLabel ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">
          No status changes recorded for this day yet. Rows appear when Exotel presence is polled and the agent&apos;s
          state changes (available, on call, or offline).
        </p>
      )}
    </section>
  );
}