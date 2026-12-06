import { Fragment, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Phone } from "lucide-react";
import { cn } from "@/lib/utils";
import { LoadingBlock, SectionHeader } from "@/components/bits";
import { CallbackContextPanel } from "@/components/call-analytics-callback-context";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { formatNumber } from "@/lib/format";
import { STALE } from "@/lib/query-client";

type OpenCallbackItem = {
  id: string;
  exotelId?: string;
  customerPhone: string;
  afterHoursLabel?: string | null;
  late?: boolean;
  lateLabel?: string | null;
  attemptLabel?: string;
};

export function CallAnalyticsOpenCallbackQueue({
  onDial,
  canDial,
  dialBlockedReason,
  dialCooldownExotelIds,
  onViewTeamQueue,
}: {
  onDial: (exotelId: string) => void;
  canDial: boolean;
  dialBlockedReason?: string | null;
  dialCooldownExotelIds?: Set<string>;
  onViewTeamQueue?: () => void;
}) {
  const [contextId, setContextId] = useState<string | null>(null);

  const q = useQuery({
    queryKey: ["call-analytics-my-day"],
    queryFn: () =>
      api<
        | { mode: "team"; dateIst: string }
        | {
            mode: "agent";
            dateIst: string;
            agentPhone: string;
            openCallbacksCount: number;
            openCallbacks: OpenCallbackItem[];
          }
      >("/api/call-analytics/my-day"),
    staleTime: STALE.operational,
  });

  if (q.isLoading) return <LoadingBlock label="Loading open callbacks…" />;

  const agent = q.data?.mode === "agent" ? q.data : null;

  return (
    <section className="space-y-3 rounded-lg border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SectionHeader title="Open callback queue" className="mb-0" />
        {onViewTeamQueue ? (
          <Button type="button" size="sm" variant="outline" className="h-8" onClick={onViewTeamQueue}>
            All team open callbacks
          </Button>
        ) : null}
      </div>
      <p className="text-xs text-muted-foreground">
        {agent
          ? `Today (${agent.dateIst}) · ${formatNumber(agent.openCallbacksCount, 0)} open · ${agent.agentPhone}`
          : "Map your Exotel number to see your personal callback queue."}
      </p>
      {!agent ? (
        <p className="text-sm text-muted-foreground">Ask an admin to map your Exotel number.</p>
      ) : agent.openCallbacks.length ? (
        <ul className="space-y-0 text-sm">
          {agent.openCallbacks.map((r) => {
            const onCooldown = Boolean(r.exotelId && dialCooldownExotelIds?.has(r.exotelId));
            const callDisabled = !canDial || !r.exotelId || onCooldown;
            return (
              <Fragment key={r.id}>
                <li
                  className={cn(
                    "flex flex-wrap items-center gap-2 border-b border-border/40 py-1.5",
                    r.late && "bg-amber-500/5",
                  )}
                >
                  <span className="font-mono text-xs">{r.customerPhone}</span>
                  {r.afterHoursLabel ? <span className="text-xs text-sky-700">{r.afterHoursLabel}</span> : null}
                  {r.lateLabel ? <span className="text-xs font-medium text-destructive">{r.lateLabel}</span> : null}
                  {r.attemptLabel ? <span className="text-xs text-muted-foreground">{r.attemptLabel} attempts</span> : null}
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 gap-1"
                    disabled={callDisabled}
                    title={
                      onCooldown
                        ? "Wait 60s before calling this item again"
                        : !canDial
                          ? dialBlockedReason ?? "Map your Exotel number to enable click-to-call"
                          : undefined
                    }
                    onClick={() => r.exotelId && onDial(r.exotelId)}
                  >
                    <Phone className="size-3" /> Call
                  </Button>
                  {r.exotelId ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-7 text-xs"
                      onClick={() => setContextId(contextId === r.exotelId ? null : r.exotelId ?? null)}
                    >
                      Context
                    </Button>
                  ) : null}
                </li>
                {r.exotelId && contextId === r.exotelId ? (
                  <li className="pb-2">
                    <CallbackContextPanel exotelId={r.exotelId} open />
                  </li>
                ) : null}
              </Fragment>
            );
          })}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">No open callbacks right now.</p>
      )}
    </section>
  );
}