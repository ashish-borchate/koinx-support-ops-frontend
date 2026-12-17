import { Fragment, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Phone } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { DataRefreshShell, LoadingBlock, SectionHeader } from "@/components/bits";
import { CallbackContextPanel } from "@/components/call-analytics-callback-context";
import { CustomerPhoneButton } from "@/components/call-analytics-customer-timeline";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api } from "@/lib/api";
import { callbackDialButtonTitle, type CallbackDialRequest } from "@/lib/callback-dial";
import { formatNumber } from "@/lib/format";
import { STALE } from "@/lib/query-client";
import { CallAnalyticsCallbackAssignSettingsButton } from "@/components/call-analytics-callback-assign-settings";

export type OpenCallbackLeg = {
  exotelId: string;
  outcome: string;
  startAt: string;
  dateIst?: string;
  ringDurationSec?: number;
  agentName?: string | null;
};

export type OpenCallbackRow = {
  id: string;
  dialVia?: { callerId: string; label: string } | null;
  exotelId?: string;
  exotelIds?: string[];
  outcome?: string;
  agentName: string | null;
  customerPhone: string;
  startAt: string;
  firstMissedAt?: string;
  latestMissedAt?: string;
  legTypeChips?: string[];
  legAttemptCount?: number;
  legs?: OpenCallbackLeg[];
  callbackEscalated?: boolean;
  afterHours?: boolean;
  ivrDrop?: boolean;
  afterHoursLabel?: string | null;
  late?: boolean;
  lateLabel: string | null;
  attemptLabel: string;
  reachedLabel: string;
  ageHours: number;
  overdue24h?: boolean;
  assignedToName?: string | null;
  assignedHubAgentId?: string | null;
  slaSecondsRemaining?: number | null;
};

type MyDayOpenRow = OpenCallbackRow;

function fmtSlaCountdown(sec: number | null | undefined) {
  if (sec == null) return "—";
  if (sec <= 0) {
    const overdueMin = Math.max(1, Math.ceil(Math.abs(sec) / 60));
    return <span className="font-semibold text-destructive">Overdue by {overdueMin}m</span>;
  }
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return (
    <span className={cn("tabular-nums", sec < 600 && "font-semibold text-amber-700")}>
      Due in {m}m {s}s
    </span>
  );
}

function CallbackStatusBadge({
  lateLabel,
  reachedLabel,
  attemptLabel,
}: {
  lateLabel: string | null;
  reachedLabel: string;
  attemptLabel: string;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-xs text-muted-foreground">{attemptLabel} attempts</span>
      <span
        className={cn(
          "rounded px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide",
          reachedLabel === "Reached" ? "bg-emerald-500/15 text-emerald-700" : "bg-muted text-muted-foreground",
        )}
      >
        {reachedLabel}
      </span>
      {lateLabel ? <span className="text-xs font-medium text-destructive">{lateLabel}</span> : null}
    </div>
  );
}

type AssignableCallbackAgent = {
  hubUserId: string;
  hubUserName: string;
  state: string;
  openAssigned: number;
};

