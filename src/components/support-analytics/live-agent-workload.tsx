import { useMemo, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, ChevronDown, Clock, Inbox } from "lucide-react";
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
  presenceBadgeClassName,
  presenceCardClassName,
  presenceCardSubtitleClassName,
  presenceStaleTitle,
  resolvePresenceDisplayLabel,
} from "@/components/support-analytics/agent-presence-display";
import type { AgentPresenceDailySummary, PresenceDailyPayload } from "@/components/support-analytics/presence-daily-types";
import { PresenceDetailDialog } from "@/components/support-analytics/presence-detail-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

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

type AgentCardSort = "name" | "overdue" | "backlog" | "status";
type AgentCardFilter = "all" | "overdue" | "late_login";

const STATUS_SORT_RANK: Record<string, number> = {
  online: 0,
  idle: 0,
  unavailable: 1,
  lunch: 2,
  break: 2,
  meeting: 3,
  training: 3,
  mixed: 4,
  unknown: 5,
};

function statusSortRank(label: string): number {
  const key = label.trim().toLowerCase();
  return STATUS_SORT_RANK[key] ?? 6;
}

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
  const [cardSort, setCardSort] = useState<AgentCardSort>("name");
  const [cardFilter, setCardFilter] = useState<AgentCardFilter>("all");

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
    let rows = data.agents.filter((a) => !isExcludedAgentName(a.agentName));

    if (cardFilter !== "all") {
      rows = rows.filter((a) => {
        const fd = a.agentFreshdeskId;
        const summary = fd != null ? summaryByFd.map.get(fd) ?? null : null;
        if (cardFilter === "overdue") return a.overdueResolution > 0;
        if (cardFilter === "late_login") return Boolean(summary?.flags.lateLogin);
        return true;
      });
    }

    const sorted = [...rows];
    sorted.sort((a, b) => {
      if (cardSort === "overdue") return b.overdueResolution - a.overdueResolution || a.agentName.localeCompare(b.agentName);
      if (cardSort === "backlog") return b.backlog - a.backlog || a.agentName.localeCompare(b.agentName);
      if (cardSort === "status") {
        const ra = statusSortRank(resolvePresenceDisplayLabel(a.presence));
        const rb = statusSortRank(resolvePresenceDisplayLabel(b.presence));
        return ra - rb || a.agentName.localeCompare(b.agentName);
      }
      return a.agentName.localeCompare(b.agentName);
    });
    return sorted;
  }, [data?.agents, cardFilter, cardSort, presenceDaily.data]);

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
        <div className="flex flex-wrap items-end gap-2">
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">Sort</Label>
            <Select value={cardSort} onValueChange={(v) => setCardSort(v as AgentCardSort)}>
              <SelectTrigger className="h-8 w-[10.5rem] text-sm" aria-label="Sort agents">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="name">Name</SelectItem>
                <SelectItem value="overdue">Overdue (high first)</SelectItem>
                <SelectItem value="backlog">Backlog (high first)</SelectItem>
                <SelectItem value="status">Status</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">Filter</Label>
            <Select value={cardFilter} onValueChange={(v) => setCardFilter(v as AgentCardFilter)}>
              <SelectTrigger className="h-8 w-[9.5rem] text-sm" aria-label="Filter agents">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All agents</SelectItem>
                <SelectItem value="overdue">Has overdue</SelectItem>
                <SelectItem value="late_login">Late login</SelectItem>
              </SelectContent>
            </Select>
          </div>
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
      </div>

      {workload.isLoading ? <LoadingBlock label="Loading agent workload…" /> : null}
      {workload.isError ? <ErrorBlock message="Could not load live agent workload." /> : null}
      {presenceDaily.isError ? (
        <p className="text-xs text-amber-700 dark:text-amber-300">Shift presence history could not be loaded.</p>
      ) : null}

      {data ? (
        <>
          {agents.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {cardFilter !== "all" ? "No agents match this filter." : "No agents to display."}
            </p>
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
                    onOpenAttendance={() => {
                      if (detailAllowed && summary) setDetailAgent(a);
                      else openAgentExplorer(a);
                    }}
                    onOpenMetric={(metric) => openAgentExplorer(a, metric)}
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

function statusDurationLines(summary: AgentPresenceDailySummary): Array<{ label: string; minutes: number }> {
  const order = ["Online", "Lunch", "Break", "Meeting", "Training", "Unavailable"];
  const lines: Array<{ label: string; minutes: number }> = [];
  for (const label of order) {
    const m = summary.totalsMinutes[label];
    if (m != null && m > 0) lines.push({ label, minutes: m });
  }
  for (const [label, minutes] of Object.entries(summary.totalsMinutes)) {
    if (minutes > 0 && !lines.some((l) => l.label === label)) {
      lines.push({ label, minutes });
    }
  }
  if ((summary.totalUnverifiedMinutes ?? 0) > 0) {
    lines.push({ label: "Unverified", minutes: summary.totalUnverifiedMinutes! });
  }
  return lines;
}

function AgentWorkloadCard({
  agent,
  summary,
  onOpenAttendance,
  onOpenMetric,
}: {
  agent: LiveAgentRow;
  summary: AgentPresenceDailySummary | null;
  onOpenAttendance: () => void;
  onOpenMetric: (metric: AgentMetricTab) => void;
}) {
  const sinceLine = formatAgentPresenceCardSubtitle(agent.presence, "Asia/Kolkata");
  const stale = agent.presence?.stale ?? false;
  const statusLabel = resolvePresenceDisplayLabel(agent.presence);
  const loggedOut = summary
    ? (summary.stillLoggedIn ?? summary.stillOnline)
      ? "Not logged out"
      : formatIstTimeShort(summary.logoutAt)
    : null;
  const overdueHot = agent.overdueResolution > 0;
  const alertPills: ReactNode[] = [];
  if (summary?.flags.lateLogin) {
    alertPills.push(
      <Badge key="late" variant="destructive" className="px-1.5 py-0 text-[10px] font-medium">
        Late login
      </Badge>,
    );
  }
  for (const s of summary?.flags.breakOverLimit ?? []) {
    alertPills.push(
      <Badge key={s} variant="outline" className="border-amber-500/50 px-1.5 py-0 text-[10px] font-medium">
        {s} over limit
      </Badge>,
    );
  }

  return (
    <div
      className={cn(
        "flex h-full flex-col overflow-hidden rounded-xl border shadow-sm transition",
        presenceCardClassName(agent.presence),
        stale && "ring-1 ring-dashed ring-muted-foreground/35",
      )}
    >
      <button
        type="button"
        onClick={onOpenAttendance}
        title={stale ? presenceStaleTitle(true) : undefined}
        className={cn(
          "flex w-full flex-col px-3 pt-3 pb-2 text-left",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
        )}
      >
        <div className="flex items-start justify-between gap-2">
          <p className="text-base font-semibold leading-tight tracking-tight">{agent.agentName}</p>
          <span className={cn(presenceBadgeClassName(statusLabel, stale), "shrink-0")}>{statusLabel}</span>
        </div>
        {sinceLine ? (
          <p
            className={cn(
              "mt-1 text-xs leading-snug capitalize",
              presenceCardSubtitleClassName(agent.presence),
            )}
          >
            {sinceLine}
          </p>
        ) : null}
        {summary ? (
          <p className="mt-1 text-[11px] text-muted-foreground">
            Shift:{" "}
            <span className="font-medium text-foreground">{summary.shiftDisplay ?? "No shift scheduled"}</span>
          </p>
        ) : null}

        {alertPills.length > 0 ? <div className="mt-2 flex flex-wrap gap-1">{alertPills}</div> : null}
      </button>

      <div className="grid grid-cols-3 gap-1.5 px-3 pb-2.5">
        <WorkloadMetric
          icon={<Inbox className="size-3 text-sky-600 dark:text-sky-400" aria-hidden />}
          dotClass="bg-sky-500"
          label="Backlog"
          value={formatNumber(agent.backlog)}
          onClick={() => onOpenMetric("backlog")}
        />
        <WorkloadMetric
          icon={<Clock className="size-3 text-amber-600 dark:text-amber-400" aria-hidden />}
          dotClass="bg-amber-500"
          label="Waiting"
          value={formatNumber(agent.waitingOnCustomer)}
          onClick={() => onOpenMetric("waiting")}
        />
        <WorkloadMetric
          icon={
            <AlertTriangle
              className={cn("size-3", overdueHot ? "text-destructive" : "text-muted-foreground/70")}
              aria-hidden
            />
          }
          dotClass={overdueHot ? "bg-destructive" : "bg-muted-foreground/40"}
          label="Overdue"
          value={formatNumber(agent.overdueResolution)}
          emphasize={overdueHot}
          onClick={() => onOpenMetric("overdue")}
        />
      </div>

      {summary ? (
        <details
          className="group border-t border-border/45 bg-background/20"
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
        >
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-1.5 text-[11px] font-medium text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
            <span>Login &amp; durations</span>
            <ChevronDown className="size-3.5 shrink-0 transition group-open:rotate-180" aria-hidden />
          </summary>
          <div className="space-y-1 px-3 pb-2.5 text-[11px] leading-relaxed text-muted-foreground">
            <p>
              Login: <span className="tabular-nums text-foreground">{formatIstTimeShort(summary.loginAt)}</span>
              <span className="mx-1.5 text-border">·</span>
              Logout: <span className="text-foreground">{loggedOut ?? "—"}</span>
            </p>
            <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-foreground">
              {statusDurationLines(summary).map(({ label, minutes }) => (
                <span key={label}>
                  {label}: <span className="tabular-nums">{formatDurationChip(minutes)}</span>
                </span>
              ))}
            </div>
          </div>
        </details>
      ) : null}
    </div>
  );
}

function WorkloadMetric({
  icon,
  dotClass,
  label,
  value,
  emphasize,
  onClick,
}: {
  icon: ReactNode;
  dotClass: string;
  label: string;
  value: string;
  emphasize?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className="flex flex-col items-center rounded-lg border border-border/35 bg-background/35 px-1.5 py-1.5 transition hover:border-primary/45 hover:bg-background/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      aria-label={`${label}: ${value} tickets. Open filtered ticket list.`}
    >
      <div className="mb-0.5 flex items-center gap-1 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
        <span className={cn("size-1.5 rounded-full", dotClass)} aria-hidden />
        {icon}
        <span>{label}</span>
      </div>
      <span
        className={cn(
          "text-lg font-semibold leading-none tabular-nums",
          emphasize ? "text-destructive" : "text-foreground",
        )}
      >
        {value}
      </span>
    </button>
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