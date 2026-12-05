import { useMemo, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { SectionHeader, LoadingBlock, ErrorBlock } from "@/components/bits";
import { formatNumber } from "@/lib/format";
import { api } from "@/lib/api";
import { STALE } from "@/lib/query-client";
import { cn } from "@/lib/utils";
import { calendarDateIst, formatIstTimeShort } from "@/lib/ist-date";
import type {
  SupportAnalyticsTicketExplorerRequest,
  TicketExplorerFilterTab,
} from "@/components/support-analytics/ticket-explorer-modal";
import {
  agentFreshdeskIdParam,
  buildWorkloadFilterTabs,
  type LiveWorkloadCounts,
  type LiveWorkloadMetricKey,
  workloadMetricTabKey,
} from "@/components/support-analytics/live-workload-shared";
import type { AgentPresencePublic } from "@/components/support-analytics/agent-presence-display";
import {
  formatAgentPresenceCardSubtitle,
  presenceCardClassName,
  presenceCardSubtitleClassName,
  presenceStaleTitle,
} from "@/components/support-analytics/agent-presence-display";
import type { AgentPresenceDailySummary, PresenceDailyPayload } from "@/components/support-analytics/presence-daily-types";
import { PresenceDetailDialog } from "@/components/support-analytics/presence-detail-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";

type LiveAgentRow = LiveWorkloadCounts & {
  agentFreshdeskId: number | null;
  agentName: string;
  presence?: AgentPresencePublic;
};

type LiveAgentWorkload = {
  lastSuccessfulTicketSyncAt: string | null;
  note: string;
  totals: LiveWorkloadCounts & { unassignedBacklog: number };
  unassignedBacklogOpen: number;
  agents: LiveAgentRow[];
};

type AgentMetricTab = LiveWorkloadMetricKey;

const EXCLUDED_AGENT_MATCHERS = [
  "karan tolani",
  "punit agarwal",
  "harshil",
  "guna",
  "rony",
  "siddant",
  "siddhant",
] as const;

function isExcludedAgentName(name: string): boolean {
  const normalized = name.trim().toLowerCase();
  return EXCLUDED_AGENT_MATCHERS.some((part) => normalized === part || normalized.includes(part));
}

function agentFilterTabs(agent: LiveAgentRow): TicketExplorerFilterTab[] {
  const responder = agentFreshdeskIdParam(agent.agentFreshdeskId);
  return buildWorkloadFilterTabs(agent, { responderFreshdeskId: responder, limit: "500" });
}

function formatDurationChip(minutes: number): string {
  if (minutes < 60) return `${minutes}m`;
  const h = Math.floor(minutes / 60);
  const r = minutes % 60;
  return r ? `${h}h${r}m` : `${h}h`;
}

export function SupportAnalyticsLiveAgentWorkload({
  onExplore,
}: {
  onExplore: (req: SupportAnalyticsTicketExplorerRequest) => void;
}) {
  const [dateIst, setDateIst] = useState(() => calendarDateIst());
  const [detailAgent, setDetailAgent] = useState<LiveAgentRow | null>(null);

  const workload = useQuery({
    queryKey: ["support-analytics", "live-agents", "list"],
    queryFn: () => api<LiveAgentWorkload>("/api/support-analytics/live/agents"),
    staleTime: STALE.operational,
  });

  const presenceDaily = useQuery({
    queryKey: ["support-analytics", "presence-daily", dateIst],
    queryFn: () => api<PresenceDailyPayload>(`/api/support-analytics/presence/daily?dateIst=${dateIst}`),
    staleTime: STALE.operational,
  });

  const data = workload.data;
  const summaryByFd = useMemo(() => {
    const map = new Map<number, AgentPresenceDailySummary | null>();
    const allowed = new Map<number, boolean>();
    for (const row of presenceDaily.data?.agents ?? []) {
      map.set(row.freshdeskAgentId, row.summary);
      allowed.set(row.freshdeskAgentId, row.presenceDetailAllowed);
    }
    return { map, allowed };
  }, [presenceDaily.data]);

  const agents = useMemo(() => {
    if (!data?.agents) return [];
    return data.agents.filter((a) => !isExcludedAgentName(a.agentName));
  }, [data?.agents]);

  function openAgentExplorer(agent: LiveAgentRow, initialMetric: AgentMetricTab = "backlog") {
    const tabs = agentFilterTabs(agent);
    const initialTabKey = workloadMetricTabKey(initialMetric);
    const tab = tabs.find((t) => t.key === initialTabKey) ?? tabs[0];
    onExplore({
      source: "live",
      title: agent.agentName,
      exportFileName: `live-agent-${agentFreshdeskIdParam(agent.agentFreshdeskId)}.csv`,
      filterTabs: tabs,
      initialTabKey: tab?.key ?? "backlog",
      queryParams:
        tab?.queryParams ?? {
          kind: "backlog",
          responderFreshdeskId: agentFreshdeskIdParam(agent.agentFreshdeskId),
          limit: "500",
        },
      initialGroupFreshdeskId: "all",
    });
  }

  const detailSummary =
    detailAgent?.agentFreshdeskId != null
      ? summaryByFd.map.get(detailAgent.agentFreshdeskId) ?? null
      : null;

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <SectionHeader title="Current Agent Workload" />
        <div className="space-y-1">
          <Label htmlFor="presence-date" className="text-xs text-muted-foreground">
            Presence date (IST)
          </Label>
          <Input
            id="presence-date"
            type="date"
            className="h-8 w-[11.5rem] text-sm"
            value={dateIst}
            onChange={(e) => setDateIst(e.target.value || calendarDateIst())}
          />
        </div>
      </div>

      {workload.isLoading ? <LoadingBlock label="Loading agent workload…" /> : null}
      {workload.isError ? <ErrorBlock message="Could not load live agent workload." /> : null}
      {presenceDaily.isError ? (
        <p className="text-xs text-amber-700 dark:text-amber-300">Shift presence history could not be loaded.</p>
      ) : null}

      {data ? (
        <>
          {agents.length === 0 ? (
            <p className="text-sm text-muted-foreground">No agents to display.</p>
          ) : (
            <AgentCardGrid>
              {agents.map((a) => {
                const fd = a.agentFreshdeskId;
                const summary = fd != null ? summaryByFd.map.get(fd) ?? null : null;
                const detailAllowed = fd != null ? (summaryByFd.allowed.get(fd) ?? false) : false;
                return (
                  <AgentWorkloadCard
                    key={String(a.agentFreshdeskId)}
                    agent={a}
                    summary={detailAllowed ? summary : null}
                    onOpen={() => {
                      if (detailAllowed && summary) setDetailAgent(a);
                      else openAgentExplorer(a);
                    }}
                  />
                );
              })}
            </AgentCardGrid>
          )}
          {data.note ? <CoverageNote note={data.note} /> : null}
        </>
      ) : null}

      <PresenceDetailDialog
        open={Boolean(detailAgent && detailSummary)}
        onOpenChange={(open) => {
          if (!open) setDetailAgent(null);
        }}
        agentName={detailAgent?.agentName ?? ""}
        summary={detailSummary}
        onViewTickets={
          detailAgent
            ? () => {
                openAgentExplorer(detailAgent);
                setDetailAgent(null);
              }
            : undefined
        }
      />
    </section>
  );
}

