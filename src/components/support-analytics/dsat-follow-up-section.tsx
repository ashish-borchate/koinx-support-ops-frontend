import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { SectionHeader } from "@/components/bits";
import { api } from "@/lib/api";
import { STALE } from "@/lib/query-client";
import { FreshdeskTicketLink } from "@/lib/freshdesk-ticket";
import { cn } from "@/lib/utils";
import { CheckCircle2, Circle } from "lucide-react";
import { DsatFollowUpModal, type CsatFollowUpView } from "@/components/support-analytics/dsat-follow-up-modal";
import { PerformanceExcludedChip } from "@/components/support-analytics/csat-excluded-chip";

export type DsatFollowUpRow = {
  id: string;
  ticketNumber: string | null;
  customerName: string;
  agentName: string | null;
  classification: string;
  score: number | null;
  ratingAt: string;
  feedbackPreview: string;
  feedbackText: string;
  excludedFromAgentPerformance: boolean;
  followUp: CsatFollowUpView & { slaLabel?: string | null; slaTone?: "muted" | "amber" | "red" | null };
  canManageFollowUp: boolean;
};

function formatIstShort(iso: string) {
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  }).format(new Date(iso));
}

function classificationLabel(classification: string, score: number | null) {
  const base = classification === "neutral" ? "Neutral" : "Negative";
  return score != null ? `${base} (${score})` : base;
}

export function DsatFollowUpSection({
  analysisQs,
  queryKeyPrefix,
  canManage,
}: {
  analysisQs: string;
  queryKeyPrefix: unknown[];
  canManage: boolean;
}) {
  const [pendingOnly, setPendingOnly] = useState(true);
  const [active, setActive] = useState<DsatFollowUpRow | null>(null);

  const followUps = useQuery({
    queryKey: [...queryKeyPrefix, "follow-ups", analysisQs],
    queryFn: () =>
      api<{ rows: DsatFollowUpRow[]; summary: { total: number; done: number; overdue: number } }>(
        `/api/support-analytics/csat/follow-ups?${analysisQs}`,
      ),
    staleTime: STALE.operational,
  });

  const rows = useMemo(() => {
    const list = followUps.data?.rows ?? [];
    return pendingOnly ? list.filter((r) => !r.followUp.done) : list;
  }, [followUps.data?.rows, pendingOnly]);

  const summary = followUps.data?.summary;

  return (
    <section className="space-y-2">
      <SectionHeader
        title="DSAT follow-up"
        action={
          <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
            {summary ? (
              <span>
                Follow-ups: {summary.done} of {summary.total} done
                {summary.overdue > 0 ? ` · ${summary.overdue} overdue` : ""}
              </span>
            ) : null}
            <label className="flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                className="size-3.5 rounded border"
                checked={pendingOnly}
                onChange={(e) => setPendingOnly(e.target.checked)}
              />
              Pending only
            </label>
          </div>
        }
      />

      {followUps.isLoading ? <p className="text-sm text-muted-foreground">Loading follow-ups…</p> : null}
      {!followUps.isLoading && rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">No DSAT ratings need follow-up for this filter.</p>
      ) : null}

      {rows.length > 0 ? (
        <div className="overflow-x-auto rounded-lg border border-border/60">
          <table className="w-full min-w-[56rem] text-sm">
            <thead className="sticky top-0 z-[1] border-b bg-muted/50 text-left text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-3 py-2.5">Date (IST)</th>
                <th className="px-3 py-2.5">Customer</th>
                <th className="px-3 py-2.5">Ticket #</th>
                <th className="px-3 py-2.5">Agent</th>
                <th className="px-3 py-2.5">Rating</th>
                <th className="px-3 py-2.5">Customer comment</th>
                <th className="px-3 py-2.5 text-right">Follow-up</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="h-12 border-t border-border/40">
                  <td className="px-3 py-2 align-middle text-xs whitespace-nowrap">{formatIstShort(row.ratingAt)}</td>
                  <td className="max-w-[10rem] truncate px-3 py-2 align-middle" title={row.customerName}>
                    {row.customerName}
                  </td>
                  <td className="px-3 py-2 align-middle">
                    {row.ticketNumber ? <FreshdeskTicketLink ticketRef={row.ticketNumber} /> : "—"}
                  </td>
                  <td className="px-3 py-2 align-middle">{row.agentName ?? "Unmapped"}</td>
                  <td className="px-3 py-2 align-middle">
                    <span className="inline-flex items-center gap-1.5">
                      {classificationLabel(row.classification, row.score)}
                      {row.excludedFromAgentPerformance ? <PerformanceExcludedChip compact /> : null}
                    </span>
                  </td>
                  <td
                    className="max-w-[14rem] truncate px-3 py-2 align-middle text-xs text-muted-foreground"
                    title={row.feedbackText || undefined}
                  >
                    {row.feedbackPreview || "—"}
                  </td>
                  <td className="px-3 py-2 align-middle text-right">
                    <button
                      type="button"
                      className="inline-flex max-w-[11rem] flex-col items-end gap-0.5 text-left"
                      onClick={() => setActive(row)}
                    >
                      {row.followUp.done ? (
                        <>
                          <CheckCircle2 className="size-5 text-emerald-600" aria-hidden />
                          <span className="text-[10px] leading-snug text-emerald-800 dark:text-emerald-200">
                            {row.followUp.doneLabel}
                            {row.followUp.timingLabel ? ` · ${row.followUp.timingLabel}` : ""}
                          </span>
                        </>
                      ) : (
                        <>
                          <Circle className="size-5 text-muted-foreground" aria-hidden />
                          {row.followUp.slaLabel ? (
                            <span
                              className={cn(
                                "text-[10px]",
                                row.followUp.slaTone === "red"
                                  ? "text-destructive"
                                  : row.followUp.slaTone === "amber"
                                    ? "text-amber-700 dark:text-amber-300"
                                    : "text-muted-foreground",
                              )}
                            >
                              {row.followUp.slaLabel}
                            </span>
                          ) : null}
                        </>
                      )}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {active ? (
        <DsatFollowUpModal
          open={Boolean(active)}
          onOpenChange={(o) => !o && setActive(null)}
          ratingId={active.id}
          followUp={active.followUp}
          canEdit={canManage && active.canManageFollowUp}
          analysisQueryKey={[...queryKeyPrefix, "follow-ups"]}
        />
      ) : null}
    </section>
  );
}