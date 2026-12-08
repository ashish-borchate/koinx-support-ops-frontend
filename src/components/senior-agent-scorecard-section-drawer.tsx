import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { LoadingBlock } from "@/components/bits";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { QaReviewChecklistReadonly } from "@/components/qa-review-checklist-readonly";
import { api } from "@/lib/api";
import { formatWhen } from "@/lib/format";
import { cn } from "@/lib/utils";
import { SECTION_DISPLAY_LABELS } from "@/lib/senior-agent-scorecard-format";
import type { Review } from "@/pages/qa-types";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  seniorUserId: string;
  weekStartIst: string;
  sectionKey: string;
};

export function SeniorAgentScorecardSectionDrawer({
  open,
  onOpenChange,
  seniorUserId,
  weekStartIst,
  sectionKey,
}: Props) {
  const [expandedReviewId, setExpandedReviewId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) setExpandedReviewId(null);
  }, [open, sectionKey, weekStartIst]);

  const detailQ = useQuery({
    queryKey: ["sr-section-detail", seniorUserId, weekStartIst, sectionKey],
    queryFn: () =>
      api<{ detail: Record<string, unknown> }>(
        `/api/senior-agent-scorecard/${encodeURIComponent(seniorUserId)}/section-detail?weekStartIst=${weekStartIst}&sectionKey=${sectionKey}`,
      ),
    enabled: open && Boolean(seniorUserId) && Boolean(sectionKey),
  });

  const reviewQ = useQuery({
    queryKey: ["qa", expandedReviewId],
    queryFn: () => api<{ review: Review }>(`/api/qa/${expandedReviewId}`),
    enabled: Boolean(expandedReviewId),
  });

  const d = detailQ.data?.detail ?? {};

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:max-w-2xl overflow-y-auto">
        <SheetHeader>
          <SheetTitle>{SECTION_DISPLAY_LABELS[sectionKey] ?? sectionKey}</SheetTitle>
        </SheetHeader>
        {detailQ.isLoading ? <LoadingBlock label="Loading…" /> : null}

        {sectionKey === "qa_coverage" ? (
          <QaCoverageBlock
            d={d}
            expandedReviewId={expandedReviewId}
            onToggleReview={setExpandedReviewId}
            review={reviewQ.data?.review}
          />
        ) : null}
        {sectionKey === "random_audit_appeals" ? <RandomAuditBlock d={d} /> : null}
        {sectionKey === "dsat_coaching" ? <DsatBlock d={d} /> : null}
        {sectionKey === "team_kpi" ? <BandedMetricBlock detail={d} valueKey="composite" /> : null}
        {sectionKey === "calls" ? <CallsBlock d={d} /> : null}
      </SheetContent>
    </Sheet>
  );
}

