import { useQuery } from "@tanstack/react-query";
import { DataRefreshShell, LoadingBlock } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { ExotelPresenceTimeline } from "@/features/call-analytics/exotel-presence-timeline";
import { HUB_DRAWER_CLASS } from "@/lib/hub-layout";
import { formatNumber } from "@/lib/format";
import { api } from "@/lib/api";
import { STALE } from "@/lib/query-client";
import { cn } from "@/lib/utils";
import { CI } from "@/lib/call-intelligence-colors";

type AgentRow = {
  agentPhone: string;
  agentName: string;
  inboundAnswerRate: number | null;
  openCallbacks: number;
  callbacksByAgent: number;
  callsReceived: number;
  callsAnswered: number;
  outbound: number;
  outboundConnectRate: number | null;
  missed: number;
  missedClosedByTeammate?: number;
  avgTimeToCallbackSec: number | null;
  avgTalkTimeSec: number | null;
  callbacksAssignedToday?: number;
  callbacksDoneWithinSlaPct?: number | null;
  callbackSlaMisses?: number;
  callbacksReturned?: number;
  totalCalls?: number;
  shortCalls?: number;
  longestCallSec?: number | null;
};

function fmtRate(v: number | null | undefined) {
  return v != null ? `${formatNumber(v, 1)}%` : "—";
}

function fmtDuration(sec: number | null | undefined) {
  if (sec == null) return "—";
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return s ? `${m}m ${s}s` : `${m}m`;
}

function MiniTile({
  label,
  value,
  tone,
  onClick,
}: {
  label: string;
  value: string;
  tone?: keyof typeof CI;
  onClick?: () => void;
}) {
  const t = tone ? CI[tone] : null;
  const inner = (
    <div
      className={cn(
        "rounded-lg border bg-muted/20 px-2 py-2",
        t && `border-t-2 ${t.border}`,
        onClick && "hover:ring-2 hover:ring-primary/20",
      )}
    >
      <p className="text-[10px] text-muted-foreground">{label}</p>
      <p className="mt-0.5 text-sm font-semibold tabular-nums">{value}</p>
    </div>
  );
  return onClick ? (
    <button type="button" className="text-left" onClick={onClick}>
      {inner}
    </button>
  ) : (
    inner
  );
}

function HeroMini({
  label,
  value,
  tone,
  onClick,
}: {
  label: string;
  value: string;
  tone: keyof typeof CI;
  onClick?: () => void;
}) {
  const t = CI[tone];
  const inner = (
    <div
      className={cn(
        "min-w-0 rounded-xl border border-t-[3px] bg-card p-3",
        t.border,
        onClick && "cursor-pointer hover:ring-2 hover:ring-primary/25",
      )}
    >
      <p className="truncate text-[10px] font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className={cn("mt-1 truncate text-2xl font-semibold tabular-nums leading-none", t.text)}>{value}</p>
    </div>
  );
  return onClick ? (
    <button type="button" className="min-w-0 text-left" onClick={onClick}>
      {inner}
    </button>
  ) : (
    inner
  );
}