function CallbackAssignSelect({
  exotelId,
  assignableAgents,
  readOnly,
  mode,
  currentAssigneeId,
  onDone,
}: {
  exotelId: string;
  assignableAgents: AssignableCallbackAgent[];
  readOnly: boolean;
  mode: "assign" | "reassign";
  currentAssigneeId?: string | null;
  onDone: () => void;
}) {
  const [selectKey, setSelectKey] = useState(0);
  const onlineAgents = useMemo(() => {
    const sorted = [...assignableAgents].sort((a, b) => {
      const rank = (s: string) => (s === "available" ? 0 : s === "on_call" ? 1 : 2);
      return rank(a.state) - rank(b.state) || a.openAssigned - b.openAssigned || a.hubUserName.localeCompare(b.hubUserName);
    });
    return sorted.filter((a) => a.state === "available" && a.hubUserId !== currentAssigneeId);
  }, [assignableAgents, currentAssigneeId]);

  const assign = useMutation({
    mutationFn: (hubAgentId: string) =>
      api(`/api/call-analytics/callbacks/${encodeURIComponent(exotelId)}/assign`, {
        method: "POST",
        body: JSON.stringify({ hubAgentId }),
      }),
    onSuccess: () => {
      toast.success(mode === "reassign" ? "Callback reassigned" : "Callback assigned");
      setSelectKey((k) => k + 1);
      onDone();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (readOnly) return null;
  const placeholder = mode === "reassign" ? "Reassign to" : "Assign to";
  const disabled = assign.isPending || onlineAgents.length === 0;

  return (
    <Select
      key={selectKey}
      disabled={disabled}
      onValueChange={(hubAgentId) => {
        if (hubAgentId) assign.mutate(hubAgentId);
      }}
    >
      <SelectTrigger className="h-7 w-[7.5rem] text-xs" title={onlineAgents.length === 0 ? "No agents available online" : undefined}>
        {assign.isPending ? (
          <span className="flex items-center gap-1">
            <Loader2 className="size-3 animate-spin" /> …
          </span>
        ) : (
          <SelectValue placeholder={placeholder} />
        )}
      </SelectTrigger>
      <SelectContent>
        {onlineAgents.map((a) => (
          <SelectItem key={a.hubUserId} value={a.hubUserId}>
            {a.hubUserName} · {a.openAssigned} open
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function CallbackRowActions({
  exotelId,
  customerPhone,
  dialVia,
  canDial,
  dialBlockedReason,
  dialInFlight,
  onDial,
  contextExotelId,
  setContextExotelId,
  canAssign,
  assignMode,
  assignableAgents,
  readOnly,
  currentAssigneeId,
  onAssignDone,
}: {
  exotelId?: string;
  customerPhone?: string;
  dialVia?: OpenCallbackRow["dialVia"];
  canDial: boolean;
  dialBlockedReason?: string | null;
  dialInFlight?: boolean;
  onDial: (req: CallbackDialRequest | string) => void;
  contextExotelId: string | null;
  setContextExotelId: (id: string | null) => void;
  canAssign: boolean;
  assignMode?: "assign" | "reassign";
  assignableAgents: AssignableCallbackAgent[];
  readOnly: boolean;
  currentAssigneeId?: string | null;
  onAssignDone: () => void;
}) {
  const callDisabled = !canDial || !exotelId || dialInFlight;

  return (
    <div className="flex flex-wrap items-center gap-1">
      {exotelId ? (
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-7 gap-1"
          disabled={callDisabled}
          title={callbackDialButtonTitle(dialVia, {
            blocked: !canDial ? dialBlockedReason ?? undefined : undefined,
          })}
          onClick={() =>
            onDial({ exotelId, customerPhone, dialVia })
          }
        >
          <Phone className="size-3" /> Call
        </Button>
      ) : null}
      {exotelId ? (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="h-7 px-2 text-xs"
          onClick={() => setContextExotelId(contextExotelId === exotelId ? null : exotelId)}
        >
          Context
        </Button>
      ) : null}
      {canAssign && exotelId && assignMode ? (
        <CallbackAssignSelect
          exotelId={exotelId}
          assignableAgents={assignableAgents}
          readOnly={readOnly}
          mode={assignMode}
          currentAssigneeId={currentAssigneeId}
          onDone={onAssignDone}
        />
      ) : null}
    </div>
  );
}

type TeamQueueFilter = "ivr" | "agent" | "outside_shift" | "assigned";

function rowHasChip(r: OpenCallbackRow, chip: string) {
  return r.legTypeChips?.includes(chip) ?? false;
}

function isOutsideShiftRow(r: OpenCallbackRow): boolean {
  if (rowHasChip(r, "Outside shift")) return true;
  return r.outcome === "after_hours_callback" || Boolean(r.afterHours);
}

function isIvrQueueRow(r: OpenCallbackRow): boolean {
  if (rowHasChip(r, "IVR drop")) return true;
  if (isOutsideShiftRow(r)) return false;
  if (r.ivrDrop) return true;
  return r.outcome === "ivr_callback";
}

function isAgentQueueRow(r: OpenCallbackRow): boolean {
  if (rowHasChip(r, "Agent miss")) return true;
  return r.outcome === "missed_by_agent";
}

function isAssignedOpenRow(r: OpenCallbackRow): boolean {
  return Boolean(r.assignedHubAgentId);
}

function TeamQueueNav({
  value,
  onChange,
  ivrCount,
  agentCount,
  outsideCount,
  assignedCount,
  showAssigned,
}: {
  value: TeamQueueFilter;
  onChange: (v: TeamQueueFilter) => void;
  ivrCount: number;
  agentCount: number;
  outsideCount: number;
  assignedCount: number;
  showAssigned: boolean;
}) {
  const modes = [
    { id: "ivr" as const, label: "IVR drops", count: ivrCount },
    { id: "outside_shift" as const, label: "Outside shift", count: outsideCount },
    { id: "agent" as const, label: "Agent drops", count: agentCount },
    ...(showAssigned ? [{ id: "assigned" as const, label: "Assigned callbacks", count: assignedCount }] : []),
  ];
  return (
    <nav className="flex flex-wrap gap-1.5" aria-label="Team callback queue type">
      {modes.map((mode) => (
        <button
          key={mode.id}
          type="button"
          aria-pressed={value === mode.id}
          onClick={() => onChange(mode.id)}
          className={cn(
            "rounded-lg border px-3 py-1.5 text-sm font-medium motion-safe:transition-colors",
            value === mode.id
              ? "border-primary bg-primary/10 text-primary"
              : "border-border text-muted-foreground hover:border-primary/40 hover:bg-muted/40 hover:text-foreground",
          )}
        >
          {mode.label}
          <span className="ml-1.5 tabular-nums text-xs font-normal opacity-80">({formatNumber(mode.count, 0)})</span>
        </button>
      ))}
    </nav>
  );
}

function SubTabNav({
  value,
  onChange,
  showTeam,
}: {
  value: "my" | "team";
  onChange: (v: "my" | "team") => void;
  showTeam: boolean;
}) {
  const modes = [{ id: "my" as const, label: "My callbacks" }, ...(showTeam ? [{ id: "team" as const, label: "Team callbacks" }] : [])];
  return (
    <nav className="flex flex-wrap gap-1.5" aria-label="Open callbacks view">
      {modes.map((mode) => (
        <button
          key={mode.id}
          type="button"
          aria-pressed={value === mode.id}
          onClick={() => onChange(mode.id)}
          className={cn(
            "rounded-lg border px-3 py-1.5 text-sm font-medium motion-safe:transition-colors",
            value === mode.id
              ? "border-primary bg-primary/10 text-primary"
              : "border-border text-muted-foreground hover:border-primary/40 hover:bg-muted/40 hover:text-foreground",
          )}
        >
          {mode.label}
        </button>
      ))}
    </nav>
  );
}

function MyCallbacksPanel({
  search,
  onDial,
  canDial,
  dialBlockedReason,
  dialInFlight,
  onOpenCustomerTimeline,
  onShowTeamCallbacks,
}: {
  search: string;
  onDial: (req: CallbackDialRequest | string) => void;
  canDial: boolean;
  dialBlockedReason?: string | null;
  dialInFlight?: boolean;
  onOpenCustomerTimeline: (phone: string) => void;
  onShowTeamCallbacks: () => void;
}) {
  const [contextExotelId, setContextExotelId] = useState<string | null>(null);

  const q = useQuery({
    queryKey: ["call-analytics-my-day"],
    queryFn: () =>
      api<
        | { mode: "team"; dateIst: string }
        | {
            mode: "agent";
            dateIst: string;
            agentPhone: string;
            agentName: string;
            openCallbacksCount: number;
            openCallbacks: MyDayOpenRow[];
            sharedOpenCallbacksCount?: number;
          }
      >("/api/call-analytics/my-day"),
    staleTime: STALE.operational,
  });

  const searchTrim = search.trim().toLowerCase();
  const searchDigits = searchTrim.replace(/\D/g, "");

  const items = useMemo(() => {
    const rows = q.data?.mode === "agent" ? q.data.openCallbacks : [];
    if (searchTrim.length < 2) return rows;
    return rows.filter((r) => {
      const phone = r.customerPhone.toLowerCase();
      const phoneDigits = phone.replace(/\D/g, "");
      if (searchDigits.length >= 4 && phoneDigits.includes(searchDigits)) return true;
      return phone.includes(searchTrim);
    });
  }, [q.data, searchDigits, searchTrim]);

  if (q.isLoading) return <LoadingBlock page label="Loading your callbacks…" />;

  const agentRefreshing = Boolean(q.data) && q.isFetching;

  const agent = q.data?.mode === "agent" ? q.data : null;

  if (!agent) {
    return (
      <p className="text-sm text-muted-foreground">
        Ask an admin to map your Exotel number to see your missed calls and shared after-hours / IVR callback queue.
      </p>
    );
  }

  return (
    <DataRefreshShell refreshing={agentRefreshing} label="Refreshing callbacks…">
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">
        My assigned callbacks (last 24h) · {formatNumber(agent.openCallbacksCount, 0)} open ·{" "}
        {agent.agentPhone}
        {agent.agentName && agent.agentName !== agent.agentPhone ? ` · ${agent.agentName}` : ""}
        {(agent.sharedOpenCallbacksCount ?? 0) > 0 ? (
          <>
            {" "}
            · team IVR / after-hours queue ({formatNumber(agent.sharedOpenCallbacksCount!, 0)}) is on{" "}
            <button
              type="button"
              className="font-medium text-primary underline-offset-2 hover:underline"
              onClick={onShowTeamCallbacks}
            >
              Team callbacks
            </button>
          </>
        ) : null}
      </p>
      {items.length ? (
        <div className="overflow-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th className="px-2 py-2">Customer</th>
                <th className="px-2 py-2">Missed (IST)</th>
                <th className="px-2 py-2">Queue</th>
                <th className="px-2 py-2">Callback</th>
                <th className="px-2 py-2">SLA</th>
                <th className="px-2 py-2">Age</th>
                <th className="px-2 py-2">Actions</th>
              </tr>
            </thead>
            <tbody>
              {items.map((r) => (
                <Fragment key={r.id}>
                  <tr
                    className={cn(
                      "border-b border-border/40",
                      (r.afterHours || r.ivrDrop) && "bg-sky-500/10",
                      r.late && !r.afterHours && !r.ivrDrop && "bg-amber-500/5",
                    )}
                  >
                    <td className="px-2 py-2">
                      <CustomerPhoneButton phone={r.customerPhone} onOpenTimeline={onOpenCustomerTimeline} />
                    </td>
                    <td className="px-2 py-2 text-xs tabular-nums">
                      {new Date(r.startAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}
                    </td>
                    <td className="px-2 py-2 text-xs">
                      {r.afterHoursLabel ?? (r.late ? "Your miss" : "—")}
                    </td>
                    <td className="px-2 py-2">
                      <CallbackStatusBadge
                        lateLabel={r.lateLabel}
                        reachedLabel={r.reachedLabel}
                        attemptLabel={r.attemptLabel}
                      />
                    </td>
                    <td className="px-2 py-2 text-xs">{fmtSlaCountdown(r.slaSecondsRemaining)}</td>
                    <td className="px-2 py-2 tabular-nums text-xs">{r.ageHours}h</td>
                    <td className="px-2 py-2">
                      <CallbackRowActions
                        exotelId={r.exotelId}
                        customerPhone={r.customerPhone}
                        dialVia={r.dialVia}
                        canDial={canDial}
                        dialBlockedReason={dialBlockedReason}
                        dialInFlight={dialInFlight}
                        onDial={onDial}
                        contextExotelId={contextExotelId}
                        setContextExotelId={setContextExotelId}
                        canAssign={false}
                        assignableAgents={[]}
                        readOnly
                        onAssignDone={() => {}}
                      />
                    </td>
                  </tr>
                  {r.exotelId && contextExotelId === r.exotelId ? (
                    <tr>
                      <td colSpan={7} className="px-2 pb-2">
                        <CallbackContextPanel exotelId={r.exotelId} open />
                      </td>
                    </tr>
                  ) : null}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          {searchTrim.length >= 2 ? "No rows match your search." : "No open callbacks in your queue right now."}
        </p>
      )}
    </div>
    </DataRefreshShell>
  );
}

function TeamCallbacksPanel({
  search,
  onDial,
  canDial,
  dialBlockedReason,
  dialInFlight,
  onOpenCustomerTimeline,
  canManageCallbackAssignments,
  readOnly,
}: {
  search: string;
  onDial: (req: CallbackDialRequest | string) => void;
  canDial: boolean;
  dialBlockedReason?: string | null;
  dialInFlight?: boolean;
  onOpenCustomerTimeline: (phone: string) => void;
  canManageCallbackAssignments: boolean;
  readOnly: boolean;
}) {
  const qc = useQueryClient();
  const [contextExotelId, setContextExotelId] = useState<string | null>(null);
  const [queue, setQueue] = useState<TeamQueueFilter>("agent");

  const assignableQ = useQuery({
    queryKey: ["call-analytics-assignable-agents"],
    queryFn: () => api<{ agents: AssignableCallbackAgent[] }>("/api/call-analytics/callback-assign/assignable-agents"),
    enabled: canManageCallbackAssignments,
    staleTime: STALE.operational,
    refetchInterval: canManageCallbackAssignments ? 30_000 : false,
  });
  const assignableAgents = assignableQ.data?.agents ?? [];

  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(() => new Set());

  const q = useQuery({
    queryKey: ["call-analytics-supervisor-open"],
    queryFn: () => api<{ items: OpenCallbackRow[] }>("/api/call-analytics/callbacks/open/supervisor"),
    staleTime: STALE.operational,
  });

  const searchTrim = search.trim().toLowerCase();
  const searchDigits = searchTrim.replace(/\D/g, "");

  const allRows = q.data?.items ?? [];

  const unassigned = useMemo(() => allRows.filter((r) => !isAssignedOpenRow(r)), [allRows]);

  const { ivrCount, agentCount, outsideCount, assignedCount } = useMemo(
    () => ({
      ivrCount: unassigned.filter(isIvrQueueRow).length,
      agentCount: unassigned.filter(isAgentQueueRow).length,
      outsideCount: unassigned.filter(isOutsideShiftRow).length,
      assignedCount: allRows.filter(isAssignedOpenRow).length,
    }),
    [allRows, unassigned],
  );

  const assignedOnly = queue === "assigned";

  const items = useMemo(() => {
    const queueRows = allRows.filter((r) => {
      if (assignedOnly) return isAssignedOpenRow(r);
      if (isAssignedOpenRow(r)) return false;
      if (queue === "ivr") return isIvrQueueRow(r);
      if (queue === "outside_shift") return isOutsideShiftRow(r);
      return isAgentQueueRow(r);
    });
    if (searchTrim.length < 2) return queueRows;
    return queueRows.filter((r) => {
      const agent = (r.agentName ?? "").toLowerCase();
      const assignee = (r.assignedToName ?? "").toLowerCase();
      const phone = r.customerPhone.toLowerCase();
      const phoneDigits = phone.replace(/\D/g, "");
      if (searchDigits.length >= 4 && phoneDigits.includes(searchDigits)) return true;
      return agent.includes(searchTrim) || assignee.includes(searchTrim) || phone.includes(searchTrim);
    });
  }, [allRows, assignedOnly, queue, searchDigits, searchTrim]);

  const invalidateCallbacks = async () => {
    await qc.invalidateQueries({ queryKey: ["call-analytics-supervisor-open"] });
    await qc.invalidateQueries({ queryKey: ["call-analytics-my-day"] });
    await qc.invalidateQueries({ queryKey: ["call-analytics-assignable-agents"] });
  };

  if (q.isLoading) return <LoadingBlock label="Loading team callbacks…" />;
  if (q.isError) {
    const msg = q.error instanceof Error ? q.error.message : "Could not load team callbacks.";
    return (
      <div className="rounded-xl border border-destructive/40 bg-destructive/5 px-4 py-4 text-sm" role="alert">
        <p className="font-medium text-destructive">Could not load callbacks</p>
        <p className="mt-1 text-muted-foreground">{msg}</p>
        <Button type="button" size="sm" variant="outline" className="mt-3" onClick={() => void q.refetch()}>
          Retry
        </Button>
      </div>
    );
  }

  const teamRefreshing = Boolean(q.data) && q.isFetching;

  const queueHint =
    queue === "assigned"
      ? "Open callbacks with a manual or auto assignee (last 24h)."
      : queue === "ivr"
        ? "In-hours IVR hang-ups queued for callback."
        : queue === "outside_shift"
          ? "Inbound outside working hours (9:00 am–9:00 pm IST) — team callback queue."
          : "Inbound missed by a mapped agent — unassigned pool (late / still call back).";

  const queueTotal =
    queue === "assigned"
      ? assignedCount
      : queue === "ivr"
        ? ivrCount
        : queue === "outside_shift"
          ? outsideCount
          : agentCount;

  const showOwnerCol = assignedOnly || queue === "agent";
  const showQueueCol = assignedOnly || queue === "ivr" || queue === "outside_shift";

  function queueLabel(r: OpenCallbackRow) {
    if (r.legTypeChips?.length) return r.legTypeChips.join(" + ");
    if (isOutsideShiftRow(r)) return r.afterHoursLabel ?? "Outside shift";
    if (isIvrQueueRow(r)) return r.afterHoursLabel ?? "IVR drop";
    if (isAgentQueueRow(r)) return r.afterHoursLabel ?? "Agent miss";
    return r.afterHoursLabel ?? r.outcome ?? "—";
  }

  function fmtIstRange(r: OpenCallbackRow) {
    const first = r.firstMissedAt ?? r.startAt;
    const last = r.latestMissedAt ?? r.startAt;
    const fmt = (iso: string) =>
      new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit" });
    if (first === last) return new Date(first).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" });
    return `${fmt(first)} – ${fmt(last)}`;
  }

  const onlineAssignableCount = assignableAgents.filter((a) => a.state === "available").length;

  return (
    <DataRefreshShell refreshing={teamRefreshing} label="Refreshing team callbacks…">
    <div className="space-y-3">
      <TeamQueueNav
        value={queue}
        onChange={setQueue}
        ivrCount={ivrCount}
        agentCount={agentCount}
        outsideCount={outsideCount}
        assignedCount={assignedCount}
        showAssigned={canManageCallbackAssignments}
      />
      <p className="text-xs text-muted-foreground">
        {queueHint} Last 24 hours only · showing {formatNumber(items.length, 0)} of {formatNumber(queueTotal, 0)}
        {assignedOnly ? " assigned" : " open"}
        {!assignedOnly ? ` · ${formatNumber(allRows.length, 0)} total in window` : null}
        {canManageCallbackAssignments && !assignedOnly ? (
          <> · {formatNumber(onlineAssignableCount, 0)} online for assignment</>
        ) : null}
      </p>
      {items.length ? (
        <div className="overflow-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                {showOwnerCol ? <th className="px-2 py-2">Missed owner</th> : null}
                <th className="px-2 py-2">Assigned to</th>
                <th className="px-2 py-2">Customer</th>
                <th className="px-2 py-2">First / latest (IST)</th>
                {showQueueCol ? <th className="px-2 py-2">Leg types</th> : null}
                <th className="px-2 py-2">Callback</th>
                <th className="px-2 py-2">SLA</th>
                <th className="px-2 py-2">Age</th>
                <th className="px-2 py-2">Actions</th>
              </tr>
            </thead>
            <tbody>
              {items.map((r) => {
                const rowKey = r.id || r.customerPhone;
                const expanded = expandedKeys.has(rowKey);
                const dialId = r.exotelId;
                return (
                <Fragment key={rowKey}>
                  <tr
                    className={cn(
                      "border-b border-border/40",
                      r.callbackEscalated && "bg-destructive/10",
                      !assignedOnly && (queue === "ivr" || queue === "outside_shift") && "bg-sky-500/10",
                      !assignedOnly && queue === "agent" && r.overdue24h && "bg-destructive/10 text-destructive",
                      !assignedOnly && queue === "agent" && !r.overdue24h && r.late && "bg-amber-500/5",
                    )}
                  >
                    {showOwnerCol ? <td className="px-2 py-2">{r.agentName ?? "—"}</td> : null}
                    <td className="px-2 py-2 text-xs font-medium">
                      {r.assignedToName ?? (assignedOnly ? "—" : "Unassigned")}
                      {r.callbackEscalated ? (
                        <span className="ml-1.5 rounded bg-destructive px-1.5 py-0.5 text-[10px] font-semibold uppercase text-destructive-foreground">
                          Escalated
                        </span>
                      ) : null}
                    </td>
                    <td className="px-2 py-2">
                      <CustomerPhoneButton phone={r.customerPhone} onOpenTimeline={onOpenCustomerTimeline} />
                      {r.legAttemptCount && r.legAttemptCount > 1 ? (
                        <span className="ml-1 text-[10px] text-muted-foreground">×{r.legAttemptCount} attempts</span>
                      ) : null}
                      {r.legs && r.legs.length > 1 ? (
                        <button
                          type="button"
                          className="ml-2 text-[10px] font-medium text-primary underline-offset-2 hover:underline"
                          onClick={() =>
                            setExpandedKeys((prev) => {
                              const next = new Set(prev);
                              if (next.has(rowKey)) next.delete(rowKey);
                              else next.add(rowKey);
                              return next;
                            })
                          }
                        >
                          {expanded ? "Hide legs" : "Show legs"}
                        </button>
                      ) : null}
                    </td>
                    <td className="px-2 py-2 text-xs tabular-nums">{fmtIstRange(r)}</td>
                    {showQueueCol ? (
                      <td className="px-2 py-2 text-xs">
                        <div className="flex flex-wrap gap-1">
                          {(r.legTypeChips ?? [queueLabel(r)]).map((chip) => (
                            <span key={chip} className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium">
                              {chip}
                            </span>
                          ))}
                        </div>
                      </td>
                    ) : null}
                    <td className="px-2 py-2">
                      <CallbackStatusBadge
                        lateLabel={r.lateLabel}
                        reachedLabel={r.reachedLabel}
                        attemptLabel={r.attemptLabel}
                      />
                    </td>
                    <td className="px-2 py-2 text-xs">{fmtSlaCountdown(r.slaSecondsRemaining)}</td>
                    <td className="px-2 py-2 tabular-nums text-xs">{r.ageHours}h</td>
                    <td className="px-2 py-2">
                      <CallbackRowActions
                        exotelId={dialId}
                        customerPhone={r.customerPhone}
                        dialVia={r.dialVia}
                        canDial={canDial}
                        dialBlockedReason={dialBlockedReason}
                        dialInFlight={dialInFlight}
                        onDial={onDial}
                        contextExotelId={contextExotelId}
                        setContextExotelId={setContextExotelId}
                        canAssign={canManageCallbackAssignments}
                        assignMode={assignedOnly ? "reassign" : "assign"}
                        assignableAgents={assignableAgents}
                        readOnly={readOnly}
                        currentAssigneeId={r.assignedHubAgentId}
                        onAssignDone={() => void invalidateCallbacks()}
                      />
                    </td>
                  </tr>
                  {expanded && r.legs && r.legs.length > 1 ? (
                    <tr className="bg-muted/20">
                      <td colSpan={(showOwnerCol ? 1 : 0) + (showQueueCol ? 1 : 0) + 7} className="px-3 py-2">
                        <ul className="space-y-1 text-xs">
                          {r.legs.map((leg) => (
                            <li key={leg.exotelId} className="flex flex-wrap gap-2 tabular-nums">
                              <span className="font-medium">{leg.outcome}</span>
                              <span>
                                {new Date(leg.startAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}
                              </span>
                              <span className="text-muted-foreground">
                                Ring {leg.ringDurationSec != null ? `${leg.ringDurationSec}s` : "—"}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </td>
                    </tr>
                  ) : null}
                  {dialId && contextExotelId === dialId ? (
                    <tr>
                      <td colSpan={(showOwnerCol ? 1 : 0) + (showQueueCol ? 1 : 0) + 7} className="px-2 pb-2">
                        <CallbackContextPanel exotelId={dialId} open />
                      </td>
                    </tr>
                  ) : null}
                </Fragment>
              );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          {searchTrim.length >= 2
            ? "No rows match your search in this queue."
            : assignedOnly
              ? "No open callbacks are currently assigned."
              : queue === "ivr"
                ? "No open IVR callbacks."
                : queue === "outside_shift"
                  ? "No open outside-shift callbacks."
                  : "No unassigned agent-drop callbacks."}
        </p>
      )}
    </div>
    </DataRefreshShell>
  );
}

export function CallAnalyticsOpenCallbacksTab({
  onDial,
  canDial,
  dialBlockedReason,
  dialInFlight,
  onOpenCustomerTimeline,
  canViewTeamCallbacks = false,
  canManageCallbackAssignments = false,
  showCallbackAssignSettings = false,
  readOnly = false,
}: {
  onDial: (req: CallbackDialRequest | string) => void;
  canDial: boolean;
  dialBlockedReason?: string | null;
  dialInFlight?: boolean;
  onOpenCustomerTimeline: (phone: string) => void;
  canViewTeamCallbacks?: boolean;
  canManageCallbackAssignments?: boolean;
  showCallbackAssignSettings?: boolean;
  readOnly?: boolean;
}) {
  const [scope, setScope] = useState<"my" | "team">("my");
  const [search, setSearch] = useState("");
  const effectiveScope = canViewTeamCallbacks ? scope : "my";

  return (
    <section className="space-y-4 rounded-lg border bg-card p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
        <div>
          <SectionHeader title="Open callbacks" className="mb-2" />
          <SubTabNav value={effectiveScope} onChange={setScope} showTeam={canViewTeamCallbacks} />
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:justify-end">
          <Input
            className="h-9 min-w-[12rem] flex-1 bg-card sm:w-[16rem] sm:flex-none"
            placeholder={effectiveScope === "my" ? "Search customer phone" : "Search agent, assignee, or customer"}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search open callbacks"
          />
          {showCallbackAssignSettings ? <CallAnalyticsCallbackAssignSettingsButton readOnly={readOnly} /> : null}
        </div>
      </div>

      {effectiveScope === "my" ? (
        <MyCallbacksPanel
          search={search}
          onDial={onDial}
          canDial={canDial}
          dialBlockedReason={dialBlockedReason}
          dialInFlight={dialInFlight}
          onOpenCustomerTimeline={onOpenCustomerTimeline}
          onShowTeamCallbacks={() => {
            if (canViewTeamCallbacks) setScope("team");
          }}
        />
      ) : (
        <TeamCallbacksPanel
          search={search}
          onDial={onDial}
          canDial={canDial}
          dialBlockedReason={dialBlockedReason}
          dialInFlight={dialInFlight}
          onOpenCustomerTimeline={onOpenCustomerTimeline}
          canManageCallbackAssignments={canManageCallbackAssignments}
          readOnly={readOnly}
        />
      )}
    </section>
  );
}