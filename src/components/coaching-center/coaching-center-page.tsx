import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { LayoutGrid, Plus, Table2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Empty, ErrorBlock, LoadingBlock, PageHeader } from "@/components/bits";
import { FilterChips } from "@/components/design/filter-chips";
import { StatTile } from "@/components/design/stat-tile";
import { TruncatedHoverField } from "@/components/truncated-hover-field";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CoachingDetailDrawer } from "./coaching-detail-drawer";
import { dueChip, formatCoachingDate, sourceKind } from "./format";
import type { CoachingFlow, CoachingPeriod, CoachingRecord, CoachingListResponse, FlowKey } from "./types";

const PERIOD_OPTIONS: { value: CoachingPeriod; label: string }[] = [
  { value: "all", label: "All time" },
  { value: "today", label: "Today" },
  { value: "yesterday", label: "Yesterday" },
  { value: "this_week", label: "This week" },
  { value: "last_week", label: "Last week" },
  { value: "this_month", label: "This month" },
  { value: "last_month", label: "Last month" },
];

const STATUS_OPTIONS = [
  { value: "all", label: "All status" },
  { value: "Needs Triage", label: "Needs triage" },
  { value: "Pending", label: "Open" },
  { value: "In Progress", label: "In progress" },
  { value: "Pending Acknowledgement", label: "Awaiting ack" },
  { value: "Completed", label: "Completed" },
  { value: "Not Needed", label: "Not needed" },
];

const SOURCE_OPTIONS = [
  { value: "all", label: "All sources" },
  { value: "qa", label: "QA" },
  { value: "negative_review", label: "DSAT" },
  { value: "manual", label: "Manual" },
];

function AgentBubble({ name }: { name: string }) {
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();
  return (
    <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[10px] font-semibold text-primary">
      {initials || "?"}
    </span>
  );
}

function boardBucket(status: string): "triage" | "open" | "awaiting" | "completed" | "other" {
  if (status === "Needs Triage") return "triage";
  if (status === "Pending" || status === "In Progress") return "open";
  if (status === "Pending Acknowledgement" || status === "Acknowledgement Disputed") return "awaiting";
  if (status === "Completed") return "completed";
  return "other";
}

function matchesFlow(row: CoachingRecord, flow: FlowKey): boolean {
  if (flow === "all") return true;
  if (flow === "needs_triage") return row.status === "Needs Triage";
  if (flow === "open") return row.status === "Pending" || row.status === "In Progress";
  if (flow === "awaiting_ack") return row.status === "Pending Acknowledgement" || row.status === "Acknowledgement Disputed";
  if (flow === "completed") return row.status === "Completed";
  if (flow === "overdue") return row.coachSla === "overdue" || row.ackSla === "overdue";
  if (flow === "due_soon") return row.coachSla === "due-soon" || row.ackSla === "due-soon";
  return true;
}

type SortKey = "agent" | "category" | "source" | "owner" | "due" | "status";

