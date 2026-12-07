import { Fragment, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Phone } from "lucide-react";
import { cn } from "@/lib/utils";
import { LoadingBlock, SectionHeader } from "@/components/bits";
import { CallbackContextPanel } from "@/components/call-analytics-callback-context";
import { CustomerPhoneButton } from "@/components/call-analytics-customer-timeline";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { formatNumber } from "@/lib/format";
import { STALE } from "@/lib/query-client";

export type OpenCallbackRow = {
  id: string;
  exotelId?: string;
  agentName: string | null;
  customerPhone: string;
  startAt: string;
  afterHours?: boolean;
  ivrDrop?: boolean;
  afterHoursLabel?: string | null;
  late?: boolean;
  lateLabel: string | null;
  attemptLabel: string;
  reachedLabel: string;
  ageHours: number;
  overdue24h?: boolean;
};

type MyDayOpenRow = OpenCallbackRow;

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

function CallbackActions({
  exotelId,
  canDial,
  dialBlockedReason,
  dialCooldownExotelIds,
  onDial,
  contextExotelId,
  setContextExotelId,
}: {
  exotelId?: string;
  canDial: boolean;
  dialBlockedReason?: string | null;
  dialCooldownExotelIds?: Set<string>;
  onDial: (exotelId: string) => void;
  contextExotelId: string | null;
  setContextExotelId: (id: string | null) => void;
}) {
  const onCooldown = Boolean(exotelId && dialCooldownExotelIds?.has(exotelId));
  const callDisabled = !canDial || !exotelId || onCooldown;
  return (
    <div className="flex flex-wrap gap-1">
      {exotelId ? (
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-7 gap-1"
          disabled={callDisabled}
          title={
            onCooldown
              ? "Wait 60s before calling again"
              : !canDial
                ? dialBlockedReason ?? undefined
                : undefined
          }
          onClick={() => onDial(exotelId)}
        >
          <Phone className="size-3" /> Call
        </Button>
      ) : null}
      {exotelId ? (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="h-7 text-xs"
          onClick={() => setContextExotelId(contextExotelId === exotelId ? null : exotelId)}
        >
          Context
        </Button>
      ) : null}
    </div>
  );
}

