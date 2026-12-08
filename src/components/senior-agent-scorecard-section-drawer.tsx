import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { LoadingBlock } from "@/components/bits";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { api } from "@/lib/api";
import { formatWhen } from "@/lib/format";
import { SECTION_DISPLAY_LABELS } from "@/lib/senior-agent-scorecard-format";
import type { Review } from "@/pages/qa-types";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  seniorUserId: string;
  weekStartIst: string;
  sectionKey: string;
};

type RubricCheckpoint = { key: string; title: string; maxPoints: number };
type RubricCategory = { key: string; label: string; checkpoints: RubricCheckpoint[] };

export function SeniorAgentScorecardSectionDrawer({
  open,
  onOpenChange,
  seniorUserId,
  weekStartIst,
  sectionKey,
}: Props) {
  const [reviewId, setReviewId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) setReviewId(null);
  }, [open, sectionKey, weekStartIst]);

  const detailQ = useQuery({
    queryKey: ["sr-section-detail", seniorUserId, weekStartIst, sectionKey],
    queryFn: () =>
      api<{ detail: Record<string, unknown> }>(
        `/api/senior-agent-scorecard/${encodeURIComponent(seniorUserId)}/section-detail?weekStartIst=${weekStartIst}&sectionKey=${sectionKey}`,
      ),
    enabled: open && Boolean(seniorUserId) && Boolean(sectionKey),
  });

  const rubricQ = useQuery({
    queryKey: ["qa-checklist-rubric"],
    queryFn: () =>
      api<{ categories: RubricCategory[] }>("/api/qa/checklist/v1/rubric"),
    enabled: open && Boolean(reviewId),
  });

  const reviewQ = useQuery({
    queryKey: ["qa", reviewId],
    queryFn: () => api<{ review: Review }>(`/api/qa/${reviewId}`),
    enabled: Boolean(reviewId),
  });

  const titleByKey = useMemo(() => {
    const map = new Map<string, string>();
    for (const cat of rubricQ.data?.categories ?? []) {
      for (const cp of cat.checkpoints) map.set(cp.key, cp.title);
    }
    return map;
  }, [rubricQ.data]);

  const d = detailQ.data?.detail ?? {};

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:max-w-xl overflow-y-auto">
        <SheetHeader>
          <SheetTitle>{SECTION_DISPLAY_LABELS[sectionKey] ?? sectionKey}</SheetTitle>
        </SheetHeader>
        {detailQ.isLoading ? <LoadingBlock label="Loading…" /> : null}

        {reviewId && reviewQ.data?.review ? (
          <ChecklistPanel
            review={reviewQ.data.review}
            titleByKey={titleByKey}
            onBack={() => setReviewId(null)}
          />
        ) : null}

        {!reviewId && sectionKey === "qa_coverage" ? (
          <ul className="mt-4 space-y-2 text-sm">
            {((d.reviews as Array<Record<string, unknown>>) ?? []).map((r) => (
              <li key={String(r.id)} className="border-b border-border/50 pb-2">
                <button
                  type="button"
                  className="text-left w-full hover:text-primary"
                  onClick={() => setReviewId(String(r.id))}
                >
                  <span className="font-medium">{String(r.agentName)}</span>
                  <span className="text-muted-foreground"> · ticket {String(r.ticketRef)}</span>
                  <span className="block text-xs text-muted-foreground">
                    {r.reviewedAt ? formatWhen(String(r.reviewedAt)) : ""} · {String(r.overallScore)} pts
                  </span>
                </button>
              </li>
            ))}
            {!((d.reviews as unknown[]) ?? []).length ? (
              <p className="text-sm text-muted-foreground">No reviews logged this week.</p>
            ) : null}
          </ul>
        ) : null}

        {!reviewId && sectionKey === "random_audit_appeals" ? (
          <div className="mt-4 space-y-2 text-sm">
            <p className="text-muted-foreground">Reviews completed: {String(d.seniorReviewsCompleted ?? 0)}</p>
            <ul className="space-y-2">
              {((d.audits as Array<Record<string, unknown>>) ?? []).map((a) => (
                <li key={String(a.id)} className="border-b border-border/50 pb-2">
                  <Link to={String(a.href)} className="font-medium text-primary hover:underline">
                    {String(a.ticketRef)}
                  </Link>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {a.auditedAt ? formatWhen(String(a.auditedAt)) : ""} · {formatAuditOutcome(String(a.outcome))}
                  </p>
                  <p className="text-xs">
                    Senior QA {String(a.seniorQaScore)} vs auditor {String(a.auditorScore)}
                  </p>
                  {a.feedback ? <p className="text-xs text-muted-foreground mt-1">{String(a.feedback)}</p> : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {!reviewId && sectionKey === "dsat_coaching" ? <DsatBlock d={d} /> : null}
        {!reviewId && sectionKey === "team_kpi" ? <BandedMetricBlock detail={d} valueKey="composite" /> : null}
        {!reviewId && sectionKey === "calls" ? <CallsBlock d={d} /> : null}
      </SheetContent>
    </Sheet>
  );
}

function formatAuditOutcome(outcome: string) {
  if (outcome === "minor_issue") return "Minor issue";
  if (outcome === "major_issue") return "Major issue";
  if (outcome === "accurate") return "Accurate";
  return outcome;
}

function BandedMetricBlock({
  detail,
  valueKey,
}: {
  detail: Record<string, unknown>;
  valueKey: string;
}) {
  const actual = detail[valueKey];
  const target = detail.target;
  const lowerBand = detail.lowerBand;
  const max = detail.max;
  const score = detail.score;
  return (
    <div className="mt-4 space-y-3 text-sm">
      {detail.formula ? <p className="text-muted-foreground">{String(detail.formula)}</p> : null}
      <table className="w-full text-left text-xs">
        <thead>
          <tr className="text-muted-foreground">
            <th className="pb-1 font-medium">Actual</th>
            <th className="pb-1 font-medium">Target %</th>
            <th className="pb-1 font-medium">Lower %</th>
            <th className="pb-1 font-medium">Marks</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td className="tabular-nums">{actual != null ? String(actual) : "—"}</td>
            <td className="tabular-nums">{String(target)}</td>
            <td className="tabular-nums">{String(lowerBand)}</td>
            <td className="tabular-nums">
              {String(score)}/{String(max)}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function CallsBlock({ d }: { d: Record<string, unknown> }) {
  const inbound = (d.inbound as Record<string, unknown>) ?? {};
  const callback = (d.callback as Record<string, unknown>) ?? {};
  return (
    <div className="mt-4 space-y-3 text-sm">
      {d.formula ? <p className="text-muted-foreground">{String(d.formula)}</p> : null}
      <table className="w-full text-left text-xs">
        <thead>
          <tr className="text-muted-foreground">
            <th className="pb-1 font-medium">Metric</th>
            <th className="pb-1 font-medium">Actual %</th>
            <th className="pb-1 font-medium">Target</th>
            <th className="pb-1 font-medium">Marks</th>
          </tr>
        </thead>
        <tbody>
          <tr className="border-t border-border/40">
            <td className="py-1.5">Inbound pickup</td>
            <td className="tabular-nums">{d.inboundAnswerRate != null ? String(d.inboundAnswerRate) : "—"}</td>
            <td className="tabular-nums">{String(inbound.target)}</td>
            <td className="tabular-nums">
              {String(inbound.score)}/{String(inbound.max)}
            </td>
          </tr>
          <tr className="border-t border-border/40">
            <td className="py-1.5">Callback rate</td>
            <td className="tabular-nums">{d.teamCallbackRate != null ? String(d.teamCallbackRate) : "—"}</td>
            <td className="tabular-nums">{String(callback.target)}</td>
            <td className="tabular-nums">
              {String(callback.score)}/{String(callback.max)}
            </td>
          </tr>
        </tbody>
      </table>
      <p className="text-xs text-muted-foreground">Section total: {String(d.totalScore)} marks</p>
    </div>
  );
}

function DsatBlock({ d }: { d: Record<string, unknown> }) {
  return (
    <div className="mt-4 space-y-4 text-sm">
      <TimedRows title="DSAT daily checks" rows={d.dsat as Array<Record<string, unknown>>} />
      <TimedRows title="Coaching ownership" rows={d.coaching as Array<Record<string, unknown>>} coaching />
    </div>
  );
}

function TimedRows({
  title,
  rows,
  coaching,
}: {
  title: string;
  rows?: Array<Record<string, unknown>>;
  coaching?: boolean;
}) {
  return (
    <div>
      <h4 className="font-medium">{title}</h4>
      <ul className="mt-2 space-y-2 text-xs">
        {(rows ?? []).map((row) => (
          <li key={coaching ? String(row.id) : String(row.dateIst)} className="border-b border-border/40 pb-1.5">
            {coaching ? (
              <Link to={String(row.href)} className="text-primary hover:underline">
                Coaching case
              </Link>
            ) : (
              <span className="font-medium">{String(row.dateIst)}</span>
            )}
            <p className="text-muted-foreground">
              Due {row.dueAt ? formatWhen(String(row.dueAt)) : "—"}
              {row.completedAt || row.acknowledgedAt
                ? ` · Done ${formatWhen(String(row.completedAt ?? row.acknowledgedAt))}`
                : " · Not completed"}
            </p>
            <p className={row.onTime ? "text-emerald-700" : "text-amber-800"}>
              {row.onTime ? "On time" : "Late / missed"}
            </p>
          </li>
        ))}
        {!rows?.length ? <li className="text-muted-foreground">None this week.</li> : null}
      </ul>
    </div>
  );
}

function ChecklistPanel({
  review,
  titleByKey,
  onBack,
}: {
  review: Review;
  titleByKey: Map<string, string>;
  onBack: () => void;
}) {
  const rows = review.checklistEvaluation?.checkpoints ?? [];
  return (
    <div className="mt-4 border-t pt-4">
      <button type="button" className="text-xs text-muted-foreground mb-2 hover:text-foreground" onClick={onBack}>
        ← Back to list
      </button>
      <h4 className="font-medium mb-2">Checklist · ticket {review.ticketRef}</h4>
      <ul className="space-y-2 text-xs">
        {rows.map((cp) => {
          const awarded = cp.awardedPoints ?? cp.customPoints ?? 0;
          const max = cp.maxPoints ?? "—";
          return (
            <li key={cp.key} className="border-b border-border/40 pb-1.5">
              <div className="flex justify-between gap-2">
                <span>{titleByKey.get(cp.key) ?? cp.key}</span>
                <span className="tabular-nums shrink-0">
                  {awarded}/{max}
                </span>
              </div>
              {cp.answer ? <p className="text-muted-foreground">Answer: {cp.answer}</p> : null}
              {cp.naReason ? <p className="text-muted-foreground">N/A: {cp.naReason}</p> : null}
              {cp.comment ? <p className="text-muted-foreground">Comment: {cp.comment}</p> : null}
            </li>
          );
        })}
      </ul>
      {!rows.length ? <p className="text-sm text-muted-foreground">No checklist data on this review.</p> : null}
    </div>
  );
}