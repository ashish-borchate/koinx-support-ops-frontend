import { Fragment, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Phone } from "lucide-react";
import { cn } from "@/lib/utils";
import { LoadingBlock, SectionHeader } from "@/components/bits";
import { ExotelAvailabilityToggle } from "@/components/exotel-availability-toggle";
import { CallbackContextPanel } from "@/components/call-analytics-callback-context";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { formatNumber } from "@/lib/format";
import { STALE } from "@/lib/query-client";
import { callbackDialButtonTitle } from "@/lib/callback-dial";
import type { MyDashboardAgentMetrics } from "@/components/call-analytics-my-agent-metrics";

type OpenCallbackItem = {
  id: string;
  exotelId?: string;
  customerPhone: string;
  afterHoursLabel?: string | null;
  late?: boolean;
  lateLabel?: string | null;
  attemptLabel?: string;
  reachedLabel?: string;
};

type MyDayPayload =
  | {
      mode: "team";
      dateIst: string;
      teamSummary: {
        totalCalls: number;
        missed: number;
        openCallbacks: number;
        inboundAnswerRate: number | null;
        avgTimeToCallbackSec: number | null;
      };
    }
  | {
      mode: "agent";
      dateIst: string;
      agentPhone: string;
      agentName: string;
      openCallbacksCount: number;
      openCallbacks: OpenCallbackItem[];
      sharedOpenCallbacksCount?: number;
      sharedOpenCallbacks?: OpenCallbackItem[];
      myCallsToday: number;
      teamCallsToday: number;
      myMissed: number;
      teamMissed: number;
      myCallbacksDone: number;
      teamCallbacksDone: number;
      myOpenCallbacksToday: number;
      teamOpenCallbacks: number;
      myInboundAnswerRate: number | null;
      myAvgTimeToCallbackSec: number | null;
      teamInboundAnswerRate: number | null;
      teamAvgTimeToCallbackSec: number | null;
    };

function fmtRate(v: number | null) {
  return v != null ? `${v}%` : "—";
}

