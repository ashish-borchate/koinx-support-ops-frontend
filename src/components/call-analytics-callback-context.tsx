import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { CallRecordingListen } from "@/components/call-recording-listen";
import { STALE } from "@/lib/query-client";

function fmtDuration(sec: number) {
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}m ${s}s`;
}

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
          talkTimeSec: number;
        } | null;
        lastConnectedRecordingExotelId: string | null;
        callbackAttempts: Array<{
          startAt: string;
          agentName: string | null;
          outcome: string;
          talkTimeSec: number;
        }>;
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
          {q.data.lastCall.agentName ?? "—"} — {q.data.lastCall.outcome} — {fmtDuration(q.data.lastCall.talkTimeSec)}
        </p>
      ) : (
        <p className="text-muted-foreground">No prior call on file.</p>
      )}
      {q.data.lastConnectedRecordingExotelId ? (
        <p className="flex flex-wrap items-center gap-1">
          Last connected recording: <CallRecordingListen exotelId={q.data.lastConnectedRecordingExotelId} />
        </p>
      ) : null}
      {q.data.callbackAttempts.length ? (
        <ul className="list-disc pl-4 text-muted-foreground">
          {q.data.callbackAttempts.map((c, i) => (
            <li key={i}>
              Attempt{" "}
              {new Date(c.startAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} — {c.agentName ?? "—"} —{" "}
              {c.outcome}
              {c.talkTimeSec > 0 ? ` (${fmtDuration(c.talkTimeSec)})` : ""}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground">No outbound attempts since this queue item.</p>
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
      ) : null}
    </div>
  );
}