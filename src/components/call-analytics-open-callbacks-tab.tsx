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
  lateLabel: string | null;
  attemptLabel: string;
  reachedLabel: string;
  ageHours: number;
  overdue24h: boolean;
};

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
  const [contextExotelId, setContextExotelId] = useState<string | null>(null);
  const [search, setSearch] = useState("");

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

  if (q.isLoading) return <LoadingBlock label="Loading open callbacks…" />;
  if (q.isError) return <p className="text-sm text-destructive">{(q.error as Error).message}</p>;

  return (
    <section className="space-y-4 rounded-lg border bg-card p-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <SectionHeader title="Open callbacks" className="mb-0" />
          <p className="mt-1 text-xs text-muted-foreground">
            Live team queue — missed calls, after-hours, and IVR drops not yet closed. Use Call or Context on any row.
          </p>
        </div>
        <Input
          className="h-9 w-full min-w-[12rem] bg-card sm:w-[16rem]"
          placeholder="Search agent or customer"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search open callbacks"
        />
      </div>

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
              {items.map((r) => {
                const onCooldown = Boolean(r.exotelId && dialCooldownExotelIds?.has(r.exotelId));
                const callDisabled = !canDial || !r.exotelId || onCooldown;
                return (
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
                      <td className="px-2 py-2 whitespace-nowrap text-xs tabular-nums">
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
                        <div className="flex flex-wrap gap-1">
                          {r.exotelId ? (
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
                              onClick={() => onDial(r.exotelId!)}
                            >
                              <Phone className="size-3" /> Call
                            </Button>
                          ) : null}
                          {r.exotelId ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-7 text-xs"
                              onClick={() =>
                                setContextExotelId(contextExotelId === r.exotelId ? null : r.exotelId ?? null)
                              }
                            >
                              Context
                            </Button>
                          ) : null}
                        </div>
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
                );
              })}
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
          Showing {items.length} of {q.data.items.length} open callbacks.
        </p>
      ) : null}
    </section>
  );
}