export function AgentDetailDrawer({
  agent,
  from,
  to,
  open,
  onOpenChange,
  openDrill,
}: {
  agent: AgentRow | null;
  from: string;
  to: string;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  openDrill: (
    key: string,
    title: string,
    extra?: { agentPhone?: string; hour?: number; chartDate?: string },
  ) => void;
}) {
  const phone = agent?.agentPhone ?? "";
  const logsQ = useQuery({
    queryKey: ["call-analytics-agent-day-calls", phone, from, to],
    queryFn: () =>
      api<{ items: Array<{ startAt: string; direction: string; customerPhone: string; status: string; talkTimeSec: number }> }>(
        `/api/call-analytics/calls?from=${from}&to=${to}&agentPhone=${encodeURIComponent(phone)}&limit=80`,
      ),
    enabled: open && Boolean(phone),
    staleTime: STALE.operational,
  });

  const presenceQ = useQuery({
    queryKey: ["call-analytics-presence-history", phone, from, to],
    queryFn: () =>
      api<{ days: Array<Parameters<typeof ExotelPresenceTimeline>[0]["days"][number]> }>(
        `/api/call-analytics/presence/history?from=${from}&to=${to}&agentPhone=${encodeURIComponent(phone)}`,
      ),
    enabled: open && Boolean(phone),
    staleTime: STALE.operational,
  });

  if (!agent) return null;
  const ap = agent.agentPhone;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className={cn(HUB_DRAWER_CLASS, "overflow-y-auto p-0")}>
        <div className="p-6">
          <SheetHeader className="mb-4 text-left">
            <SheetTitle>{agent.agentName}</SheetTitle>
          </SheetHeader>
          <div className="grid gap-3 sm:grid-cols-3">
            <HeroMini
              label="Answer rate"
              value={fmtRate(agent.inboundAnswerRate)}
              tone="answered"
              onClick={() => openDrill("agent_calls_answered", "Inbound answered", { agentPhone: ap })}
            />
            <HeroMini
              label="Open callbacks"
              value={formatNumber(agent.openCallbacks, 0)}
              tone="openOverdue"
              onClick={() => openDrill("agent_open_callbacks", "Open callbacks", { agentPhone: ap })}
            />
            <HeroMini
              label="CB done"
              value={formatNumber(agent.callbacksByAgent, 0)}
              tone="callbackDone"
              onClick={() => openDrill("agent_callbacks_by_agent", "Callbacks done", { agentPhone: ap })}
            />
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2 md:grid-cols-3 lg:grid-cols-6">
            <MiniTile label="Received" value={String(agent.callsReceived)} tone="answered" onClick={() => openDrill("agent_calls_received", "Received", { agentPhone: ap })} />
            <MiniTile label="Answered" value={String(agent.callsAnswered)} tone="answered" onClick={() => openDrill("agent_calls_answered", "Answered", { agentPhone: ap })} />
            <MiniTile label="Outbound" value={String(agent.outbound)} tone="ivr" onClick={() => openDrill("agent_outbound", "Outbound", { agentPhone: ap })} />
            <MiniTile label="Outbound rate" value={fmtRate(agent.outboundConnectRate)} />
            <MiniTile label="Missed" value={String(agent.missed)} tone="missed" onClick={() => openDrill("agent_missed", "Missed", { agentPhone: ap })} />
            <MiniTile label="Closed by teammate" value={String(agent.missedClosedByTeammate ?? 0)} tone="customerResolved" />
            <MiniTile label="Avg time to CB" value={fmtDuration(agent.avgTimeToCallbackSec)} tone="callbackDone" />
            <MiniTile label="Avg talk" value={fmtDuration(agent.avgTalkTimeSec)} />
            <MiniTile label="Assigned today" value={String(agent.callbacksAssignedToday ?? 0)} />
            <MiniTile label="SLA %" value={agent.callbacksDoneWithinSlaPct != null ? `${agent.callbacksDoneWithinSlaPct}%` : "—"} />
            <MiniTile label="SLA misses" value={String(agent.callbackSlaMisses ?? 0)} tone="missed" />
            <MiniTile label="Returned" value={String(agent.callbacksReturned ?? 0)} />
          </div>

          <div className="mt-6">
            <ExotelPresenceTimeline days={presenceQ.data?.days ?? []} loading={presenceQ.isLoading} />
          </div>

          <div className="mt-6">
            <h3 className="mb-2 text-sm font-semibold">Calls in range</h3>
            <DataRefreshShell refreshing={logsQ.isFetching && Boolean(logsQ.data)}>
              {logsQ.isLoading ? <LoadingBlock label="Loading calls…" /> : null}
              {logsQ.data?.items.length ? (
                <div className="overflow-auto rounded-lg border">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b bg-muted/30 text-left text-muted-foreground">
                        <th className="px-2 py-2">When</th>
                        <th className="px-2 py-2">Dir</th>
                        <th className="px-2 py-2">Customer</th>
                        <th className="px-2 py-2">Status</th>
                        <th className="px-2 py-2">Talk</th>
                      </tr>
                    </thead>
                    <tbody>
                      {logsQ.data.items.map((r, i) => (
                        <tr key={`${r.startAt}-${i}`} className="border-b border-border/40">
                          <td className="px-2 py-1.5 tabular-nums">
                            {new Date(r.startAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}
                          </td>
                          <td className="px-2 py-1.5">{r.direction}</td>
                          <td className="px-2 py-1.5 font-mono">{r.customerPhone}</td>
                          <td className="px-2 py-1.5">{r.status}</td>
                          <td className="px-2 py-1.5 tabular-nums">{r.talkTimeSec}s</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">No calls in this range.</p>
              )}
            </DataRefreshShell>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-4"
            onClick={() => openDrill("agent_total_calls", "All calls", { agentPhone: ap })}
          >
            Open full drill-down
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}