function AgentCardGrid({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">{children}</div>;
}

function AgentWorkloadCard({
  agent,
  summary,
  onOpen,
}: {
  agent: LiveAgentRow;
  summary: AgentPresenceDailySummary | null;
  onOpen: () => void;
}) {
  const presenceLine = formatAgentPresenceCardSubtitle(agent.presence);
  const stale = agent.presence?.stale ?? false;

  return (
    <button
      type="button"
      onClick={onOpen}
      title={stale ? presenceStaleTitle(true) : undefined}
      className={cn(
        "flex h-full min-h-[6.5rem] flex-col rounded-xl border p-3 text-left shadow-sm transition",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        presenceCardClassName(agent.presence),
        stale && "ring-1 ring-dashed ring-muted-foreground/35",
      )}
    >
      <p className="text-sm font-semibold leading-snug">{agent.agentName}</p>
      {presenceLine ? (
        <p className={cn("mt-1 text-xs leading-snug", presenceCardSubtitleClassName(agent.presence))}>
          {presenceLine}
        </p>
      ) : null}

      {summary ? (
        <div className="mt-2 space-y-1 border-t border-border/60 pt-2 text-[11px] text-muted-foreground">
          <p>
            Shift: <span className="text-foreground">{summary.shiftDisplay ?? "No shift scheduled"}</span>
          </p>
          <p>
            In: <span className="text-foreground">{formatIstTimeShort(summary.loginAt)}</span>
            {" · "}
            Out:{" "}
            <span className="text-foreground">
              {summary.stillOnline ? "Still online" : formatIstTimeShort(summary.logoutAt)}
            </span>
          </p>
          <div className="flex flex-wrap gap-1">
            {Object.entries(summary.totalsMinutes)
              .filter(([, m]) => m > 0)
              .slice(0, 6)
              .map(([status, minutes]) => (
                <Badge key={status} variant="secondary" className="px-1.5 py-0 text-[10px] font-normal">
                  {status} {formatDurationChip(minutes)}
                </Badge>
              ))}
            {summary.flags.lateLogin ? (
              <Badge variant="destructive" className="px-1.5 py-0 text-[10px]">
                Late login
              </Badge>
            ) : null}
            {summary.flags.breakOverLimit.map((s) => (
              <Badge key={s} variant="outline" className="px-1.5 py-0 text-[10px]">
                {s} over limit
              </Badge>
            ))}
          </div>
        </div>
      ) : null}

      <p className="mt-auto pt-2 text-xs font-normal tabular-nums text-foreground">
        <AgentMetricsInline agent={agent} />
      </p>
    </button>
  );
}

function AgentMetricsInline({ agent }: { agent: LiveAgentRow }) {
  const items: { label: string; value: number }[] = [
    { label: "Backlog", value: agent.backlog },
    { label: "Open", value: agent.statusOpen },
    { label: "Waiting", value: agent.waitingOnCustomer },
    { label: "Overdue", value: agent.overdueResolution },
  ];
  return (
    <>
      {items.map((item, i) => (
        <span key={item.label}>
          {i > 0 ? <span className="mx-2 text-muted-foreground/50"> </span> : null}
          {item.label} {formatNumber(item.value)}
        </span>
      ))}
    </>
  );
}

function CoverageNote({ note }: { note: string }) {
  return (
    <details className="text-xs text-muted-foreground">
      <summary className="cursor-pointer list-none underline-offset-2 hover:underline [&::-webkit-details-marker]:hidden">
        Coverage note
      </summary>
      <p className="mt-1 leading-relaxed">{note}</p>
    </details>
  );
}