export function CoachingCenterPage() {
  const { can, canMutate } = useAuth();
  const teamView = can("coaching.view_team") || can("coaching.manage");
  const agentView = !teamView && can("coaching.view_own");
  const [params, setParams] = useSearchParams();
  const [status, setStatus] = useState("all");
  const [agent, setAgent] = useState("all");
  const [source, setSource] = useState("all");
  const [owner, setOwner] = useState("all");
  const [period, setPeriod] = useState<CoachingPeriod>("this_month");
  const [flowKey, setFlowKey] = useState<FlowKey>("all");
  const [viewMode, setViewMode] = useState<"board" | "table">("board");
  const [completedOpen, setCompletedOpen] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>("due");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [drawerId, setDrawerId] = useState<string | null>(params.get("id"));
  const [createOpen, setCreateOpen] = useState(false);

  useEffect(() => {
    const id = params.get("id");
    if (id) setDrawerId(id);
  }, [params]);

  const query = useQuery({
    queryKey: ["coaching", status, agent, source, owner, period],
    queryFn: () => {
      const q = new URLSearchParams();
      if (period !== "all") q.set("period", period);
      if (status !== "all") q.set("status", status);
      if (agent !== "all") q.set("agentId", agent);
      if (source !== "all") q.set("sourceType", source);
      if (owner !== "all") q.set("ownerId", owner);
      return api<CoachingListResponse>(`/api/coaching?${q.toString()}`);
    },
  });

  const owners = useQuery({
    queryKey: ["coaching-owners"],
    queryFn: () => api<{ owners: { id: string; name: string }[] }>("/api/coaching/owners"),
    enabled: canMutate("coaching.create"),
  });

  const agents = useMemo(() => {
    const map = new Map<string, string>();
    for (const row of query.data?.records || []) map.set(row.agentId, row.agentName);
    return [...map.entries()].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
  }, [query.data]);

  const ownerOptions = useMemo(() => {
    const opts = [{ value: "all", label: "All owners" }];
    if (teamView) opts.push({ value: "unassigned", label: "Unassigned" });
    for (const o of owners.data?.owners || []) opts.push({ value: o.id, label: o.name });
    return opts;
  }, [owners.data, teamView]);

  const flow: CoachingFlow = query.data?.flow ?? {
    needsTriage: 0,
    open: 0,
    awaitingAck: 0,
    completed: 0,
    overdue: 0,
    dueSoon: 0,
  };

  const filtered = useMemo(() => {
    let rows = query.data?.records || [];
    if (status === "all") rows = rows.filter((r) => r.status !== "Not Needed");
    rows = rows.filter((r) => matchesFlow(r, flowKey));
    return rows;
  }, [query.data, status, flowKey]);

  const sortedTable = useMemo(() => {
    const rows = [...filtered];
    const dir = sortDir === "asc" ? 1 : -1;
    rows.sort((a, b) => {
      const pick = (k: SortKey, r: CoachingRecord) => {
        switch (k) {
          case "agent":
            return r.agentName;
          case "category":
            return r.category;
          case "source":
            return sourceKind(r.sourceType);
          case "owner":
            return r.ownerName || "";
          case "due":
            return r.dueAt;
          case "status":
            return r.status;
        }
      };
      return pick(sortKey, a).localeCompare(pick(sortKey, b)) * dir;
    });
    return rows;
  }, [filtered, sortKey, sortDir]);

  const boardCols = useMemo(() => {
    const cols = { triage: [] as CoachingRecord[], open: [] as CoachingRecord[], awaiting: [] as CoachingRecord[], completed: [] as CoachingRecord[] };
    for (const row of filtered) {
      const b = boardBucket(row.status);
      if (b === "triage") cols.triage.push(row);
      else if (b === "open") cols.open.push(row);
      else if (b === "awaiting") cols.awaiting.push(row);
      else if (b === "completed") cols.completed.push(row);
    }
    return cols;
  }, [filtered]);

  const insights = query.data?.insights;
  const selected = query.data?.records.find((r) => r.id === drawerId) || null;

  const openRecord = (id: string) => {
    setDrawerId(id);
    setParams({ id });
  };

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortKey(key);
      setSortDir(key === "due" ? "asc" : "asc");
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={teamView ? "Coaching Center" : "My Coaching"}
        description={
          agentView
            ? "Your coaching sessions, feedback, and follow-up actions."
            : "Coaching queue from QA deductions, DSAT reviews, and manual entries (support agents)."
        }
        className="mb-2"
        action={
          canMutate("coaching.create") ? (
            <Button size="sm" className="h-9 gap-1.5" onClick={() => setCreateOpen(true)}>
              <Plus className="size-4" />
              New coaching
            </Button>
          ) : null
        }
      />

      <div className="space-y-2 rounded-xl border bg-card/60 p-3 shadow-[var(--shadow-card)]">
        <CoachingFiltersBar
          teamView={teamView}
          status={status}
          setStatus={setStatus}
          agent={agent}
          setAgent={setAgent}
          agents={agents}
          source={source}
          setSource={setSource}
          owner={owner}
          setOwner={setOwner}
          ownerOptions={ownerOptions}
          period={period}
          setPeriod={setPeriod}
        />
      </div>

      {query.isLoading ? <LoadingBlock /> : null}
      {query.isError ? <ErrorBlock message={query.error.message} /> : null}

      {query.data ? (
        <>
          <CoachingFlowStrip flow={flow} flowKey={flowKey} setFlowKey={setFlowKey} />

          <CoachingViewToolbar viewMode={viewMode} setViewMode={setViewMode} count={filtered.length} />

          {filtered.length === 0 ? (
            <Empty title="No coaching in this view" body="Adjust filters, flow step, or date range." />
          ) : viewMode === "board" ? (
            <CoachingBoard
              cols={boardCols}
              completedOpen={completedOpen}
              setCompletedOpen={setCompletedOpen}
              onOpen={openRecord}
              teamView={teamView}
            />
          ) : (
            <CoachingTable
              rows={sortedTable}
              sortKey={sortKey}
              sortDir={sortDir}
              toggleSort={toggleSort}
              onOpen={openRecord}
              teamView={teamView}
            />
          )}

          {teamView && insights ? <InsightsRow insights={insights} /> : null}
        </>
      ) : null}

      <CoachingDetailDrawer
        recordId={drawerId}
        fallback={selected}
        open={Boolean(drawerId)}
        onClose={() => {
          setDrawerId(null);
          setParams({});
        }}
      />

      {canMutate("coaching.create") ? (
        <CreateCoachingDialog
          open={createOpen}
          onOpenChange={setCreateOpen}
          categories={query.data?.categories || []}
          owners={owners.data?.owners || []}
        />
      ) : null}
    </div>
  );
}