function SubTabNav({
  value,
  onChange,
}: {
  value: "my" | "team";
  onChange: (v: "my" | "team") => void;
}) {
  return (
    <nav className="flex flex-wrap gap-1.5" aria-label="Open callbacks view">
      {(
        [
          { id: "my" as const, label: "My callbacks" },
          { id: "team" as const, label: "Team callbacks" },
        ] as const
      ).map((mode) => (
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
  dialCooldownExotelIds,
  onOpenCustomerTimeline,
  onShowTeamCallbacks,
}: {
  search: string;
  onDial: (exotelId: string) => void;
  canDial: boolean;
  dialBlockedReason?: string | null;
  dialCooldownExotelIds?: Set<string>;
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

  if (q.isLoading) return <LoadingBlock label="Loading your callbacks…" />;

  const agent = q.data?.mode === "agent" ? q.data : null;

  if (!agent) {
    return (
      <p className="text-sm text-muted-foreground">
        Ask an admin to map your Exotel number to see your missed calls and shared after-hours / IVR callback queue.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">
        Your open missed calls · {formatNumber(agent.openCallbacksCount, 0)} assigned to you · {agent.agentPhone}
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
                    <td className="px-2 py-2 tabular-nums text-xs">{r.ageHours}h</td>
                    <td className="px-2 py-2">
                      <CallbackActions
                        exotelId={r.exotelId}
                        canDial={canDial}
                        dialBlockedReason={dialBlockedReason}
                        dialCooldownExotelIds={dialCooldownExotelIds}
                        onDial={onDial}
                        contextExotelId={contextExotelId}
                        setContextExotelId={setContextExotelId}
                      />
                    </td>
                  </tr>
                  {r.exotelId && contextExotelId === r.exotelId ? (
                    <tr>
                      <td colSpan={6} className="px-2 pb-2">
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
  );
}

function TeamCallbacksPanel({
  search,
  onDial,
  canDial,
  dialBlockedReason,
  dialCooldownExotelIds,
  onOpenCustomerTimeline,
}: {
  search: string;
  onDial: (exotelId: string) => void;
  canDial: boolean;
  dialBlockedReason?: string | null;
  dialCooldownExotelIds?: Set<string>;
  onOpenCustomerTimeline: (phone: string) => void;
}) {
  const [contextExotelId, setContextExotelId] = useState<string | null>(null);

  const q = useQuery({
    queryKey: ["call-analytics-supervisor-open"],
    queryFn: () => api<{ items: OpenCallbackRow[] }>("/api/call-analytics/callbacks/open/supervisor"),
    staleTime: STALE.operational,
  });

  const searchTrim = search.trim().toLowerCase();
  const searchDigits = searchTrim.replace(/\D/g, "");

  const items = useMemo(() => {
    const rows = q.data?.items ?? [];
    if (searchTrim.length < 2) return rows;
    return rows.filter((r) => {
      const agent = (r.agentName ?? "").toLowerCase();
      const phone = r.customerPhone.toLowerCase();
      const phoneDigits = phone.replace(/\D/g, "");
      if (searchDigits.length >= 4 && phoneDigits.includes(searchDigits)) return true;
      return agent.includes(searchTrim) || phone.includes(searchTrim);
    });
  }, [q.data?.items, searchDigits, searchTrim]);

  if (q.isLoading) return <LoadingBlock label="Loading team callbacks…" />;
  if (q.isError) return <p className="text-sm text-destructive">{(q.error as Error).message}</p>;

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">
        All agents — missed calls, after-hours, and IVR drops not yet closed ({formatNumber(q.data?.items.length ?? 0, 0)}{" "}
        open).
      </p>
      {items.length ? (
        <div className="overflow-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th className="px-2 py-2">Agent</th>
                <th className="px-2 py-2">Customer</th>
                <th className="px-2 py-2">Missed (IST)</th>
                <th className="px-2 py-2">Callback</th>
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
                      r.overdue24h && "bg-destructive/10 text-destructive",
                    )}
                  >
                    <td className="px-2 py-2">{r.agentName ?? "—"}</td>
                    <td className="px-2 py-2">
                      <CustomerPhoneButton phone={r.customerPhone} onOpenTimeline={onOpenCustomerTimeline} />
                    </td>
                    <td className="px-2 py-2 text-xs tabular-nums">
                      {new Date(r.startAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}
                    </td>
                    <td className="px-2 py-2">
                      <CallbackStatusBadge
                        lateLabel={r.lateLabel}
                        reachedLabel={r.reachedLabel}
                        attemptLabel={r.attemptLabel}
                      />
                    </td>
                    <td className="px-2 py-2 tabular-nums text-xs">{r.ageHours}h</td>
                    <td className="px-2 py-2">
                      <CallbackActions
                        exotelId={r.exotelId}
                        canDial={canDial}
                        dialBlockedReason={dialBlockedReason}
                        dialCooldownExotelIds={dialCooldownExotelIds}
                        onDial={onDial}
                        contextExotelId={contextExotelId}
                        setContextExotelId={setContextExotelId}
                      />
                    </td>
                  </tr>
                  {r.exotelId && contextExotelId === r.exotelId ? (
                    <tr>
                      <td colSpan={6} className="px-2 pb-2">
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
          {searchTrim.length >= 2 ? "No open callbacks match your search." : "No open callbacks across the team."}
        </p>
      )}
      {searchTrim.length >= 2 && items.length > 0 && q.data?.items.length ? (
        <p className="text-xs text-muted-foreground">
          Showing {items.length} of {q.data.items.length} team callbacks.
        </p>
      ) : null}
    </div>
  );
}

export function CallAnalyticsOpenCallbacksTab({
  onDial,
  canDial,
  dialBlockedReason,
  dialCooldownExotelIds,
  onOpenCustomerTimeline,
}: {
  onDial: (exotelId: string) => void;
  canDial: boolean;
  dialBlockedReason?: string | null;
  dialCooldownExotelIds?: Set<string>;
  onOpenCustomerTimeline: (phone: string) => void;
}) {
  const [scope, setScope] = useState<"my" | "team">("my");
  const [search, setSearch] = useState("");

  return (
    <section className="space-y-4 rounded-lg border bg-card p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
        <div>
          <SectionHeader title="Open callbacks" className="mb-2" />
          <SubTabNav value={scope} onChange={setScope} />
        </div>
        <Input
          className="h-9 w-full min-w-[12rem] bg-card sm:w-[16rem]"
          placeholder={scope === "my" ? "Search customer phone" : "Search agent or customer"}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search open callbacks"
        />
      </div>

      {scope === "my" ? (
        <MyCallbacksPanel
          search={search}
          onDial={onDial}
          canDial={canDial}
          dialBlockedReason={dialBlockedReason}
          dialCooldownExotelIds={dialCooldownExotelIds}
          onOpenCustomerTimeline={onOpenCustomerTimeline}
          onShowTeamCallbacks={() => setScope("team")}
        />
      ) : (
        <TeamCallbacksPanel
          search={search}
          onDial={onDial}
          canDial={canDial}
          dialBlockedReason={dialBlockedReason}
          dialCooldownExotelIds={dialCooldownExotelIds}
          onOpenCustomerTimeline={onOpenCustomerTimeline}
        />
      )}
    </section>
  );
}