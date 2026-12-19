import { useQuery } from "@tanstack/react-query";
import { AlertTriangle } from "lucide-react";
import { api } from "@/lib/api";
import { STALE } from "@/lib/query-client";
import { cn } from "@/lib/utils";
import { ExotelAvailabilityToggle } from "@/components/exotel-availability-toggle";

export type AgentStatusRosterRow = {
  hubUserId: string;
  hubUserName: string;
  agentPhone: string;
  exotelState: "available" | "on_call" | "offline";
  exotelStateLabel: string;
  shiftStatus: "working" | "leave" | "off";
  shiftLabel: string;
  calendarMismatch: boolean;
};

const STATE_DOT: Record<AgentStatusRosterRow["exotelState"], string> = {
  available: "bg-emerald-500",
  on_call: "bg-amber-500",
  offline: "bg-muted-foreground/50",
};

export function CallAnalyticsAgentStatusRoster({ enabled }: { enabled: boolean; canToggleOthers?: boolean }) {
  const q = useQuery({
    queryKey: ["call-analytics-agent-status-roster"],
    queryFn: () =>
      api<{ asOf: string; dateIst: string; agents: AgentStatusRosterRow[] }>(
        "/api/call-analytics/presence/agent-status-roster",
      ),
    enabled,
    staleTime: STALE.operational,
    refetchInterval: enabled ? 60_000 : false,
  });

  if (q.isLoading) return <p className="text-sm text-muted-foreground">Loading agent roster…</p>;
  if (!q.data?.agents.length) return <p className="text-sm text-muted-foreground">No support agents mapped.</p>;

  return (
    <AgentStatusRosterTable agents={q.data.agents} asOf={q.data.asOf} />
  );
}

function AgentStatusRosterTable({ agents, asOf }: { agents: AgentStatusRosterRow[]; asOf: string }) {
  return (
    <section className="space-y-2">
      <p className="text-xs text-muted-foreground">
        Shift calendar + Exotel · as of{" "}
        {new Date(asOf).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" })}
      </p>
      <div className="overflow-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b bg-muted/30 text-left text-xs text-muted-foreground">
              <th className="px-3 py-2">Agent</th>
              <th className="px-3 py-2">Exotel</th>
              <th className="px-3 py-2">Shift calendar</th>
              <th className="px-3 py-2">Availability</th>
            </tr>
          </thead>
          <tbody>
            {agents.map((a) => (
              <tr key={a.hubUserId} className="border-b border-border/40">
                <td className="px-3 py-2">
                  <div className="flex items-center gap-2">
                    <span className={cn("size-2 shrink-0 rounded-full", STATE_DOT[a.exotelState])} />
                    <span className="font-medium">{a.hubUserName}</span>
                    {a.calendarMismatch ? (
                      <span
                        className="inline-flex items-center gap-0.5 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-800"
                        title="Online in Exotel but off shift or on leave"
                      >
                        <AlertTriangle className="size-3" />
                        Mismatch
                      </span>
                    ) : null}
                  </div>
                  <p className="text-[10px] text-muted-foreground tabular-nums">{a.agentPhone}</p>
                </td>
                <td className="px-3 py-2 text-xs">{a.exotelStateLabel}</td>
                <td className="px-3 py-2 text-xs">{a.shiftLabel}</td>
                <td className="px-3 py-2">
                  <ExotelAvailabilityToggle hubUserId={a.hubUserId} agentName={a.hubUserName} compact />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}