function fmtDuration(sec: number | null) {
  if (sec == null) return "—";
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}m ${s}s`;
}

function MyDayMetricCard({
  label,
  mine,
  team,
  teamLabel = "team",
}: {
  label: string;
  mine: string;
  team?: string;
  teamLabel?: string;
}) {
  return (
    <div className="rounded-lg border border-border/60 bg-muted/20 px-3 py-2.5">
      <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-1 text-lg font-semibold tabular-nums leading-tight">{mine}</p>
      {team != null ? (
        <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
          {teamLabel} {team}
        </p>
      ) : null}
    </div>
  );
}

export function CallAnalyticsMyDay({
  onDial,
  canDial,
  dialBlockedReason,
  dialCooldownExotelIds,
  onOpenMyLogs,
  variant = "inline",
  liveAgentSummary,
}: {
  onDial: (req: import("@/lib/callback-dial").CallbackDialRequest | string) => void;
  canDial: boolean;
  dialBlockedReason?: string | null;
  dialCooldownExotelIds?: Set<string>;
  onOpenMyLogs?: () => void;
  variant?: "inline" | "dashboard";
  liveAgentSummary?: MyDashboardAgentMetrics | null;
}) {
  const [contextId, setContextId] = useState<string | null>(null);
  const isDashboard = variant === "dashboard";

  const q = useQuery({
    queryKey: ["call-analytics-my-day"],
    queryFn: () => api<MyDayPayload>("/api/call-analytics/my-day"),
    staleTime: STALE.operational,
  });

  if (q.isLoading) return <LoadingBlock page label="Loading My day…" />;
  if (!q.data) return null;

  if (q.data.mode === "team") {
    const t = q.data.teamSummary;
    return (
      <section className="rounded-lg border bg-card p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <SectionHeader title="My day" className="mb-0" />
          {!isDashboard && onOpenMyLogs ? (
            <Button type="button" size="sm" variant="outline" className="h-8" onClick={onOpenMyLogs}>
              My Dashboard
            </Button>
          ) : null}
        </div>
        <p className="text-xs text-muted-foreground">
          Ask an admin to map your Exotel number. Team totals for {q.data.dateIst}:
        </p>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          <MyDayMetricCard label="Calls" mine={formatNumber(t.totalCalls, 0)} />
          <MyDayMetricCard label="Missed" mine={formatNumber(t.missed, 0)} />
          <MyDayMetricCard label="Open callbacks" mine={formatNumber(t.openCallbacks, 0)} />
          <MyDayMetricCard label="Inbound answer" mine={fmtRate(t.inboundAnswerRate)} />
          <MyDayMetricCard label="Avg callback" mine={fmtDuration(t.avgTimeToCallbackSec)} />
        </div>
      </section>
    );
  }

  const d = q.data;
  const displayName = d.agentPhone;

  if (isDashboard) {
    const allCalls = liveAgentSummary?.totalCalls ?? d.myCallsToday;
    const inbound = liveAgentSummary?.callsReceived;
    const outbound = liveAgentSummary?.outbound;
    const missed = liveAgentSummary?.missed ?? d.myMissed;
    const inbRate = liveAgentSummary?.inboundAnswerRate ?? d.myInboundAnswerRate;

    return (
      <section className="rounded-lg border bg-card p-4 space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center rounded-full bg-emerald-600 px-3 py-1 text-xs font-semibold text-white shadow-sm">
            Live Today
          </span>
          <span className="font-mono text-sm font-medium text-foreground">{displayName}</span>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
          <MyDayMetricCard label="All calls" mine={formatNumber(allCalls, 0)} />
          <MyDayMetricCard label="Inbound" mine={inbound != null ? formatNumber(inbound, 0) : "—"} />
          <MyDayMetricCard label="Outbound" mine={outbound != null ? formatNumber(outbound, 0) : "—"} />
          <MyDayMetricCard label="Missed" mine={formatNumber(missed, 0)} />
          <MyDayMetricCard label="Inbound answer rate" mine={fmtRate(inbRate)} />
        </div>
      </section>
    );
  }

  const subtitle =
    d.agentName && d.agentName !== d.agentPhone ? d.agentName : null;

  return (
    <section className="rounded-lg border bg-card p-4 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <SectionHeader title={`My day — ${displayName}`} className="mb-0" />
          <p className="mt-1 text-xs text-muted-foreground">
            Today ({d.dateIst})
            {subtitle ? ` · ${subtitle}` : ""} · open callbacks: {formatNumber(d.openCallbacksCount, 0)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ExotelAvailabilityToggle />
          {onOpenMyLogs ? (
            <Button type="button" size="sm" variant="outline" className="h-8 shrink-0" onClick={onOpenMyLogs}>
              My Dashboard
            </Button>
          ) : null}
        </div>
      </div>

      <div>
        <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Calls today</p>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <MyDayMetricCard
            label="My calls"
            mine={formatNumber(d.myCallsToday, 0)}
            team={formatNumber(d.teamCallsToday, 0)}
          />
          <MyDayMetricCard
            label="Inbound answer"
            mine={fmtRate(d.myInboundAnswerRate)}
            team={fmtRate(d.teamInboundAnswerRate)}
          />
          <MyDayMetricCard
            label="Avg callback"
            mine={fmtDuration(d.myAvgTimeToCallbackSec)}
            team={fmtDuration(d.teamAvgTimeToCallbackSec)}
          />
          <MyDayMetricCard label="Missed" mine={formatNumber(d.myMissed, 0)} team={formatNumber(d.teamMissed, 0)} />
        </div>
      </div>

      <div>
        <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Callbacks</p>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          <MyDayMetricCard label="Open now" mine={formatNumber(d.openCallbacksCount, 0)} />
          <MyDayMetricCard
            label="Callbacks done today"
            mine={formatNumber(d.myCallbacksDone, 0)}
            team={formatNumber(d.teamCallbacksDone, 0)}
          />
          <MyDayMetricCard
            label="Open missed today"
            mine={formatNumber(d.myOpenCallbacksToday, 0)}
            team={formatNumber(d.teamOpenCallbacks, 0)}
            teamLabel="team open"
          />
        </div>
      </div>

      {!isDashboard && (d.sharedOpenCallbacks?.length ?? 0) > 0 ? (
        <div>
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            Shared team queue (IVR / after-hours)
          </p>
          <ul className="space-y-0 text-sm">
            {d.sharedOpenCallbacks!.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-2 border-b border-border/40 bg-sky-500/10 py-1.5">
                <span className="font-mono text-xs">{r.customerPhone}</span>
                {r.afterHoursLabel ? <span className="text-xs text-sky-700">{r.afterHoursLabel}</span> : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {!isDashboard ? (
        <div>
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Your open missed calls</p>
          {d.openCallbacks.length ? (
            <ul className="space-y-0 text-sm">
              {d.openCallbacks.map((r) => {
                const onCooldown = Boolean(r.exotelId && dialCooldownExotelIds?.has(r.exotelId));
                const callDisabled = !canDial || !r.exotelId || onCooldown;
                return (
                  <Fragment key={r.id}>
                    <li
                      className={cn(
                        "flex flex-wrap items-center gap-2 border-b border-border/40 py-1.5",
                        r.late && "bg-amber-500/5",
                      )}
                    >
                      <span className="font-mono text-xs">{r.customerPhone}</span>
                      {r.afterHoursLabel ? <span className="text-xs text-sky-700">{r.afterHoursLabel}</span> : null}
                      {r.lateLabel ? <span className="text-xs font-medium text-destructive">{r.lateLabel}</span> : null}
                      {r.attemptLabel ? (
                        <span className="text-xs text-muted-foreground">{r.attemptLabel} attempts</span>
                      ) : null}
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 gap-1"
                        disabled={callDisabled}
                        title={callbackDialButtonTitle(
                          (r as { dialVia?: { callerId: string; label: string } | null }).dialVia,
                          {
                            onCooldown,
                            blocked: !canDial
                              ? dialBlockedReason ?? "Map your Exotel number to enable click-to-call"
                              : undefined,
                          },
                        )}
                        onClick={() =>
                          r.exotelId &&
                          onDial({
                            exotelId: r.exotelId,
                            customerPhone: r.customerPhone,
                            dialVia: (r as { dialVia?: { callerId: string; label: string } | null }).dialVia,
                          })
                        }
                      >
                        <Phone className="size-3" /> Call
                      </Button>
                      {r.exotelId ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-7 text-xs"
                          onClick={() => setContextId(contextId === r.exotelId ? null : r.exotelId ?? null)}
                        >
                          Context
                        </Button>
                      ) : null}
                    </li>
                    {r.exotelId && contextId === r.exotelId ? (
                      <li className="pb-2">
                        <CallbackContextPanel exotelId={r.exotelId} open />
                      </li>
                    ) : null}
                  </Fragment>
                );
              })}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">No open callbacks right now.</p>
          )}
        </div>
      ) : null}
    </section>
  );
}