function QaCoverageBlock({
  d,
  expandedReviewId,
  onToggleReview,
  review,
}: {
  d: Record<string, unknown>;
  expandedReviewId: string | null;
  onToggleReview: (id: string | null) => void;
  review?: Review;
}) {
  return (
    <div className="mt-4 space-y-4 text-sm">
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="text-left text-muted-foreground">
              <th className="pb-1 font-medium">Agent</th>
              <th className="pb-1 font-medium">Reviews</th>
              <th className="pb-1 font-medium">Last</th>
            </tr>
          </thead>
          <tbody>
            {((d.perAgent as Array<Record<string, unknown>>) ?? []).map((row) => (
              <tr key={String(row.agentId)} className="border-t border-border/40">
                <td className="py-1.5">{String(row.agentName)}</td>
                <td className="tabular-nums">
                  {String(row.reviewsDone)}/{String(row.target)}
                </td>
                <td className="text-muted-foreground">
                  {row.lastReviewAt ? formatWhen(String(row.lastReviewAt)) : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div>
        <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Reviews this week</h4>
        <ul className="mt-2 space-y-1">
          {((d.reviews as Array<Record<string, unknown>>) ?? []).map((r) => (
            <li key={String(r.id)} className="rounded-md border border-border/50">
              <button
                type="button"
                className="flex w-full items-center justify-between gap-2 px-2 py-2 text-left text-xs hover:bg-muted/30"
                onClick={() => onToggleReview(expandedReviewId === String(r.id) ? null : String(r.id))}
              >
                <span>
                  <span className="font-medium">{String(r.agentName)}</span> · #{String(r.ticketRef)} ·{" "}
                  {String(r.overallScore)} pts
                </span>
                <span className="text-muted-foreground">{r.reviewedAt ? formatWhen(String(r.reviewedAt)) : ""}</span>
              </button>
              {expandedReviewId === String(r.id) && review ? (
                <div className="border-t border-border/40 px-2 pb-3 pt-2">
                  {review.summary ? (
                    <p className="mb-2 text-xs text-muted-foreground">
                      <span className="font-medium text-foreground">Overall: </span>
                      {review.summary}
                    </p>
                  ) : null}
                  <QaReviewChecklistReadonly
                    checkpoints={review.checklistEvaluation?.checkpoints ?? []}
                    additionalDeductions={review.checklistEvaluation?.additionalDeductions}
                  />
                  {review.coachingItems?.length ? (
                    <ul className="mt-2 text-xs text-muted-foreground">
                      {review.coachingItems.map((c) => (
                        <li key={c.id ?? c.text}>Coaching: {c.text}</li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function formatAuditOutcome(outcome: string) {
  if (outcome === "minor_issue") return "Minor";
  if (outcome === "major_issue") return "Major";
  if (outcome === "accurate") return "Accurate";
  return outcome;
}

function RandomAuditBlock({ d }: { d: Record<string, unknown> }) {
  return (
    <div className="mt-4 space-y-4 text-sm">
      <p className="text-xs text-muted-foreground">Reviews completed: {String(d.seniorReviewsCompleted ?? 0)}</p>
      <ul className="space-y-3">
        {((d.audits as Array<Record<string, unknown>>) ?? []).map((a) => (
          <li key={String(a.id)} className="rounded-md border border-border/60 p-2 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Link to={String(a.href)} className="font-medium text-primary hover:underline">
                #{String(a.ticketRef)}
              </Link>
              <span
                className={cn(
                  "rounded px-1.5 py-0.5 text-[10px] font-medium uppercase",
                  a.outcome === "major_issue" && "bg-rose-500/15 text-rose-800",
                  a.outcome === "minor_issue" && "bg-amber-500/15 text-amber-900",
                  a.outcome === "accurate" && "bg-emerald-500/15 text-emerald-800",
                )}
              >
                {formatAuditOutcome(String(a.outcome))}
              </span>
            </div>
            <p className="mt-1 tabular-nums">
              Senior {String(a.seniorQaScore)} vs auditor {String(a.auditorScore)}
              {a.seniorQaScore !== a.auditorScore ? (
                <span className="ml-1 text-rose-700">Δ</span>
              ) : null}
            </p>
            {a.feedback ? <p className="text-muted-foreground">{String(a.feedback)}</p> : null}
          </li>
        ))}
      </ul>
      {((d.appeals as unknown[]) ?? []).length ? (
        <div>
          <h4 className="text-xs font-semibold text-muted-foreground">Appeals</h4>
          <ul className="mt-1 space-y-1 text-xs">
            {((d.appeals as Array<Record<string, unknown>>) ?? []).map((ap) => (
              <li key={String(ap.id)}>
                <Link to={String(ap.href)} className="text-primary hover:underline">
                  #{String(ap.ticketRef)}
                </Link>{" "}
                — {String(ap.status)}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

function Sparkline({ values }: { values: Array<number | null | undefined> }) {
  const nums = values.map((v) => (v == null ? 0 : v));
  const max = Math.max(...nums, 1);
  return (
    <div className="flex h-8 items-end gap-0.5">
      {nums.map((v, i) => (
        <div key={i} className="w-1.5 rounded-sm bg-primary/70" style={{ height: `${Math.max(8, (v / max) * 100)}%` }} />
      ))}
    </div>
  );
}

function BandedMetricBlock({
  detail,
  valueKey,
}: {
  detail: Record<string, unknown>;
  valueKey: string;
}) {
  const trend = (detail.trend as Array<{ value: number | null }>) ?? [];
  return (
    <div className="mt-4 space-y-3 text-sm">
      {detail.formula ? <p className="text-xs text-muted-foreground">{String(detail.formula)}</p> : null}
      <table className="w-full text-xs">
        <tbody>
          <tr>
            <td className="text-muted-foreground">Actual</td>
            <td className="tabular-nums font-medium">{detail[valueKey] != null ? String(detail[valueKey]) : "—"}</td>
          </tr>
          <tr>
            <td className="text-muted-foreground">Target / lower</td>
            <td className="tabular-nums">
              {String(detail.target)}% / {String(detail.lowerBand)}%
            </td>
          </tr>
          <tr>
            <td className="text-muted-foreground">Marks</td>
            <td className="tabular-nums">
              {String(detail.score)}/{String(detail.max)}
            </td>
          </tr>
        </tbody>
      </table>
      {trend.length ? (
        <div>
          <p className="text-[11px] text-muted-foreground">8-week trend</p>
          <Sparkline values={trend.map((t) => t.value)} />
        </div>
      ) : null}
    </div>
  );
}

function CallsBlock({ d }: { d: Record<string, unknown> }) {
  const inbound = (d.inbound as Record<string, unknown>) ?? {};
  const callback = (d.callback as Record<string, unknown>) ?? {};
  const inTrend = (d.inboundTrend as Array<{ value: number | null }>) ?? [];
  const cbTrend = (d.callbackTrend as Array<{ value: number | null }>) ?? [];
  return (
    <div className="mt-4 space-y-3 text-xs">
      {d.formula ? <p className="text-muted-foreground">{String(d.formula)}</p> : null}
      <MetricRow label="Inbound pickup" actual={d.inboundAnswerRate} target={inbound.target} marks={`${inbound.score}/${inbound.max}`} trend={inTrend} />
      <MetricRow label="Callback rate" actual={d.teamCallbackRate} target={callback.target} marks={`${callback.score}/${callback.max}`} trend={cbTrend} />
    </div>
  );
}

function MetricRow({
  label,
  actual,
  target,
  marks,
  trend,
}: {
  label: string;
  actual: unknown;
  target: unknown;
  marks: string;
  trend: Array<{ value: number | null }>;
}) {
  return (
    <div className="rounded-md border border-border/50 p-2">
      <div className="flex justify-between gap-2 font-medium">
        <span>{label}</span>
        <span className="tabular-nums">{marks}</span>
      </div>
      <p className="text-muted-foreground">
        {actual != null ? String(actual) : "—"}% vs target {String(target)}%
      </p>
      {trend.length ? <Sparkline values={trend.map((t) => t.value)} /> : null}
    </div>
  );
}

function DsatBlock({ d }: { d: Record<string, unknown> }) {
  return (
    <div className="mt-4 space-y-4 text-sm">
      <TimedRows title="DSAT" rows={d.dsat as Array<Record<string, unknown>>} />
      <TimedRows title="Coaching" rows={d.coaching as Array<Record<string, unknown>>} coaching />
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
      <h4 className="text-xs font-semibold text-muted-foreground">{title}</h4>
      <ul className="mt-2 space-y-2 text-xs">
        {(rows ?? []).map((row) => (
          <li key={coaching ? String(row.id) : String(row.dateIst)} className="flex flex-wrap items-center justify-between gap-2 border-b border-border/40 pb-1.5">
            <div>
              {coaching ? (
                <Link to={String(row.href)} className="font-medium text-primary hover:underline">
                  Coaching case
                </Link>
              ) : (
                <span className="font-medium">{String(row.dateIst)}</span>
              )}
              <p className="text-muted-foreground">
                Due {row.dueAt ? formatWhen(String(row.dueAt)) : "—"}
                {row.completedAt || row.acknowledgedAt
                  ? ` · Done ${formatWhen(String(row.completedAt ?? row.acknowledgedAt))}`
                  : ""}
              </p>
            </div>
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-[10px] font-medium",
                row.onTime ? "bg-emerald-500/15 text-emerald-800" : "bg-amber-500/15 text-amber-900",
              )}
            >
              {row.onTime ? "On time" : "Late"}
            </span>
          </li>
        ))}
        {!rows?.length ? <li className="text-muted-foreground">None this week.</li> : null}
      </ul>
    </div>
  );
}