import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { LoadingBlock } from "@/components/bits";
import { api } from "@/lib/api";
import { STALE } from "@/lib/query-client";

export function CustomerTimelinePanel({
  phone,
  onReview,
}: {
  phone: string;
  onReview?: (exotelId: string) => void;
}) {
  const q = useQuery({
    queryKey: ["call-analytics-customer-timeline", phone],
    queryFn: () =>
      api<{
        customerPhone: string;
        calls: Array<{
          exotelId: string;
          startAt: string;
          direction: string;
          agentName: string | null;
          outcome: string;
          talkTimeSec: number;
          recordingUrl: string | null;
        }>;
        callbacks: Array<{
          exotelId: string;
          outcome: string;
          teamCallback: boolean;
          callbackAttempts: number;
        }>;
        freshdesk: { available: boolean; reason?: string; tickets?: Array<{ id: number; subject: string; url: string }> };
      }>(`/api/call-analytics/customer-timeline?phone=${encodeURIComponent(phone)}`),
    enabled: phone.replace(/\D/g, "").length >= 10,
    staleTime: STALE.operational,
  });

  if (q.isLoading) return <LoadingBlock label="Loading customer timeline…" />;
  if (q.isError) return <p className="text-sm text-destructive">{(q.error as Error).message}</p>;
  if (!q.data) return null;

  return (
    <section className="mt-2 space-y-3 rounded-lg border bg-card p-4">
      <h3 className="text-sm font-semibold">Customer timeline — {q.data.customerPhone}</h3>
      {!q.data.freshdesk.available ? (
        <p className="text-xs text-muted-foreground">{q.data.freshdesk.reason ?? "No Freshdesk tickets linked."}</p>
      ) : null}
      <div className="max-h-64 overflow-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-xs text-muted-foreground">
              <th className="px-2 py-1">When (IST)</th>
              <th className="px-2 py-1">In/Out</th>
              <th className="px-2 py-1">Agent</th>
              <th className="px-2 py-1">Outcome</th>
              <th className="px-2 py-1">Talk</th>
              <th className="px-2 py-1" />
            </tr>
          </thead>
          <tbody>
            {q.data.calls.map((c) => (
              <tr key={c.exotelId} className="border-b border-border/40">
                <td className="px-2 py-1 text-xs tabular-nums whitespace-nowrap">
                  {new Date(c.startAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}
                </td>
                <td className="px-2 py-1 capitalize">{c.direction}</td>
                <td className="px-2 py-1">{c.agentName ?? "—"}</td>
                <td className="px-2 py-1">{c.outcome}</td>
                <td className="px-2 py-1 tabular-nums">{c.talkTimeSec}s</td>
                <td className="px-2 py-1">
                  {c.recordingUrl ? (
                    <a className="text-xs text-primary underline" href={c.recordingUrl} target="_blank" rel="noreferrer">
                      Recording
                    </a>
                  ) : onReview ? (
                    <Button type="button" size="sm" variant="ghost" className="h-7 text-xs" onClick={() => onReview(c.exotelId)}>
                      Review
                    </Button>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {q.data.callbacks.length ? (
        <p className="text-xs text-muted-foreground">
          Callback rows: {q.data.callbacks.length} (open/closed mixed in call list above).
        </p>
      ) : null}
    </section>
  );
}