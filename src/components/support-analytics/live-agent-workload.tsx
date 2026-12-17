import { Fragment, useMemo, useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { isSupportTeamAgentName } from "@/components/support-analytics/support-agent-roster";
import { formatSyncUpdatedAgo } from "@/components/support-analytics/support-sync-chip";
import { useQuery } from "@tanstack/react-query";
import { Info } from "lucide-react";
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
  presenceBadgeClassName,
  presenceCardClassName,
  presenceStaleTitle,
  formatPresenceLastCheckedIst,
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

type AgentCardSort = "name" | "frt_overdue" | "open" | "status";
type PresenceFilterChip = "all" | "online" | "lunch_break" | "meeting" | "offline" | "over_limit";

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

function agentTicketTotal(a: LiveAgentRow) {
  return a.statusOpen + a.waitingOnCustomer + (a.overdueFirstResponse ?? 0);
}

function agentHasNoShift(summary: AgentPresenceDailySummary | null | undefined, peerShift?: string) {
  const shiftLabel = summary?.shiftDisplay ?? peerShift;
  return !shiftLabel || shiftLabel === "No shift scheduled";
}

function agentIsSlim(a: LiveAgentRow, summary: AgentPresenceDailySummary | null, peerShift?: string) {
  return agentTicketTotal(a) === 0 && agentHasNoShift(summary, peerShift);
}

function matchesPresenceFilter(
  a: LiveAgentRow,
  summary: AgentPresenceDailySummary | null,
  filter: PresenceFilterChip,
): boolean {
  if (filter === "all") return true;
  if (filter === "over_limit") return (summary?.flags.breakOverLimit.length ?? 0) > 0;
  const label = resolvePresenceDisplayLabel(a.presence).toLowerCase();
  if (filter === "online") return label === "online" || label === "idle";
  if (filter === "lunch_break") return label === "lunch" || label === "break";
  if (filter === "meeting") return label === "meeting" || label === "training" || label === "management task";
  if (filter === "offline") return label === "unavailable" || label === "unknown";
  return true;
}

function currentStatusDuration(
  presence: LiveAgentRow["presence"],
  liveSummary: AgentPresenceDailySummary | null,
  nowMs: number,
): { label: string; minutes: number } | null {
  if (!presence && !liveSummary) return null;
  const label = resolvePresenceDisplayLabel(presence);
  const openSeg = liveSummary?.timeline.find((s) => !s.end);
  let startMs: number | null = null;
  if (openSeg) startMs = new Date(openSeg.start).getTime();
  else if (presence?.updatedAt) startMs = new Date(presence.updatedAt).getTime();
  if (startMs == null || Number.isNaN(startMs)) return { label, minutes: 0 };
  const minutes = Math.max(0, Math.round((nowMs - startMs) / 60_000));
  return { label, minutes };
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
  const [cardSort, setCardSort] = useState<AgentCardSort>("frt_overdue");
  const [presenceFilter, setPresenceFilter] = useState<PresenceFilterChip>("all");
  const [othersOpen, setOthersOpen] = useState(false);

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

  const presenceFetchedAt = useMemo(() => {
    let max = 0;
    for (const a of data?.agents ?? []) {
      const raw = a.presence?.fetchedAt ?? a.presence?.updatedAt;
      if (raw) max = Math.max(max, new Date(raw).getTime());
    }
    return max > 0 ? new Date(max).toISOString() : null;
  }, [data?.agents]);

  const presenceAgeMins = presenceFetchedAt
    ? Math.floor((nowMs - new Date(presenceFetchedAt).getTime()) / 60_000)
    : null;

  const { supportAgents, otherAgents, filterCounts } = useMemo(() => {
    const empty = {
      supportAgents: [] as LiveAgentRow[],
      otherAgents: [] as LiveAgentRow[],
      filterCounts: { online: 0, lunch_break: 0, meeting: 0, offline: 0, over_limit: 0 },
    };
    if (!data?.agents) return empty;

    const counts = { online: 0, lunch_break: 0, meeting: 0, offline: 0, over_limit: 0 };
    const support: LiveAgentRow[] = [];
    const others: LiveAgentRow[] = [];

    for (const a of data.agents) {
      if (isExcludedAgentName(a.agentName)) continue;
      const fd = a.agentFreshdeskId;
      const summary = fd != null ? summaryByFd.map.get(fd) ?? null : null;
      if (matchesPresenceFilter(a, summary, "online")) counts.online += 1;
      if (matchesPresenceFilter(a, summary, "lunch_break")) counts.lunch_break += 1;
      if (matchesPresenceFilter(a, summary, "meeting")) counts.meeting += 1;
      if (matchesPresenceFilter(a, summary, "offline")) counts.offline += 1;
      if (matchesPresenceFilter(a, summary, "over_limit")) counts.over_limit += 1;
      if (!matchesPresenceFilter(a, summary, presenceFilter)) continue;
      (isSupportTeamAgentName(a.agentName) ? support : others).push(a);
    }

    const sortList = (rows: LiveAgentRow[]) => {
      rows.sort((a, b) => {
        if (cardSort === "frt_overdue") {
          return (b.overdueFirstResponse ?? 0) - (a.overdueFirstResponse ?? 0) || a.agentName.localeCompare(b.agentName);
        }
        if (cardSort === "open") return b.statusOpen - a.statusOpen || a.agentName.localeCompare(b.agentName);
        if (cardSort === "status") {
          const ra = statusSortRank(resolvePresenceDisplayLabel(a.presence));
          const rb = statusSortRank(resolvePresenceDisplayLabel(b.presence));
          return ra - rb || a.agentName.localeCompare(b.agentName);
        }
        return a.agentName.localeCompare(b.agentName);
      });
    };
    sortList(support);
    sortList(others);
    return { supportAgents: support, otherAgents: others, filterCounts: counts };
  }, [data?.agents, presenceFilter, cardSort, summaryByFd]);

  const agents = useMemo(() => [...supportAgents, ...otherAgents], [supportAgents, otherAgents]);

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
                  title="Workload coverage note"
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
          <Select value={cardSort} onValueChange={(v) => setCardSort(v as AgentCardSort)}>
            <SelectTrigger className="h-8 w-[9.5rem] text-xs" aria-label="Sort agents">
              <SelectValue placeholder="Sort" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="name">Name</SelectItem>
              <SelectItem value="frt_overdue">FRT overdue first</SelectItem>
              <SelectItem value="open">Open first</SelectItem>
              <SelectItem value="status">Status</SelectItem>
            </SelectContent>
          </Select>
          <Input
            id="presence-date"
            type="date"
            className="h-8 w-[10.5rem] text-xs"
            value={dateIst}
            onChange={(e) => setDateIst(e.target.value || calendarDateIst())}
            aria-label="Presence date IST"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: "all" as const, label: "All" },
              { id: "online" as const, label: "Online", count: filterCounts.online },
              { id: "lunch_break" as const, label: "Lunch / break", count: filterCounts.lunch_break },
              { id: "meeting" as const, label: "Meeting", count: filterCounts.meeting },
              { id: "offline" as const, label: "Offline", count: filterCounts.offline },
              { id: "over_limit" as const, label: "Over limit", count: filterCounts.over_limit, risk: true },
            ] as const
          ).map((chip) => (
            <button
              key={chip.id}
              type="button"
              onClick={() => setPresenceFilter(chip.id)}
              className={cn(
                "rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
                presenceFilter === chip.id
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-border text-muted-foreground hover:bg-muted/50",
                "risk" in chip && chip.risk && chip.count > 0 && presenceFilter !== chip.id && "border-destructive/30 text-destructive",
              )}
            >
              {chip.label}
              {"count" in chip && chip.count != null ? (
                <span className={cn("ml-1 tabular-nums", chip.count === 0 && "opacity-40")}>{chip.count}</span>
              ) : null}
            </button>
          ))}
        </div>
        <p
          className={cn(
            "text-xs tabular-nums",
            presenceAgeMins != null && presenceAgeMins > 10 ? "font-medium text-amber-800 dark:text-amber-300" : "text-muted-foreground",
          )}
        >
          {presenceFetchedAt ? `Presence ${formatSyncUpdatedAgo(presenceFetchedAt, nowMs).replace("Updated ", "")}` : "Presence —"}
          {presenceAgeMins != null && presenceAgeMins > 15 && presenceFetchedAt
            ? ` · Status may be stale · last checked ${formatPresenceLastCheckedIst(presenceFetchedAt) ?? "—"}`
            : presenceAgeMins != null && presenceAgeMins > 15
              ? " · Status may be stale"
              : ""}
        </p>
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
              {presenceFilter !== "all" ? "No agents match this filter." : "No agents to display."}
            </p>
          ) : (
            <>
              <AgentRosterSection
                title="Support team"
                defaultOpen
                agents={supportAgents}
                summaryByFd={summaryByFd}
                nowMs={nowMs}
                setDetailAgent={setDetailAgent}
                openAgentExplorer={openAgentExplorer}
              />
              <AgentRosterSection
                title="Others"
                defaultOpen={false}
                agents={otherAgents}
                summaryByFd={summaryByFd}
                nowMs={nowMs}
                setDetailAgent={setDetailAgent}
                openAgentExplorer={openAgentExplorer}
                collapsible
                open={othersOpen}
                onOpenChange={setOthersOpen}
              />
            </>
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

function AgentRosterSection({
  title,
  agents,
  summaryByFd,
  nowMs,
  setDetailAgent,
  openAgentExplorer,
  defaultOpen,
  collapsible,
  open,
  onOpenChange,
}: {
  title: string;
  agents: LiveAgentRow[];
  summaryByFd: {
    map: Map<number, AgentPresenceDailySummary | null>;
    allowed: Map<number, boolean>;
    shiftDisplay: Map<number, string>;
  };
  nowMs: number;
  setDetailAgent: (a: LiveAgentRow) => void;
  openAgentExplorer: (a: LiveAgentRow, metric?: AgentMetricTab) => void;
  defaultOpen?: boolean;
  collapsible?: boolean;
  open?: boolean;
  onOpenChange?: (o: boolean) => void;
}) {
  const [internalOpen, setInternalOpen] = useState(defaultOpen ?? true);
  const sectionOpen = collapsible ? (open ?? internalOpen) : true;
  const setSectionOpen = collapsible ? (onOpenChange ?? setInternalOpen) : () => undefined;
  if (!agents.length) return null;

  return (
    <div className="space-y-2">
      <button
        type="button"
        className="flex w-full items-center gap-2 text-left"
        onClick={() => collapsible && setSectionOpen(!sectionOpen)}
        disabled={!collapsible}
      >
        {collapsible ? (
          sectionOpen ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />
        ) : null}
        <h4 className="text-sm font-semibold">
          {title} <span className="font-normal text-muted-foreground">({agents.length})</span>
        </h4>
      </button>
      {sectionOpen ? (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {agents.map((a) => {
            const fd = a.agentFreshdeskId;
            const summary = fd != null ? summaryByFd.map.get(fd) ?? null : null;
            const detailAllowed = fd != null ? (summaryByFd.allowed.get(fd) ?? false) : false;
            const peerShift = fd != null ? summaryByFd.shiftDisplay.get(fd) : undefined;
            if (agentIsSlim(a, summary, peerShift)) {
              return (
                <AgentSlimRow
                  className="sm:col-span-2 xl:col-span-3"
                  key={String(a.agentFreshdeskId)}
                  agent={a}
                  statusLine={currentStatusDuration(a.presence, summary, nowMs)}
                  onOpenMetric={(m) => openAgentExplorer(a, m)}
                />
              );
            }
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
        </div>
      ) : null}
    </div>
  );
}

function AgentSlimRow({
  agent,
  statusLine,
  onOpenMetric,
  className,
}: {
  agent: LiveAgentRow;
  statusLine: { label: string; minutes: number } | null;
  onOpenMetric: (m: AgentMetricTab) => void;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/60 bg-card/50 px-3 py-2", className)}>
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">{agent.agentName}</p>
        {statusLine ? (
          <p className="text-xs text-muted-foreground">
            {statusLine.label} · {formatDurationHm(statusLine.minutes)}
          </p>
        ) : null}
      </div>
      <div className="flex gap-2 text-xs tabular-nums">
        <button type="button" className={cn("hover:underline", agent.statusOpen === 0 && "opacity-40")} onClick={() => onOpenMetric("open")}>
          O {formatNumber(agent.statusOpen)}
        </button>
        <button type="button" className={cn("hover:underline", agent.waitingOnCustomer === 0 && "opacity-40")} onClick={() => onOpenMetric("waiting")}>
          W {formatNumber(agent.waitingOnCustomer)}
        </button>
        <button
          type="button"
          className={cn(
            "hover:underline",
            (agent.overdueFirstResponse ?? 0) === 0 && "opacity-40",
            (agent.overdueFirstResponse ?? 0) > 0 && "text-destructive",
          )}
          onClick={() => onOpenMetric("frt_overdue")}
        >
          FRT {formatNumber(agent.overdueFirstResponse ?? 0)}
        </button>
      </div>
    </div>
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
  const stale = agent.presence?.stale ?? false;
  const liveSummary = summary ? applyPresenceLiveTotals(summary, nowMs, agent.presence) : null;
  const statusLine = currentStatusDuration(agent.presence, liveSummary, nowMs);
  const overLimit = stale ? [] : (summary?.flags.breakOverLimit ?? []);
  const loginLabel = liveSummary?.loginAt ? formatIstClock(liveSummary.loginAt) : "—";
  const logoutLabel = liveSummary
    ? (liveSummary.stillLoggedIn ?? liveSummary.stillOnline)
      ? "Still online"
      : liveSummary.logoutAt
        ? formatIstClock(liveSummary.logoutAt)
        : "—"
    : "—";
  const frtOverdueHot = (agent.overdueFirstResponse ?? 0) > 0;
  const durationChips = liveSummary ? cardStatusDurationChips(liveSummary) : [];
  const hasDurations = durationChips.length > 0;

  const headerInner = (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="min-w-0 text-base font-semibold leading-tight tracking-tight">{agent.agentName}</p>
        {statusLine ? (
          <span className={cn(presenceBadgeClassName(statusLine.label, stale), "shrink-0 text-xs")}>
            {statusLine.label} · {formatDurationHm(statusLine.minutes)}
          </span>
        ) : null}
      </div>
      {stale ? (
        <p className="mt-1 text-[10px] text-muted-foreground">
          {presenceStaleTitle(true, agent.presence?.fetchedAt) ?? "Status may be stale"}
        </p>
      ) : null}
      {summary?.flags.lateLogin ? (
        <Badge variant="destructive" className="mt-1 px-1.5 py-0 text-[10px] font-medium">
          Late login
        </Badge>
      ) : null}
      {overLimit.length > 0 ? (
        <div className="mt-1 flex flex-wrap gap-1">
          {overLimit.map((s) => (
            <Badge key={s} variant="outline" className="border-destructive/40 px-1.5 py-0 text-[10px] font-medium text-destructive">
              {s === "Training" ? "Management Task" : s} over limit
            </Badge>
          ))}
        </div>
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
        "flex h-full min-h-[12rem] flex-col overflow-hidden rounded-xl border shadow-sm transition-shadow",
        presenceCardClassName(agent.presence),
        stale && "ring-1 ring-dashed ring-muted-foreground/35",
        attendanceAllowed && "hover:shadow-md",
      )}
    >
      {attendanceAllowed ? (
        <button
          type="button"
          onClick={onOpenAttendance}
          title={stale ? presenceStaleTitle(true, agent.presence?.fetchedAt) : "Open daily attendance"}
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

      <div className="flex flex-wrap items-center gap-3 px-4 pb-3 text-sm">
        <WorkloadMetric
          dotClass="bg-sky-500"
          label="Open"
          value={formatNumber(agent.statusOpen)}
          onClick={() => onOpenMetric("open")}
        />
        <WorkloadMetric
          dotClass="bg-amber-500"
          label="Waiting"
          value={formatNumber(agent.waitingOnCustomer)}
          onClick={() => onOpenMetric("waiting")}
        />
        <WorkloadMetric
          dotClass={frtOverdueHot ? "bg-destructive" : "bg-muted-foreground/40"}
          label="FRT overdue"
          value={formatNumber(agent.overdueFirstResponse ?? 0)}
          emphasize={frtOverdueHot}
          onClick={() => onOpenMetric("frt_overdue")}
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
  dotClass,
  label,
  value,
  emphasize,
  onClick,
}: {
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
      className="inline-flex items-center gap-1.5 rounded-md px-1 py-0.5 transition hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      aria-label={`${label}: ${value} tickets. Open filtered ticket list.`}
    >
      <span className={cn("size-1.5 rounded-full", dotClass)} aria-hidden />
      <span className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">{label}</span>
      <span className={cn("font-semibold tabular-nums", emphasize ? "text-destructive" : "text-foreground")}>{value}</span>
    </button>
  );
}
