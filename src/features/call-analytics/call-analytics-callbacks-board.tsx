import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, Loader2, Phone } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { DataRefreshShell, LoadingBlock } from "@/components/bits";
import { CallbackContextPanel } from "@/components/call-analytics-callback-context";
import { CustomerPhoneButton } from "@/components/call-analytics-customer-timeline";
import {
  type OpenCallbackRow,
} from "@/components/call-analytics-open-callbacks-tab";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api } from "@/lib/api";
import { formatNumber } from "@/lib/format";
import { STALE } from "@/lib/query-client";
import { useAuth } from "@/lib/auth";
import type { PresenceAgent } from "@/components/call-analytics-exotel-presence";

type AssignableCallbackAgent = {
  hubUserId: string;
  hubUserName: string;
  state: string;
  openAssigned: number;
};

function isAssigned(r: OpenCallbackRow) {
  return Boolean(r.assignedHubAgentId);
}

function isOverdue(r: OpenCallbackRow) {
  if (!isAssigned(r) || r.slaSecondsRemaining == null) return false;
  return r.slaSecondsRemaining <= 0;
}

function fmtIstRange(r: OpenCallbackRow) {
  const first = r.firstMissedAt ?? r.startAt;
  const last = r.latestMissedAt ?? r.startAt;
  const fmt = (iso: string) =>
    new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit" });
  if (first === last) return fmt(first);
  return `${fmt(first)} – ${fmt(last)}`;
}

