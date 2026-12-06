import { Fragment, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Phone } from "lucide-react";
import { cn } from "@/lib/utils";
import { LoadingBlock, SectionHeader } from "@/components/bits";
import { CallbackContextPanel } from "@/components/call-analytics-callback-context";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { formatNumber } from "@/lib/format";
import { STALE } from "@/lib/query-client";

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

export function CallAnalyticsMyDay({
  onDial,
  canDial,
  dialBlockedReason,
  dialCooldownExotelIds,
  onOpenMyLogs,
}: {
  onDial: (exotelId: string) => void;
  canDial: boolean;
  dialBlockedReason?: string | null;
  dialCooldownExotelIds?: Set<string>;
  onOpenMyLogs?: () => void;
}) {
  const [contextId, setContextId] = useState<string | null>(null);

  const q = useQuery({
    queryKey: ["call-analytics-my-day"],
    queryFn: () =>
      api<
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
            agentName: string;
            openCallbacksCount: number;
            openCallbacks: OpenCallbackItem[];
            myCallsToday: number;
            teamCallsToday: number;
            myInboundAnswerRate: number | null;
            myAvgTimeToCallbackSec: number | null;
            teamInboundAnswerRate: number | null;
            teamAvgTimeToCallbackSec: number | null;
          }
      >("/api/call-analytics/my-day"),
    staleTime: STALE.operational,
  });

  if (q.isLoading) return <LoadingBlock label="Loading My day…" />;
  if (!q.data) return null;

  if (q.data.mode === "team") {
    const t = q.data.teamSummary;
    return (
      <section className="rounded-lg border bg-card p-4 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <SectionHeader title="My day" className="mb-0" />
          {onOpenMyLogs ? (
            <Button type="button" size="sm" variant="outline" className="h-8" onClick={onOpenMyLogs}>
              My call logs
            </Button>
          ) : null}
        </div>
        <p className="text-xs text-muted-foreground">
          Ask an admin to map your Exotel number. Team totals for {q.data.dateIst}:
        </p>
        <div className="flex flex-wrap gap-4 text-sm tabular-nums">
          <span>Calls: {formatNumber(t.totalCalls, 0)}</span>
          <span>Missed: {formatNumber(t.missed, 0)}</span>
          <span>Open CB: {formatNumber(t.openCallbacks, 0)}</span>
          <span>Inb answer: {fmtRate(t.inboundAnswerRate)}</span>
          <span>Avg CB: {fmtDuration(t.avgTimeToCallbackSec)}</span>
        </div>
      </section>
    );
  }

  const d = q.data;
  return (
    <section className="rounded-lg border bg-card p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SectionHeader title={`My day — ${d.agentName}`} className="mb-0" />
        {onOpenMyLogs ? (
          <Button type="button" size="sm" variant="outline" className="h-8" onClick={onOpenMyLogs}>
            My call logs
          </Button>
        ) : null}
      </div>
      <p className="text-xs text-muted-foreground">Today ({d.dateIst}) · open callbacks: {formatNumber(d.openCallbacksCount, 0)}</p>
      <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm tabular-nums">
        <span>
          My calls {formatNumber(d.myCallsToday, 0)}{" "}
          <span className="text-muted-foreground">(team {formatNumber(d.teamCallsToday, 0)})</span>
        </span>
        <span>
          Inb answer {fmtRate(d.myInboundAnswerRate)}{" "}
          <span className="text-muted-foreground">(team {fmtRate(d.teamInboundAnswerRate)})</span>
        </span>
        <span>
          Avg CB {fmtDuration(d.myAvgTimeToCallbackSec)}{" "}
          <span className="text-muted-foreground">(team {fmtDuration(d.teamAvgTimeToCallbackSec)})</span>
        </span>
      </div>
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
                  {r.attemptLabel ? <span className="text-xs text-muted-foreground">{r.attemptLabel} attempts</span> : null}
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 gap-1"
                    disabled={callDisabled}
                    title={
                      onCooldown
                        ? "Wait 60s before calling this item again"
                        : !canDial
                          ? dialBlockedReason ?? "Map your Exotel number to enable click-to-call"
                          : undefined
                    }
                    onClick={() => r.exotelId && onDial(r.exotelId)}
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
    </section>
  );
}