function CoachingFiltersBar({
  teamView,
  status,
  setStatus,
  agent,
  setAgent,
  agents,
  source,
  setSource,
  owner,
  setOwner,
  ownerOptions,
  period,
  setPeriod,
}: {
  teamView: boolean;
  status: string;
  setStatus: (v: string) => void;
  agent: string;
  setAgent: (v: string) => void;
  agents: { id: string; name: string }[];
  source: string;
  setSource: (v: string) => void;
  owner: string;
  setOwner: (v: string) => void;
  ownerOptions: { value: string; label: string }[];
  period: CoachingPeriod;
  setPeriod: (v: CoachingPeriod) => void;
}) {
  const agentChipOptions = useMemo(
    () => [{ value: "all", label: "All agents" }, ...agents.map((a) => ({ value: a.id, label: a.name }))],
    [agents],
  );
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <FilterChips value={status} onChange={setStatus} options={STATUS_OPTIONS} />
        {teamView ? (
          agents.length <= 8 ? (
            <FilterChips value={agent} onChange={setAgent} options={agentChipOptions} />
          ) : (
            <Select value={agent} onValueChange={setAgent}>
              <SelectTrigger className="h-8 w-[10rem]" aria-label="Agent">
                <SelectValue placeholder="Agent" />
              </SelectTrigger>
              <SelectContent>
                {agentChipOptions.map((a) => (
                  <SelectItem key={a.value} value={a.value}>
                    {a.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )
        ) : null}
        <FilterChips value={source} onChange={setSource} options={SOURCE_OPTIONS} />
        {teamView ? (
          ownerOptions.length <= 10 ? (
            <FilterChips value={owner} onChange={setOwner} options={ownerOptions} />
          ) : (
            <Select value={owner} onValueChange={setOwner}>
              <SelectTrigger className="h-8 w-[10rem]" aria-label="Owner">
                <SelectValue placeholder="Owner" />
              </SelectTrigger>
              <SelectContent>
                {ownerOptions.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )
        ) : null}
      </div>
      <FilterChips value={period} onChange={(v) => setPeriod(v as CoachingPeriod)} options={PERIOD_OPTIONS} />
    </div>
  );
}

function CoachingFlowStrip({
  flow,
  flowKey,
  setFlowKey,
}: {
  flow: CoachingFlow;
  flowKey: FlowKey;
  setFlowKey: (k: FlowKey) => void;
}) {
  return (
    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
      <StatTile
        label="Needs triage"
        value={String(flow.needsTriage)}
        className={cn(flowKey === "needs_triage" && "ring-2 ring-primary/40")}
        onClick={() => setFlowKey(flowKey === "needs_triage" ? "all" : "needs_triage")}
      />
      <StatTile
        label="Open"
        value={String(flow.open)}
        className={cn(flowKey === "open" && "ring-2 ring-primary/40")}
        onClick={() => setFlowKey(flowKey === "open" ? "all" : "open")}
      />
      <StatTile
        label="Session done, awaiting ack"
        value={String(flow.awaitingAck)}
        className={cn(flowKey === "awaiting_ack" && "ring-2 ring-primary/40")}
        onClick={() => setFlowKey(flowKey === "awaiting_ack" ? "all" : "awaiting_ack")}
      />
      <StatTile
        label="Completed"
        value={String(flow.completed)}
        tone="muted"
        className={cn(flowKey === "completed" && "ring-2 ring-primary/40")}
        onClick={() => setFlowKey(flowKey === "completed" ? "all" : "completed")}
      />
      <StatTile
        label="Overdue"
        value={String(flow.overdue)}
        tone="critical"
        className={cn(flowKey === "overdue" && "ring-2 ring-red-500/40")}
        onClick={() => setFlowKey(flowKey === "overdue" ? "all" : "overdue")}
      />
      <StatTile
        label="Due soon (12h)"
        value={String(flow.dueSoon)}
        tone="warning"
        className={cn(flowKey === "due_soon" && "ring-2 ring-amber-500/40")}
        onClick={() => setFlowKey(flowKey === "due_soon" ? "all" : "due_soon")}
      />
    </div>
  );
}

function CoachingViewToolbar({
  viewMode,
  setViewMode,
  count,
}: {
  viewMode: "board" | "table";
  setViewMode: (m: "board" | "table") => void;
  count: number;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-sm text-muted-foreground">
        <span className="font-medium text-foreground">{count}</span> records in view
      </p>
      <div className="flex rounded-lg border p-0.5">
        <Button
          type="button"
          size="sm"
          variant={viewMode === "board" ? "secondary" : "ghost"}
          className="h-8 gap-1"
          onClick={() => setViewMode("board")}
        >
          <LayoutGrid className="size-3.5" /> Board
        </Button>
        <Button
          type="button"
          size="sm"
          variant={viewMode === "table" ? "secondary" : "ghost"}
          className="h-8 gap-1"
          onClick={() => setViewMode("table")}
        >
          <Table2 className="size-3.5" /> Table
        </Button>
      </div>
    </div>
  );
}

function CoachingCard({
  row,
  onOpen,
  teamView,
}: {
  row: CoachingRecord;
  onOpen: (id: string) => void;
  teamView: boolean;
}) {
  const sla = row.status === "Pending Acknowledgement" ? row.ackSla : row.coachSla;
  const dueIso = row.status === "Pending Acknowledgement" && row.ackDueAt ? String(row.ackDueAt) : String(row.dueAt);
  const chip = dueChip(dueIso, sla);
  const kind = sourceKind(row.sourceType);

  return (
    <button
      type="button"
      onClick={() => onOpen(row.id)}
      className="w-full rounded-lg border border-border/60 bg-card p-3 text-left shadow-[var(--shadow-card)] transition-colors hover:bg-muted/20"
    >
      <div className="flex items-start gap-2">
        {teamView ? <AgentBubble name={row.agentName} /> : null}
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{teamView ? row.agentName : row.category}</p>
          <span className="mt-1 inline-flex rounded-full border border-border/50 px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
            {row.category}
          </span>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        <span className="inline-flex rounded-full border border-border/60 bg-muted/30 px-2 py-0.5 text-[10px] font-medium">
          {kind}
        </span>
        {chip.label !== "—" ? (
          <span className={cn("inline-flex rounded-full border px-2 py-0.5 text-[10px] font-medium", chip.className)}>
            {chip.label}
          </span>
        ) : null}
      </div>
      <p className="mt-2 text-[11px] text-muted-foreground">
        Owner: {row.ownerName || "Unassigned"}
      </p>
      <TruncatedHoverField
        variant="inline"
        value={row.sourceLabel || kind}
        popoverTitle="Source"
        className="mt-1 max-w-full text-[11px] text-primary"
        valueClassName="font-normal"
      />
    </button>
  );
}

function CoachingBoard({
  cols,
  completedOpen,
  setCompletedOpen,
  onOpen,
  teamView,
}: {
  cols: { triage: CoachingRecord[]; open: CoachingRecord[]; awaiting: CoachingRecord[]; completed: CoachingRecord[] };
  completedOpen: boolean;
  setCompletedOpen: (v: boolean) => void;
  onOpen: (id: string) => void;
  teamView: boolean;
}) {
  const columns: { key: string; title: string; rows: CoachingRecord[]; collapsible?: boolean }[] = [
    { key: "triage", title: "Needs triage", rows: cols.triage },
    { key: "open", title: "Open", rows: cols.open },
    { key: "awaiting", title: "Awaiting ack", rows: cols.awaiting },
    { key: "completed", title: "Completed", rows: cols.completed, collapsible: true },
  ];

  return (
    <div className="grid gap-3 lg:grid-cols-4">
      {columns.map((col) => {
        if (col.collapsible && !completedOpen && col.rows.length > 0) {
          return (
            <button
              key={col.key}
              type="button"
              className="rounded-xl border border-dashed bg-muted/20 px-3 py-4 text-left text-sm text-muted-foreground hover:bg-muted/40"
              onClick={() => setCompletedOpen(true)}
            >
              {col.title} ({col.rows.length}) — click to expand
            </button>
          );
        }
        if (col.collapsible && !completedOpen) return null;
        return (
          <BoardColumn key={col.key} title={col.title} count={col.rows.length} collapsible={col.collapsible} onCollapse={() => setCompletedOpen(false)}>
            {col.rows.map((row) => (
              <CoachingCard key={row.id} row={row} onOpen={onOpen} teamView={teamView} />
            ))}
          </BoardColumn>
        );
      })}
    </div>
  );
}

function BoardColumn({
  title,
  count,
  children,
  collapsible,
  onCollapse,
}: {
  title: string;
  count: number;
  children: ReactNode;
  collapsible?: boolean;
  onCollapse?: () => void;
}) {
  return (
    <div className="flex min-h-[12rem] flex-col rounded-xl border bg-card/50 p-2 shadow-[var(--shadow-card)]">
      <div className="mb-2 flex items-center justify-between px-1">
        <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          {title} <span className="tabular-nums">({count})</span>
        </p>
        {collapsible ? (
          <button type="button" className="text-[11px] text-primary" onClick={onCollapse}>
            Collapse
          </button>
        ) : null}
      </div>
      <div className="space-y-2">{children}</div>
    </div>
  );
}

function SortTh({
  label,
  active,
  dir,
  onClick,
}: {
  label: string;
  active: boolean;
  dir: "asc" | "desc";
  onClick: () => void;
}) {
  return (
    <th className="px-3 py-2 font-medium">
      <button type="button" className="inline-flex items-center gap-1 hover:text-foreground" onClick={onClick}>
        {label}
        {active ? <span className="text-[10px]">{dir === "asc" ? "↑" : "↓"}</span> : null}
      </button>
    </th>
  );
}

function CoachingTable({
  rows,
  sortKey,
  sortDir,
  toggleSort,
  onOpen,
  teamView,
}: {
  rows: CoachingRecord[];
  sortKey: SortKey;
  sortDir: "asc" | "desc";
  toggleSort: (k: SortKey) => void;
  onOpen: (id: string) => void;
  teamView: boolean;
}) {
  return (
    <div className="overflow-x-auto rounded-xl border bg-card shadow-[var(--shadow-card)]">
      <table className="w-full min-w-[900px] text-sm">
        <thead className="border-b bg-muted/30 text-left text-xs uppercase text-muted-foreground">
          <tr>
            {teamView ? <SortTh label="Agent" active={sortKey === "agent"} dir={sortDir} onClick={() => toggleSort("agent")} /> : null}
            <SortTh label="Category" active={sortKey === "category"} dir={sortDir} onClick={() => toggleSort("category")} />
            <SortTh label="Source" active={sortKey === "source"} dir={sortDir} onClick={() => toggleSort("source")} />
            {teamView ? <SortTh label="Owner" active={sortKey === "owner"} dir={sortDir} onClick={() => toggleSort("owner")} /> : null}
            <SortTh label="Due" active={sortKey === "due"} dir={sortDir} onClick={() => toggleSort("due")} />
            <SortTh label="Status" active={sortKey === "status"} dir={sortDir} onClick={() => toggleSort("status")} />
            <th className="px-3 py-2 font-medium">SLA</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const sla = row.status === "Pending Acknowledgement" ? row.ackSla : row.coachSla;
            const dueIso = row.status === "Pending Acknowledgement" && row.ackDueAt ? String(row.ackDueAt) : String(row.dueAt);
            const chip = dueChip(dueIso, sla);
            return (
              <tr key={row.id} className="cursor-pointer border-t hover:bg-muted/30" onClick={() => onOpen(row.id)}>
                {teamView ? (
                  <td className="px-3 py-2 whitespace-nowrap">
                    <span className="inline-flex items-center gap-2">
                      <AgentBubble name={row.agentName} />
                      {row.agentName}
                    </span>
                  </td>
                ) : null}
                <td className="px-3 py-2">{row.category}</td>
                <td className="px-3 py-2 text-muted-foreground">{sourceKind(row.sourceType)}</td>
                {teamView ? <td className="px-3 py-2 text-muted-foreground">{row.ownerName || "—"}</td> : null}
                <td className="px-3 py-2 tabular-nums text-muted-foreground">{formatCoachingDate(row.dueAt)}</td>
                <td className="px-3 py-2">{row.status}</td>
                <td className="px-3 py-2">
                  {chip.label !== "—" ? (
                    <span className={cn("inline-flex rounded-full border px-2 py-0.5 text-[10px] font-medium", chip.className)}>
                      {chip.label}
                    </span>
                  ) : (
                    "—"
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function InsightsRow({ insights }: { insights: NonNullable<CoachingListResponse["insights"]> }) {
  const maxCat = Math.max(1, ...insights.byCategory.map((c) => c.count));
  const maxAgent = Math.max(1, ...insights.byAgent.map((a) => a.count));
  return (
    <section className="space-y-3 rounded-xl border bg-card/60 p-4 shadow-[var(--shadow-card)]">
      <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Insights</p>
      <div className="grid gap-4 lg:grid-cols-2">
        <MiniBarChart title="By category" rows={insights.byCategory} max={maxCat} />
        <MiniBarChart title="By agent" rows={insights.byAgent.map((a) => ({ label: a.name, count: a.count }))} max={maxAgent} />
      </div>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border px-3 py-2">
          <p className="text-[10px] font-semibold uppercase text-muted-foreground">On-time create</p>
          <p className="text-lg font-semibold tabular-nums">
            {insights.onTimeCreatePct != null ? `${formatNumber(insights.onTimeCreatePct, 1)}%` : "—"}
          </p>
        </div>
        <div className="rounded-lg border px-3 py-2">
          <p className="text-[10px] font-semibold uppercase text-muted-foreground">On-time close & ack</p>
          <p className="text-lg font-semibold tabular-nums">
            {insights.onTimeClosePct != null ? `${formatNumber(insights.onTimeClosePct, 1)}%` : "—"}
          </p>
        </div>
      </div>
      {insights.repeatCategories.length > 0 ? (
        <div className="rounded-lg border border-dashed px-3 py-2 text-xs text-muted-foreground">
          <p className="mb-1 font-medium text-foreground">Repeat categories (informational)</p>
          <ul className="space-y-1">
            {insights.repeatCategories.map((r) => (
              <li key={r.agentId}>
                <span className="font-medium text-foreground">{r.agentName}:</span>{" "}
                {r.categories.map((c) => `${c.category} (${c.count})`).join(", ")}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

function MiniBarChart({
  title,
  rows,
  max,
}: {
  title: string;
  rows: { label: string; count: number }[];
  max: number;
}) {
  if (!rows.length) return null;
  return (
    <div>
      <p className="mb-2 text-xs font-medium text-muted-foreground">{title}</p>
      <div className="space-y-1.5">
        {rows.slice(0, 8).map((row) => (
          <div key={row.label} className="flex items-center gap-2 text-xs">
            <span className="w-28 truncate text-muted-foreground">{row.label}</span>
            <span className="inline-block h-2 flex-1 overflow-hidden rounded-full bg-muted">
              <span className="block h-full rounded-full bg-primary" style={{ width: `${(row.count / max) * 100}%` }} />
            </span>
            <span className="w-6 tabular-nums">{row.count}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function CreateCoachingDialog({
  open,
  onOpenChange,
  categories,
  owners,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categories: string[];
  owners: { id: string; name: string }[];
}) {
  const client = useQueryClient();
  const people = useQuery({
    queryKey: ["users"],
    queryFn: () => api<{ users: { id: string; name: string; qaSubject?: boolean }[] }>("/api/users"),
  });
  const [agentId, setAgentId] = useState("");
  const [ownerId, setOwnerId] = useState("");
  const [category, setCategory] = useState(categories[0] || "Other");
  const [reason, setReason] = useState("");
  const [context, setContext] = useState("");

  const save = useMutation({
    mutationFn: () =>
      api("/api/coaching", {
        method: "POST",
        body: JSON.stringify({ agentId, ownerId, category, reason, context }),
      }),
    onSuccess: () => {
      toast.success("Coaching created");
      onOpenChange(false);
      void client.invalidateQueries({ queryKey: ["coaching"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const agents = (people.data?.users || []).filter((u) => u.qaSubject);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>New coaching</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label>Agent</Label>
            <Select value={agentId} onValueChange={setAgentId}>
              <SelectTrigger>
                <SelectValue placeholder="Select agent" />
              </SelectTrigger>
              <SelectContent>
                {agents.map((a) => (
                  <SelectItem key={a.id} value={a.id}>
                    {a.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Reason</Label>
            <Input value={reason} onChange={(e) => setReason(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Category</Label>
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {categories.map((c) => (
                  <SelectItem key={c} value={c}>
                    {c}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Context</Label>
            <Textarea value={context} onChange={(e) => setContext(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Owner (coach)</Label>
            <Select value={ownerId} onValueChange={setOwnerId}>
              <SelectTrigger>
                <SelectValue placeholder="Select owner" />
              </SelectTrigger>
              <SelectContent>
                {owners.map((o) => (
                  <SelectItem key={o.id} value={o.id}>
                    {o.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={!agentId || !ownerId || reason.trim().length < 2 || save.isPending}
            onClick={() => save.mutate()}
          >
            Create
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}