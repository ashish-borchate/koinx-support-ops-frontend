import { Fragment, useMemo, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, Clock, Inbox, Info } from "lucide-react";
import { LoadingBlock, ErrorBlock } from "@/components/bits";
import { formatNumber } from "@/lib/format";
import { api } from "@/lib/api";
import { STALE } from "@/lib/query-client";
import { cn } from "@/lib/utils";
import { calendarDateIst } from "@/lib/ist-date";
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
import {
  applyPresenceLiveTotals,
  AttendanceTimelineBar,
  formatDurationHm,
  formatIstClock,
  useMinuteTicker,
  cardStatusDurationChips,
} from "@/components/support-analytics/presence-attendance-shared";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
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

type AgentCardSort = "name" | "overdue" | "open" | "status";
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

export function SupportAnalyticsLiveAgentWorkload({
  onExplore,
  showSectionTitle = true,
}: {
  onExplore: (req: SupportAnalyticsTicketExplorerRequest) => void;
  /** When false, omit duplicate heading (e.g. dedicated workload tab). */
  showSectionTitle?: boolean;
}) {
  const [dateIst, setDateIst] = useState(() => calendarDateIst());
  const [detailAgent, setDetailAgent] = useState<LiveAgentRow | null>(null);
  const [cardSort, setCardSort] = useState<AgentCardSort>("name");
  const [cardFilter, setCardFilter] = useState<AgentCardFilter>("all");

  const nowMs = useMinuteTicker();

  const workload = useQuery({
    queryKey: ["support-analytics", "live-agents", "list"],
    queryFn: () => api<LiveAgentWorkload>("/api/support-analytics/live/agents"),
    staleTime: STALE.operational,
    refetchInterval: 60_000,
  });

  const presenceDaily = useQuery({
    queryKey: ["support-analytics", "presence-daily", dateIst],
    queryFn: () => api<PresenceDailyPayload>(`/api/support-analytics/presence/daily?dateIst=${dateIst}`),
    staleTime: STALE.operational,
    refetchInterval: 60_000,
  });

  const data = workload.data;
  const summaryByFd = useMemo(() => {
    const map = new Map<number, AgentPresenceDailySummary | null>();
    const allowed = new Map<number, boolean>();
    const shiftDisplay = new Map<number, string>();
    for (const row of presenceDaily.data?.agents ?? []) {
      map.set(row.freshdeskAgentId, row.summary);
      allowed.set(row.freshdeskAgentId, row.presenceDetailAllowed);
      shiftDisplay.set(row.freshdeskAgentId, row.shiftDisplay);
    }
    return { map, allowed, shiftDisplay };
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
      if (cardSort === "open") return b.statusOpen - a.statusOpen || a.agentName.localeCompare(b.agentName);
      if (cardSort === "status") {
        const ra = statusSortRank(resolvePresenceDisplayLabel(a.presence));
        const rb = statusSortRank(resolvePresenceDisplayLabel(b.presence));
        return ra - rb || a.agentName.localeCompare(b.agentName);
      }
      return a.agentName.localeCompare(b.agentName);
    });
    return sorted;
  }, [data?.agents, cardFilter, cardSort, presenceDaily.data]);

  function openAgentExplorer(agent: LiveAgentRow, initialMetric: AgentMetricTab = "open") {
    const tabs = agentFilterTabs(agent);
    const initialTabKey = workloadMetricTabKey(initialMetric);
    const tab = tabs.find((t) => t.key === initialTabKey) ?? tabs[0];
    const baseQuery = {
      responderFreshdeskId: agentFreshdeskIdParam(agent.agentFreshdeskId),
      limit: "500",
    };
    onExplore({
      source: "live",
      title: agent.agentName,
      exportFileName: `live-agent-${agentFreshdeskIdParam(agent.agentFreshdeskId)}.csv`,
      filterTabs: tabs,
      initialTabKey: tab?.key ?? "open",
      queryParams:
        tab?.queryParams ?? {
          kind: "open",
          ...baseQuery,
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
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 items-center gap-2">
          {showSectionTitle ? (
            <h3 className="text-base font-semibold tracking-tight text-foreground">Current Agent Workload</h3>
          ) : null}
          {data?.note ? (
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  className="shrink-0 text-muted-foreground"
                  aria-label="Workload coverage note"
                >
                  <Info className="size-4" />
                </Button>
              </PopoverTrigger>
              <PopoverContent align="start" className="max-w-md text-xs leading-relaxed">
                {data.note}
              </PopoverContent>
            </Popover>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Label htmlFor="agent-sort" className="sr-only">
            Sort
          </Label>
          <Select value={cardSort} onValueChange={(v) => setCardSort(v as AgentCardSort)}>
            <SelectTrigger id="agent-sort" className="h-9 w-[10.5rem] text-sm" aria-label="Sort agents">
              <SelectValue placeholder="Sort" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="name">Name</SelectItem>
              <SelectItem value="overdue">Overdue (high first)</SelectItem>
              <SelectItem value="open">Open (high first)</SelectItem>
              <SelectItem value="status">Status</SelectItem>
            </SelectContent>
          </Select>
          <Select value={cardFilter} onValueChange={(v) => setCardFilter(v as AgentCardFilter)}>
            <SelectTrigger className="h-9 w-[9.5rem] text-sm" aria-label="Filter agents">
              <SelectValue placeholder="Filter" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All agents</SelectItem>
              <SelectItem value="overdue">Has overdue</SelectItem>
              <SelectItem value="late_login">Late login</SelectItem>
            </SelectContent>
          </Select>
          <Label htmlFor="presence-date" className="sr-only">
            Presence date (IST)
          </Label>
          <Input
            id="presence-date"
            type="date"
            className="h-9 w-[11.5rem] text-sm"
            value={dateIst}
            onChange={(e) => setDateIst(e.target.value || calendarDateIst())}
            aria-label="Presence date IST"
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
            <p className="text-sm text-muted-foreground">
              {cardFilter !== "all" ? "No agents match this filter." : "No agents to display."}
            </p>
          ) : (
            <AgentCardGrid>
              {agents.map((a) => {
                const fd = a.agentFreshdeskId;
                const summary = fd != null ? summaryByFd.map.get(fd) ?? null : null;
                const detailAllowed = fd != null ? (summaryByFd.allowed.get(fd) ?? false) : false;
                const peerShift = fd != null ? summaryByFd.shiftDisplay.get(fd) : undefined;
                return (
                  <AgentWorkloadCard
                    key={String(a.agentFreshdeskId)}
                    agent={a}
                    summary={detailAllowed ? summary : null}
                    peerShiftDisplay={peerShift}
                    nowMs={nowMs}
                    attendanceAllowed={detailAllowed && Boolean(summary)}
                    onOpenAttendance={() => setDetailAgent(a)}
                    onOpenMetric={(metric) => openAgentExplorer(a, metric)}
                  />
                );
              })}
            </AgentCardGrid>
          )}
        </>
      ) : null}

      <PresenceDetailDialog
        open={Boolean(detailAgent && detailSummary)}
        onOpenChange={(open) => {
          if (!open) setDetailAgent(null);
        }}
        agentName={detailAgent?.agentName ?? ""}
        summary={detailSummary}
        livePresence={detailAgent?.presence ?? null}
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
  return (
    <div className="grid grid-cols-1 items-stretch gap-3 sm:grid-cols-2 xl:grid-cols-3">{children}</div>
  );
}

function AgentWorkloadCard({
  agent,
  summary,
  peerShiftDisplay,
  nowMs,
  attendanceAllowed,
  onOpenAttendance,
  onOpenMetric,
}: {
  agent: LiveAgentRow;
  summary: AgentPresenceDailySummary | null;
  peerShiftDisplay?: string;
  nowMs: number;
  attendanceAllowed: boolean;
  onOpenAttendance: () => void;
  onOpenMetric: (metric: AgentMetricTab) => void;
}) {
  const sinceLine = formatAgentPresenceCardSubtitle(agent.presence, "Asia/Kolkata");
  const stale = agent.presence?.stale ?? false;
  const statusLabel = resolvePresenceDisplayLabel(agent.presence);
  const liveSummary = summary ? applyPresenceLiveTotals(summary, nowMs, agent.presence) : null;
  const loginLabel = liveSummary?.loginAt ? formatIstClock(liveSummary.loginAt) : "—";
  const logoutLabel = liveSummary
    ? (liveSummary.stillLoggedIn ?? liveSummary.stillOnline)
      ? "Still online"
      : liveSummary.logoutAt
        ? formatIstClock(liveSummary.logoutAt)
        : "—"
    : "—";
  const overdueHot = agent.overdueResolution > 0;
  const durationChips = liveSummary ? cardStatusDurationChips(liveSummary) : [];
  const hasDurations = durationChips.length > 0;

  const headerInner = (
    <>
      <div className="flex items-start justify-between gap-2">
        <p className="min-w-0 text-base font-semibold leading-tight tracking-tight">{agent.agentName}</p>
        <div className="flex max-w-[58%] flex-wrap items-center justify-end gap-1">
          {summary?.flags.lateLogin ? (
            <Badge variant="destructive" className="px-1.5 py-0 text-[10px] font-medium whitespace-nowrap">
              Late login
            </Badge>
          ) : null}
          <span className={cn(presenceBadgeClassName(statusLabel, stale), "shrink-0")}>{statusLabel}</span>
        </div>
      </div>
      {summary && (summary.flags.breakOverLimit.length ?? 0) > 0 ? (
        <div className="mt-2 flex flex-wrap gap-1">
          {summary.flags.breakOverLimit.map((s) => (
            <Badge key={s} variant="outline" className="border-amber-500/50 px-1.5 py-0 text-[10px] font-medium">
              {s === "Training" ? "Management Task" : s} over limit
            </Badge>
          ))}
        </div>
      ) : null}
      {sinceLine ? (
        <p className={cn("mt-1.5 text-xs leading-snug text-muted-foreground", presenceCardSubtitleClassName(agent.presence))}>
          {sinceLine}
        </p>
      ) : null}
      {(() => {
        const shiftLabel = summary?.shiftDisplay ?? peerShiftDisplay;
        if (!shiftLabel) return null;
        return (
          <p className="mt-1 text-xs text-muted-foreground">
            {shiftLabel !== "No shift scheduled" ? `Shift ${shiftLabel}` : "No shift scheduled"}
          </p>
        );
      })()}
    </>
  );

  return (
    <div
      className={cn(
        "flex h-full min-h-[15rem] flex-col overflow-hidden rounded-xl border shadow-sm transition-shadow",
        presenceCardClassName(agent.presence),
        stale && "ring-1 ring-dashed ring-muted-foreground/35",
        attendanceAllowed && "hover:shadow-md",
      )}
    >
      {attendanceAllowed ? (
        <button
          type="button"
          onClick={onOpenAttendance}
          title={stale ? presenceStaleTitle(true) : "Open daily attendance"}
          className={cn(
            "flex w-full cursor-pointer flex-col px-4 pt-4 pb-3 text-left",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
          )}
        >
          {headerInner}
        </button>
      ) : (
        <div className="flex flex-col px-4 pt-4 pb-3">{headerInner}</div>
      )}

      <div className="grid grid-cols-3 gap-2 px-4 pb-3">
        <WorkloadMetric
          icon={<Inbox className="size-3 text-sky-600 dark:text-sky-400" aria-hidden />}
          dotClass="bg-sky-500"
          label="Open"
          value={formatNumber(agent.statusOpen)}
          onClick={() => onOpenMetric("open")}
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

      {liveSummary && attendanceAllowed ? (
        <div className="mt-auto border-t border-border/45 bg-background/25 px-4 py-3">
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div>
              <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">Login</p>
              <p className={cn("mt-0.5 tabular-nums whitespace-nowrap", loginLabel === "—" ? "text-muted-foreground" : "font-medium")}>
                {loginLabel}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">Logout</p>
              <p className="mt-0.5 tabular-nums whitespace-nowrap font-medium">{logoutLabel}</p>
            </div>
          </div>
          <div className="mt-3">
            <AttendanceTimelineBar summary={liveSummary} heightClass="h-1.5" showTicks={false} />
          </div>
          {hasDurations ? (
            <div className="mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[10px] tabular-nums text-muted-foreground">
              {durationChips.map(({ label, minutes }, idx) => (
                <Fragment key={label}>
                  {idx > 0 ? <span className="text-border">·</span> : null}
                  <span className="whitespace-nowrap">
                    <span className="text-foreground/90">{label}</span> {formatDurationHm(minutes)}
                  </span>
                </Fragment>
              ))}
            </div>
          ) : null}
        </div>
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
      className="flex flex-col items-center rounded-lg border border-border/35 bg-background/35 px-2 py-2 transition hover:border-primary/45 hover:bg-background/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      aria-label={`${label}: ${value} tickets. Open filtered ticket list.`}
    >
      <div className="mb-0.5 flex items-center gap-1 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
        <span className={cn("size-1.5 rounded-full", dotClass)} aria-hidden />
        {icon}
        <span>{label}</span>
      </div>
      <span
        className={cn(
          "text-xl font-semibold leading-none tabular-nums",
          emphasize ? "text-destructive" : "text-foreground",
        )}
      >
        {value}
      </span>
    </button>
  );
}