function SlaRing({
  remainingSec,
  paused,
  pauseLabel,
  slaMinutes,
}: {
  remainingSec: number | null | undefined;
  paused?: boolean;
  pauseLabel?: string | null;
  slaMinutes: number;
}) {
  const total = slaMinutes * 60;
  const pct =
    remainingSec != null && total > 0 ? Math.max(0, Math.min(1, remainingSec / total)) : 0;
  const overdue = remainingSec != null && remainingSec <= 0;
  const r = 18;
  const c = 2 * Math.PI * r;
  const dash = c * pct;
  return (
    <div className="flex items-center gap-2">
      <svg width="44" height="44" className="-rotate-90" aria-hidden>
        <circle cx="22" cy="22" r={r} fill="none" className="stroke-muted" strokeWidth="4" />
        <circle
          cx="22"
          cy="22"
          r={r}
          fill="none"
          className={cn(overdue ? "stroke-destructive" : "stroke-primary")}
          strokeWidth="4"
          strokeDasharray={`${dash} ${c - dash}`}
          strokeLinecap="round"
        />
      </svg>
      <div className="min-w-0 text-[11px] leading-tight">
        {paused && pauseLabel ? (
          <span className="text-muted-foreground">{pauseLabel}</span>
        ) : remainingSec == null ? (
          <span className="text-muted-foreground">—</span>
        ) : remainingSec <= 0 ? (
          <span className="font-medium text-destructive">
            Overdue by {Math.max(1, Math.ceil(Math.abs(remainingSec) / 60))}m
          </span>
        ) : (
          <span className={cn("tabular-nums", remainingSec < 600 && "font-medium text-amber-700")}>
            Due in {Math.floor(remainingSec / 60)}m {remainingSec % 60}s
          </span>
        )}
      </div>
    </div>
  );
}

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
  return (
    <Select
      key={selectKey}
      disabled={assign.isPending || onlineAgents.length === 0}
      onValueChange={(hubAgentId) => hubAgentId && assign.mutate(hubAgentId)}
    >
      <SelectTrigger className="h-7 w-[7.5rem] text-xs">
        {assign.isPending ? <Loader2 className="size-3 animate-spin" /> : <SelectValue placeholder={mode === "reassign" ? "Reassign" : "Assign"} />}
      </SelectTrigger>
      <SelectContent>
        {onlineAgents.map((a) => (
          <SelectItem key={a.hubUserId} value={a.hubUserId}>
            {a.hubUserName}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function CallbackCard({
  row,
  slaMinutes,
  assignableAgents,
  canManage,
  readOnly,
  canDial,
  dialBlockedReason,
  dialCooldownExotelIds,
  onDial,
  onOpenTimeline,
  onAssignDone,
  draggable,
}: {
  row: OpenCallbackRow & { slaPaused?: boolean; slaPauseLabel?: string | null };
  slaMinutes: number;
  assignableAgents: AssignableCallbackAgent[];
  canManage: boolean;
  readOnly: boolean;
  canDial: boolean;
  dialBlockedReason?: string | null;
  dialCooldownExotelIds?: Set<string>;
  onDial: (exotelId: string) => void;
  onOpenTimeline: (phone: string) => void;
  onAssignDone: () => void;
  draggable?: boolean;
}) {
  const [contextOpen, setContextOpen] = useState(false);
  const exotelId = row.exotelId;
  const onCooldown = Boolean(exotelId && dialCooldownExotelIds?.has(exotelId));

  return (
    <div
      className={cn(
        "w-[min(18rem,85vw)] shrink-0 rounded-xl border bg-card p-3 shadow-sm",
        row.callbackEscalated && "border-destructive/50",
        draggable && "cursor-grab active:cursor-grabbing",
      )}
      draggable={draggable}
      onDragStart={(e) => {
        if (!exotelId) return;
        e.dataTransfer.setData("application/x-callback-exotel-id", exotelId);
        e.dataTransfer.effectAllowed = "move";
      }}
    >
      <div className="flex items-start justify-between gap-2">
        <CustomerPhoneButton phone={row.customerPhone} onOpenTimeline={onOpenTimeline} />
        {row.callbackEscalated ? (
          <span className="rounded bg-destructive/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-destructive">
            Escalated
          </span>
        ) : null}
      </div>
      <div className="mt-1 flex flex-wrap gap-1">
        {(row.legTypeChips ?? []).map((chip) => (
          <span key={chip} className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium">
            {chip}
          </span>
        ))}
      </div>
      {row.legAttemptCount && row.legAttemptCount > 1 ? (
        <p className="mt-1 text-[10px] text-muted-foreground">×{row.legAttemptCount} attempts</p>
      ) : null}
      <p className="mt-1 text-[11px] tabular-nums text-muted-foreground">{fmtIstRange(row)}</p>
      <p className="text-xs">
        <span className="text-muted-foreground">Owner </span>
        {row.agentName ?? "—"}
      </p>
      {row.assignedToName ? (
        <p className="text-xs font-medium">{row.assignedToName}</p>
      ) : (
        <p className="text-xs text-muted-foreground">Unassigned</p>
      )}
      {isAssigned(row) ? (
        <div className="mt-2">
          <SlaRing
            remainingSec={row.slaSecondsRemaining}
            paused={row.slaPaused}
            pauseLabel={row.slaPauseLabel}
            slaMinutes={slaMinutes}
          />
        </div>
      ) : null}
      <div className="mt-2 flex flex-wrap gap-1">
        {exotelId ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-7 gap-1"
            disabled={!canDial || onCooldown}
            title={onCooldown ? "Wait 60s" : dialBlockedReason ?? undefined}
            onClick={() => onDial(exotelId)}
          >
            <Phone className="size-3" /> Call
          </Button>
        ) : null}
        {exotelId ? (
          <Button type="button" size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => setContextOpen((o) => !o)}>
            Context
          </Button>
        ) : null}
        {canManage && exotelId ? (
          <CallbackAssignSelect
            exotelId={exotelId}
            assignableAgents={assignableAgents}
            readOnly={readOnly}
            mode={isAssigned(row) ? "reassign" : "assign"}
            currentAssigneeId={row.assignedHubAgentId}
            onDone={onAssignDone}
          />
        ) : null}
      </div>
      {contextOpen && exotelId ? (
        <div className="mt-2">
          <CallbackContextPanel exotelId={exotelId} open />
        </div>
      ) : null}
    </div>
  );
}

function WallboardDropRow({
  presenceAgents,
  assignableAgents,
  onDropAssign,
}: {
  presenceAgents: PresenceAgent[];
  assignableAgents: AssignableCallbackAgent[];
  onDropAssign: (exotelId: string, hubUserId: string) => void;
}) {
  const top = presenceAgents.slice(0, 5);
  return (
    <div className="flex gap-3 overflow-x-auto pb-2">
      {top.map((p) => {
        const open = assignableAgents.find((a) => a.hubUserId === p.hubUserId)?.openAssigned ?? 0;
        return (
          <div
            key={p.agentPhone}
            className="flex min-w-[7rem] flex-col items-center gap-1 rounded-xl border border-dashed border-primary/30 bg-card/80 p-2"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const id = e.dataTransfer.getData("application/x-callback-exotel-id");
              if (id && p.hubUserId) onDropAssign(id, p.hubUserId);
            }}
          >
            <div className="relative">
              <div className="flex size-11 items-center justify-center rounded-full bg-muted text-sm font-semibold">
                {p.hubUserName.slice(0, 1)}
              </div>
              <span
                className={cn(
                  "absolute bottom-0 right-0 size-2.5 rounded-full ring-2 ring-card",
                  p.state === "available" && "bg-emerald-500",
                  p.state === "on_call" && "bg-amber-500",
                  p.state === "offline" && "bg-muted-foreground/50",
                )}
              />
            </div>
            <span className="max-w-[6.5rem] truncate text-[11px] font-medium">{p.hubUserName.split(" ")[0]}</span>
            <span className="text-[10px] text-muted-foreground">{open} open</span>
            <span className="text-[9px] text-primary">Drop here</span>
          </div>
        );
      })}
    </div>
  );
}

