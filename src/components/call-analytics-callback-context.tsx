import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { STALE } from "@/lib/query-client";

export function CallbackContextPanel({ exotelId, open }: { exotelId: string; open: boolean }) {
  const q = useQuery({
    queryKey: ["call-analytics-callback-context", exotelId],
    queryFn: () =>
      api<{
        inboundTodayCount: number;
        lastCall: {
          startAt: string;
          agentName: string | null;
          outcome: string;
          direction: string;
        } | null;
        previousCallbacks: Array<{
          closedAt: string | null;
          agentName: string | null;
          reached: boolean;
          timeToCallbackSec: number | null;
        }>;
      }>(`/api/call-analytics/callbacks/${encodeURIComponent(exotelId)}/context`),
    enabled: open && Boolean(exotelId),
    staleTime: STALE.operational,
  });

  if (!open) return null;
  if (q.isLoading) return <p className="px-2 py-1 text-xs text-muted-foreground">Loading context…</p>;
  if (!q.data) return null;

  return (
    <div className="mt-1 space-y-1 rounded border border-border/50 bg-muted/30 p-2 text-xs">
      <p>
        Called <strong>{q.data.inboundTodayCount}</strong> time(s) inbound today
      </p>
      {q.data.lastCall ? (
        <p>
          Last call:{" "}
          {new Date(q.data.lastCall.startAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} —{" "}
          {q.data.lastCall.agentName ?? "—"} — {q.data.lastCall.outcome}
        </p>
      ) : (
        <p className="text-muted-foreground">No prior call on file.</p>
      )}
      {q.data.previousCallbacks.length ? (
        <ul className="list-disc pl-4 text-muted-foreground">
          {q.data.previousCallbacks.map((c, i) => (
            <li key={i}>
              Prior CB {c.closedAt ? new Date(c.closedAt).toLocaleDateString("en-IN") : "—"} — {c.agentName ?? "—"} —{" "}
              {c.reached ? "reached" : "attempted"}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground">No previous callbacks closed.</p>
      )}
    </div>
  );
}