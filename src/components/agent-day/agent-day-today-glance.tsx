import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { STALE } from "@/lib/query-client";

type Glance = {
  calls: { inbound: number; outbound: number; missed: number; openCallbacks: number };
  pendingBreakdown: { type: string; label: string; count: number }[];
  guidesBehind: { agentId: string; agentName: string; done: number; required: number }[];
};

export function AgentDayTodayGlance() {
  const q = useQuery({
    queryKey: ["agent-day-today-glance"],
    queryFn: () => api<Glance>("/api/agent-day/today-glance"),
    staleTime: STALE.operational,
  });
  const g = q.data;
  if (!g) return null;
  return (
    <div className="rounded-xl border bg-muted/20 px-4 py-3 text-xs">
      <p className="mb-2 font-semibold text-foreground">Today at a glance</p>
      <div className="flex flex-wrap gap-x-6 gap-y-2 text-muted-foreground">
        <span>
          Calls <span className="tabular-nums text-foreground">{g.calls.inbound}</span> in ·{" "}
          <span className="tabular-nums text-foreground">{g.calls.outbound}</span> out ·{" "}
          <span className="tabular-nums text-foreground">{g.calls.missed}</span> missed ·{" "}
          <span className="tabular-nums text-foreground">{g.calls.openCallbacks}</span> open callbacks
        </span>
        {g.pendingBreakdown.length ?
          <span>
            Pending:{" "}
            {g.pendingBreakdown.map((p, i) => (
              <span key={p.type}>
                {i > 0 ? ", " : ""}
                <span className="tabular-nums text-foreground">{p.count}</span> {p.label}
              </span>
            ))}
          </span>
        : null}
        {g.guidesBehind.length ?
          <span>
            Guides not done:{" "}
            {g.guidesBehind.map((a, i) => (
              <span key={a.agentId}>
                {i > 0 ? ", " : ""}
                {a.agentName} ({a.done}/{a.required})
              </span>
            ))}
          </span>
        : null}
      </div>
    </div>
  );
}