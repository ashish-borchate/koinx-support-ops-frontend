import { useQuery } from "@tanstack/react-query";
import { Phone } from "lucide-react";
import { LoadingBlock, SectionHeader } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { formatNumber } from "@/lib/format";
import { STALE } from "@/lib/query-client";
type OpenCallbackItem = {
  id: string;
  exotelId?: string;
  customerPhone: string;
  afterHoursLabel?: string | null;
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
}: {
  onDial: (exotelId: string) => void;
  canDial: boolean;
}) {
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
            myInboundAnswerRate: number | null;
            myAvgTimeToCallbackSec: number | null;
            teamInboundAnswerRate: number | null;
            teamAvgTimeToCallbackSec: number | null;
          }
      >("/api/call-analytics/my-day"),
    staleTime: STALE.operational,
  });

  if (q.isLoading) return <LoadingBlock label="Loading your day…" />;
  if (!q.data) return null;

  if (q.data.mode === "team") {
    const t = q.data.teamSummary;
    return (
      <section className="rounded-lg border bg-card p-4 space-y-2">
        <SectionHeader title="Today (team)" className="mb-0" />
        <p className="text-xs text-muted-foreground">No Exotel number mapped — showing team totals for {q.data.dateIst}.</p>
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
      <SectionHeader title={`My day — ${d.agentName}`} className="mb-0" />
      <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm tabular-nums">
        <span>Open callbacks: {formatNumber(d.openCallbacksCount, 0)}</span>
        <span>My calls: {formatNumber(d.myCallsToday, 0)}</span>
        <span>
          Inb answer {fmtRate(d.myInboundAnswerRate)} <span className="text-muted-foreground">(team {fmtRate(d.teamInboundAnswerRate)})</span>
        </span>
        <span>
          Avg CB {fmtDuration(d.myAvgTimeToCallbackSec)}{" "}
          <span className="text-muted-foreground">(team {fmtDuration(d.teamAvgTimeToCallbackSec)})</span>
        </span>
      </div>
      {d.openCallbacks.length ? (
        <ul className="space-y-1 text-sm">
          {d.openCallbacks.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-2 border-b border-border/40 py-1">
              <span className="font-mono text-xs">{r.customerPhone}</span>
              {r.afterHoursLabel ? <span className="text-xs text-sky-700">{r.afterHoursLabel}</span> : null}
              {canDial && r.exotelId ? (
                <Button type="button" size="sm" variant="outline" className="h-7 gap-1" onClick={() => onDial(r.exotelId!)}>
                  <Phone className="size-3" /> Call
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">No open callbacks right now.</p>
      )}
    </section>
  );
}