function Column({
  title,
  count,
  children,
}: {
  title: string;
  count: number;
  children: React.ReactNode;
}) {
  return (
    <div className="min-w-[min(18rem,85vw)] flex-1">
      <div className="mb-2 flex items-center justify-between px-1">
        <h3 className="text-sm font-semibold">{title}</h3>
        <span className="rounded-full bg-muted px-2 py-0.5 text-xs tabular-nums">{count}</span>
      </div>
      <div className="flex flex-col gap-2">{children}</div>
    </div>
  );
}

export function CallAnalyticsCallbacksBoard({
  presenceAgents,
  canViewTeam,
  canManage,
  readOnly,
  canDial,
  dialBlockedReason,
  dialCooldownExotelIds,
  onDial,
  onOpenTimeline,
  search,
  liveOpenTotal,
}: {
  presenceAgents: PresenceAgent[];
  canViewTeam: boolean;
  canManage: boolean;
  readOnly: boolean;
  canDial: boolean;
  dialBlockedReason?: string | null;
  dialCooldownExotelIds?: Set<string>;
  onDial: (exotelId: string) => void;
  onOpenTimeline: (phone: string) => void;
  search?: string;
  liveOpenTotal?: number;
}) {
  const qc = useQueryClient();
  const { effective } = useAuth();
  const myHubId = effective?.id ?? null;
  const [myOnly, setMyOnly] = useState(!canViewTeam);
  const [closedOpen, setClosedOpen] = useState(false);

  const settingsQ = useQuery({
    queryKey: ["call-analytics-callback-assign-settings"],
    queryFn: () => api<{ slaMinutes: number }>("/api/call-analytics/callback-assign/settings"),
    staleTime: STALE.operational,
  });
  const slaMinutes = settingsQ.data?.slaMinutes ?? 30;

  const assignableQ = useQuery({
    queryKey: ["call-analytics-assignable-agents"],
    queryFn: () => api<{ agents: AssignableCallbackAgent[] }>("/api/call-analytics/callback-assign/assignable-agents"),
    enabled: canManage,
    staleTime: STALE.operational,
    refetchInterval: canManage ? 30_000 : false,
  });

  const q = useQuery({
    queryKey: ["call-analytics-supervisor-open"],
    queryFn: () =>
      api<{ items: OpenCallbackRow[]; closedToday?: OpenCallbackRow[] }>(
        "/api/call-analytics/callbacks/open/supervisor",
      ),
    staleTime: STALE.operational,
    refetchInterval: 30_000,
  });

  const assignMutation = useMutation({
    mutationFn: ({ exotelId, hubAgentId }: { exotelId: string; hubAgentId: string }) =>
      api(`/api/call-analytics/callbacks/${encodeURIComponent(exotelId)}/assign`, {
        method: "POST",
        body: JSON.stringify({ hubAgentId }),
      }),
    onSuccess: () => {
      toast.success("Callback reassigned");
      void qc.invalidateQueries({ queryKey: ["call-analytics-supervisor-open"] });
      void qc.invalidateQueries({ queryKey: ["call-analytics-metrics"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const searchTrim = (search ?? "").trim().toLowerCase();
  const searchDigits = searchTrim.replace(/\D/g, "");

  const allRows = q.data?.items ?? [];
  const closedToday = q.data?.closedToday ?? [];

  const filtered = useMemo(() => {
    let rows = allRows;
    if (myOnly && myHubId) rows = rows.filter((r) => r.assignedHubAgentId === myHubId);
    if (searchTrim.length < 2) return rows;
    return rows.filter((r) => {
      const phone = r.customerPhone.toLowerCase();
      const digits = phone.replace(/\D/g, "");
      if (searchDigits.length >= 4 && digits.includes(searchDigits)) return true;
      return (r.agentName ?? "").toLowerCase().includes(searchTrim) || (r.assignedToName ?? "").toLowerCase().includes(searchTrim);
    });
  }, [allRows, myHubId, myOnly, searchDigits, searchTrim]);

  const unassigned = filtered.filter((r) => !isAssigned(r));
  const assigned = filtered.filter((r) => isAssigned(r) && !isOverdue(r));
  const overdue = filtered.filter((r) => isOverdue(r));

  const invalidate = async () => {
    await qc.invalidateQueries({ queryKey: ["call-analytics-supervisor-open"] });
    await qc.invalidateQueries({ queryKey: ["call-analytics-metrics"] });
    await qc.invalidateQueries({ queryKey: ["call-analytics-assignable-agents"] });
  };

  if (q.isLoading) return <LoadingBlock page label="Loading callbacks…" />;

  const assignableAgents = assignableQ.data?.agents ?? [];
  const queueTotal = liveOpenTotal ?? allRows.length;

  return (
    <DataRefreshShell refreshing={Boolean(q.data) && q.isFetching} label="Refreshing callbacks…">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-muted-foreground">
            Live queue (24h) · {formatNumber(filtered.length, 0)} shown
            {queueTotal !== filtered.length ? ` · ${formatNumber(queueTotal, 0)} open total` : ""}
          </p>
          <label className="flex cursor-pointer items-center gap-2 text-sm">
            <input type="checkbox" className="size-4 rounded border" checked={myOnly} onChange={(e) => setMyOnly(e.target.checked)} />
            My callbacks
          </label>
        </div>

        {canManage ? (
          <WallboardDropRow
            presenceAgents={presenceAgents}
            assignableAgents={assignableAgents}
            onDropAssign={(exotelId, hubUserId) => assignMutation.mutate({ exotelId, hubAgentId: hubUserId })}
          />
        ) : null}

        <div className="flex gap-4 overflow-x-auto pb-2">
          <Column title="Unassigned" count={unassigned.length}>
            {unassigned.map((r) => (
              <CallbackCard
                key={r.id}
                row={r}
                slaMinutes={slaMinutes}
                assignableAgents={assignableAgents}
                canManage={canManage}
                readOnly={readOnly}
                canDial={canDial}
                dialBlockedReason={dialBlockedReason}
                dialCooldownExotelIds={dialCooldownExotelIds}
                onDial={onDial}
                onOpenTimeline={onOpenTimeline}
                onAssignDone={() => void invalidate()}
                draggable={canManage}
              />
            ))}
          </Column>
          <Column title="Assigned" count={assigned.length}>
            {assigned.map((r) => (
              <CallbackCard
                key={r.id}
                row={r}
                slaMinutes={slaMinutes}
                assignableAgents={assignableAgents}
                canManage={canManage}
                readOnly={readOnly}
                canDial={canDial}
                dialBlockedReason={dialBlockedReason}
                dialCooldownExotelIds={dialCooldownExotelIds}
                onDial={onDial}
                onOpenTimeline={onOpenTimeline}
                onAssignDone={() => void invalidate()}
                draggable={canManage}
              />
            ))}
          </Column>
          <Column title="Overdue" count={overdue.length}>
            {overdue.map((r) => (
              <CallbackCard
                key={r.id}
                row={r}
                slaMinutes={slaMinutes}
                assignableAgents={assignableAgents}
                canManage={canManage}
                readOnly={readOnly}
                canDial={canDial}
                dialBlockedReason={dialBlockedReason}
                dialCooldownExotelIds={dialCooldownExotelIds}
                onDial={onDial}
                onOpenTimeline={onOpenTimeline}
                onAssignDone={() => void invalidate()}
                draggable={canManage}
              />
            ))}
          </Column>
        </div>

        <div className="rounded-xl border bg-card">
          <button
            type="button"
            className="flex w-full items-center justify-between px-4 py-3 text-sm font-medium"
            onClick={() => setClosedOpen((o) => !o)}
          >
            Closed today
            <span className="flex items-center gap-2 text-xs font-normal text-muted-foreground">
              {closedToday.length}
              <ChevronDown className={cn("size-4 transition", closedOpen && "rotate-180")} />
            </span>
          </button>
          {closedOpen && closedToday.length ? (
            <div className="flex gap-2 overflow-x-auto border-t p-3">
              {closedToday.map((r) => (
                <CallbackCard
                  key={r.id}
                  row={r}
                  slaMinutes={slaMinutes}
                  assignableAgents={assignableAgents}
                  canManage={false}
                  readOnly
                  canDial={canDial}
                  dialBlockedReason={dialBlockedReason}
                  dialCooldownExotelIds={dialCooldownExotelIds}
                  onDial={onDial}
                  onOpenTimeline={onOpenTimeline}
                  onAssignDone={() => void invalidate()}
                />
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </DataRefreshShell>
  );
}