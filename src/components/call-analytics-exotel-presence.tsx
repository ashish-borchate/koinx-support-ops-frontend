import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { cn } from "@/lib/utils";
import { api } from "@/lib/api";
import { STALE } from "@/lib/query-client";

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
  segments: Array<{ state: ExotelPresenceState; from: string; to: string | null }>;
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
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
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

export function ExotelPresenceStrip({ agents, asOf }: { agents: PresenceAgent[]; asOf: string }) {
  const groups = useMemo(() => {
    const order: ExotelPresenceState[] = ["available", "on_call", "offline"];
    const g = new Map<ExotelPresenceState, PresenceAgent[]>();
    for (const s of order) g.set(s, []);
    for (const a of agents) g.get(a.state)!.push(a);
    return order.map((state) => ({ state, items: g.get(state)! }));
  }, [agents]);

  if (!agents.length) return null;

  return (
    <section className="rounded-lg border bg-card px-3 py-2 text-sm">
      <PresenceMetaBar asOf={asOf} title="Who's available now" />
      <div className="mt-2 flex flex-col gap-2 lg:flex-row lg:flex-wrap lg:gap-4">
        {groups.map(
          (g) =>
            g.items.length > 0 && (
              <div key={g.state} className="min-w-0 flex-1">
                <div className="mb-1 text-xs font-medium text-muted-foreground">
                  {g.state === "available" ? "Available" : g.state === "on_call" ? "On a call" : "Offline"} (
                  {g.items.length})
                </div>
                <p className="text-sm leading-snug">{g.items.map((a) => a.hubUserName || a.agentPhone).join(", ")}</p>
              </div>
            ),
        )}
      </div>
    </section>
  );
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
        return { state: seg.state, left, width };
      })
      .filter(Boolean) as Array<{ state: ExotelPresenceState; left: number; width: number }>;
  }, [daily, end, start, windowMs]);

  if (!daily) return null;

  const BAR: Record<ExotelPresenceState, string> = {
    available: "bg-emerald-500/80",
    on_call: "bg-amber-500/80",
    offline: "bg-muted/60",
  };

  return (
    <section className="space-y-2 rounded-lg border bg-muted/10 p-3">
      <PresenceMetaBar asOf={asOf} title="Exotel presence today (working hours)" />
      <div className="relative h-6 overflow-hidden rounded-md bg-muted/40">
        {bars.map((b, i) => (
          <div
            key={i}
            className={cn("absolute top-0 h-full", BAR[b.state])}
            style={{ left: `${b.left}%`, width: `${Math.max(b.width, 0.5)}%` }}
            title={b.state}
          />
        ))}
      </div>
      <p className="text-[11px] text-muted-foreground">
        {start}:00–{end}:00 IST · First available {daily.firstAvailableAt ?? "—"} · Last available{" "}
        {daily.lastAvailableAt ?? "—"}
      </p>
      <div className="grid grid-cols-3 gap-2 text-xs">
        <div>
          <span className="text-muted-foreground">Available</span>
          <br />
          <span className="font-medium tabular-nums">{fmtDurationSec(daily.secondsAvailable)}</span>
        </div>
        <div>
          <span className="text-muted-foreground">On call</span>
          <br />
          <span className="font-medium tabular-nums">{fmtDurationSec(daily.secondsOnCall)}</span>
        </div>
        <div>
          <span className="text-muted-foreground">Offline</span>
          <br />
          <span className="font-medium tabular-nums">{fmtDurationSec(daily.secondsOffline)}</span>
        </div>
      </div>
    </section>
  );
}