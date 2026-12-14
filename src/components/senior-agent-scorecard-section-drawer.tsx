import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { QaReviewChecklistReadonly } from "@/components/qa-review-checklist-readonly";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { api } from "@/lib/api";
import { formatWeekPickerLabel, formatWhen } from "@/lib/format";
import { cn } from "@/lib/utils";
import { SECTION_DISPLAY_LABELS } from "@/lib/senior-agent-scorecard-format";
import { KpiTimingPendingCard } from "@/components/kpi/kpi-timing-pending-card";
import { KpiTimingApproxBadge } from "@/components/kpi/kpi-timing-approx-badge";
import type { Review } from "@/pages/qa-types";

const DRAWER_CLASS =
  "flex h-full max-w-none flex-col gap-0 border-l p-0 " +
  "!w-[min(1100px,60vw)] !min-w-[720px]";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  seniorUserId: string;
  weekStartIst: string;
  sectionKey: string;
  sectionScore?: number;
  sectionMax?: number;
};

function fmtNum(v: unknown, suffix = ""): string {
  if (v == null || v === "") return "—";
  if (typeof v === "number" && !Number.isFinite(v)) return "—";
  return `${v}${suffix}`;
}

function fmtPct(v: unknown): string {
  if (v == null || typeof v !== "number" || !Number.isFinite(v)) return "—";
  return `${v}%`;
}

function DrawerSkeleton() {
  return (
    <div className="space-y-4 px-8 py-6 animate-pulse">
      <div className="h-8 w-48 rounded-md bg-muted" />
      <div className="grid grid-cols-4 gap-3">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-16 rounded-xl bg-muted" />
        ))}
      </div>
      <div className="h-40 rounded-xl bg-muted" />
      <div className="h-32 rounded-xl bg-muted" />
    </div>
  );
}

export function SeniorAgentScorecardSectionDrawer({
  open,
  onOpenChange,
  seniorUserId,
  weekStartIst,
  sectionKey,
  sectionScore,
  sectionMax,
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

  const loaded = !detailQ.isLoading && detailQ.data;
  const d = loaded ? (detailQ.data?.detail ?? {}) : {};

  const title = SECTION_DISPLAY_LABELS[sectionKey] ?? sectionKey;
  const scoreLabel =
    sectionScore != null && sectionMax != null ? `${sectionScore}/${sectionMax}` : null;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className={cn(DRAWER_CLASS)}>
        <SheetHeader className="shrink-0 border-b px-8 py-5 pr-14">
          <div className="flex flex-wrap items-center gap-3">
            <SheetTitle className="text-lg font-semibold">{title}</SheetTitle>
            {scoreLabel ? (
              <span className="rounded-full border border-primary/30 bg-primary/10 px-2.5 py-0.5 text-xs font-medium tabular-nums text-primary">
                {scoreLabel}
              </span>
            ) : null}
          </div>
        </SheetHeader>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {detailQ.isLoading ? <DrawerSkeleton /> : null}
          {detailQ.isError ? (
            <p className="px-8 py-6 text-sm text-destructive">Could not load section detail.</p>
          ) : null}
          {loaded ? (
            <div className="space-y-6 px-8 py-6">
              {sectionKey === "team_kpi" ? (
                d.timingMetricsAvailable === false ? (
                  <KpiTimingPendingCard message={d.timingPendingMessage as string | undefined} />
                ) : (
                  <>
                    {d.timingSource === "export_approx" ? (
                      <div className="mb-2">
                        <KpiTimingApproxBadge
                          periodType="weekly"
                          timingApproxUpdatedAt={d.timingApproxUpdatedAt as string | undefined}
                        />
                      </div>
                    ) : null}
                    <BandedSection detail={d} valueKey="composite" unit="%" />
                  </>
                )
              ) : null}
              {sectionKey === "calls" ? <CallsSection detail={d} /> : null}
              {sectionKey === "qa_coverage" ? (
                <QaCoverageSection
                  d={d}
                  expandedReviewId={expandedReviewId}
                  onToggleReview={setExpandedReviewId}
                  review={reviewQ.data?.review}
                  reviewLoading={reviewQ.isLoading}
                />
              ) : null}
              {sectionKey === "random_audit_appeals" ? <RandomAuditSection d={d} /> : null}
              {sectionKey === "dsat_coaching" ? <TimelineSection d={d} /> : null}
            </div>
          ) : null}
        </div>
      </SheetContent>
    </Sheet>
  );
}

function StatTiles({ tiles }: { tiles: Array<{ label: string; value: string }> }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {tiles.map((t) => (
        <div key={t.label} className="rounded-xl border border-border/50 bg-muted/20 px-3 py-2.5">
          <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{t.label}</p>
          <p className="mt-1 text-sm font-semibold tabular-nums text-foreground">{t.value}</p>
        </div>
      ))}
    </div>
  );
}

function TrendChart({
  points,
  target,
  valueSuffix = "",
}: {
  points: Array<{ weekStartIst: string; value: number | null }>;
  target?: number | null;
  valueSuffix?: string;
}) {
  const data = useMemo(
    () =>
      points.map((p) => ({
        label: formatWeekPickerLabel(p.weekStartIst).split("(")[0]?.trim() ?? p.weekStartIst.slice(5),
        value: p.value,
      })),
    [points],
  );
  if (!data.length) return null;
  return (
    <div className="rounded-xl border border-border/50 bg-card p-4">
      <p className="mb-3 text-xs font-medium text-muted-foreground">8-week trend</p>
      <TrendChartInner data={data} target={target} valueSuffix={valueSuffix} />
    </div>
  );
}

function TrendChartInner({
  data,
  target,
  valueSuffix,
}: {
  data: Array<{ label: string; value: number | null }>;
  target?: number | null;
  valueSuffix: string;
}) {
  return (
    <div className="h-44 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" className="stroke-border/50" />
          <XAxis dataKey="label" tick={{ fontSize: 10 }} interval="preserveStartEnd" />
          <YAxis tick={{ fontSize: 10 }} width={36} />
          <Tooltip
            formatter={(v) => [v == null ? "—" : `${v}${valueSuffix}`, "Value"]}
            contentStyle={{ borderRadius: 8, fontSize: 12 }}
          />
          {target != null && Number.isFinite(target) ? (
            <ReferenceLine y={target} stroke="hsl(var(--primary))" strokeDasharray="4 4" label={{ value: "Target", fontSize: 10 }} />
          ) : null}
          <Line type="monotone" dataKey="value" stroke="hsl(var(--primary))" strokeWidth={2} dot={{ r: 3 }} connectNulls />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

function BandedSection({ detail, valueKey, unit }: { detail: Record<string, unknown>; valueKey: string; unit: string }) {
  const trend = (detail.trend as Array<{ weekStartIst: string; value: number | null }>) ?? [];
  const target = typeof detail.target === "number" ? detail.target : null;
  return (
    <>
      {detail.formula ? <p className="text-sm text-muted-foreground">{String(detail.formula)}</p> : null}
      <StatTiles
        tiles={[
          { label: "Actual", value: fmtNum(detail[valueKey], unit) },
          { label: "Target", value: fmtPct(detail.target) },
          { label: "Lower band", value: fmtPct(detail.lowerBand) },
          { label: "Marks", value: `${fmtNum(detail.score)}/${fmtNum(detail.max)}` },
        ]}
      />
      <TrendChart points={trend} target={target} valueSuffix={unit} />
    </>
  );
}

function CallsSection({ detail }: { detail: Record<string, unknown> }) {
  const inbound = (detail.inbound as Record<string, unknown>) ?? {};
  const callback = (detail.callback as Record<string, unknown>) ?? {};
  const inTrend = (detail.inboundTrend as Array<{ weekStartIst: string; value: number | null }>) ?? [];
  return (
    <div className="space-y-6">
      {detail.formula ? <p className="text-sm text-muted-foreground">{String(detail.formula)}</p> : null}
      <SubSectionTitle title="Inbound pickup" />
      <StatTiles
        tiles={[
          { label: "Actual", value: fmtPct(detail.inboundAnswerRate) },
          { label: "Target", value: fmtPct(inbound.target) },
          { label: "Lower band", value: fmtPct(inbound.lowerBand) },
          { label: "Marks", value: `${fmtNum(inbound.score)}/${fmtNum(inbound.max)}` },
        ]}
      />
      <TrendChart points={inTrend} target={typeof inbound.target === "number" ? inbound.target : null} valueSuffix="%" />
      <SubSectionTitle title="Callback rate" />
      <StatTiles
        tiles={[
          { label: "Actual", value: fmtPct(detail.teamCallbackRate) },
          { label: "Target", value: fmtPct(callback.target) },
          { label: "Lower band", value: fmtPct(callback.lowerBand) },
          { label: "Marks", value: `${fmtNum(callback.score)}/${fmtNum(callback.max)}` },
        ]}
      />
      <TrendChart
        points={(detail.callbackTrend as Array<{ weekStartIst: string; value: number | null }>) ?? []}
        target={typeof callback.target === "number" ? callback.target : null}
        valueSuffix="%"
      />
    </div>
  );
}

function SubSectionTitle({ title }: { title: string }) {
  return <h4 className="text-sm font-semibold text-foreground">{title}</h4>;
}

function QaCoverageSection({
  d,
  expandedReviewId,
  onToggleReview,
  review,
  reviewLoading,
}: {
  d: Record<string, unknown>;
  expandedReviewId: string | null;
  onToggleReview: (id: string | null) => void;
  review?: Review;
  reviewLoading: boolean;
}) {
  return (
    <div className="space-y-5">
      <div className="overflow-x-auto rounded-xl border border-border/50">
        <table className="w-full text-sm">
          <thead className="bg-muted/30 text-left text-xs text-muted-foreground">
            <tr>
              <th className="px-4 py-2.5 font-medium">Agent</th>
              <th className="px-3 py-2.5 font-medium">Reviews</th>
              <th className="px-3 py-2.5 font-medium">Last review</th>
            </tr>
          </thead>
          <tbody>
            {((d.perAgent as Array<Record<string, unknown>>) ?? []).map((row) => (
              <tr key={String(row.agentId)} className="border-t border-border/40">
                <td className="px-4 py-2.5">{String(row.agentName)}</td>
                <td className="tabular-nums px-3 py-2.5">
                  {String(row.reviewsDone)}/{String(row.target ?? d.targetPerAgent ?? "—")}
                </td>
                <td className="px-3 py-2.5 text-muted-foreground">
                  {row.lastReviewAt ? formatWhen(String(row.lastReviewAt)) : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <SubSectionTitle title="Reviews this week" />
      <ul className="space-y-2">
        {((d.reviews as Array<Record<string, unknown>>) ?? []).map((r) => (
          <li key={String(r.id)} className="rounded-xl border border-border/50 bg-card/50">
            <button
              type="button"
              className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left text-sm hover:bg-muted/20"
              onClick={() => onToggleReview(expandedReviewId === String(r.id) ? null : String(r.id))}
            >
              <span>
                <span className="font-medium">{String(r.agentName)}</span>
                <span className="text-muted-foreground"> · #{String(r.ticketRef)} · {String(r.overallScore)} pts</span>
              </span>
              <span className="text-xs text-muted-foreground">{r.reviewedAt ? formatWhen(String(r.reviewedAt)) : ""}</span>
            </button>
            {expandedReviewId === String(r.id) ? (
              <div className="border-t border-border/40 px-4 pb-4 pt-3">
                {reviewLoading ? <p className="text-xs text-muted-foreground">Loading checklist…</p> : null}
                {review ? (
                  <>
                    {review.summary ? <p className="mb-2 text-xs text-muted-foreground">{review.summary}</p> : null}
                    <QaReviewChecklistReadonly
                      checkpoints={review.checklistEvaluation?.checkpoints ?? []}
                      additionalDeductions={review.checklistEvaluation?.additionalDeductions}
                    />
                  </>
                ) : null}
              </div>
            ) : null}
          </li>
        ))}
        {!((d.reviews as unknown[]) ?? []).length ? (
          <li className="text-sm text-muted-foreground">No reviews this week.</li>
        ) : null}
      </ul>
    </div>
  );
}

function RandomAuditSection({ d }: { d: Record<string, unknown> }) {
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">Reviews completed: {fmtNum(d.seniorReviewsCompleted)}</p>
      <EventTimeline
        events={((d.audits as Array<Record<string, unknown>>) ?? []).map((a) => ({
          id: String(a.id),
          time: a.auditedAt ? formatWhen(String(a.auditedAt)) : "—",
          title: `#${String(a.ticketRef)} · Senior ${String(a.seniorQaScore)} vs ${String(a.auditorScore)}`,
          subtitle: String(a.feedback ?? ""),
          chip: formatAuditOutcome(String(a.outcome)),
          chipTone: a.outcome === "major_issue" ? "bad" : a.outcome === "minor_issue" ? "warn" : "ok",
          href: String(a.href),
        }))}
      />
      {((d.appeals as unknown[]) ?? []).length ? (
        <>
          <SubSectionTitle title="Appeals" />
          <EventTimeline
            events={((d.appeals as Array<Record<string, unknown>>) ?? []).map((ap) => ({
              id: String(ap.id),
              time: ap.submittedAt ? formatWhen(String(ap.submittedAt)) : "—",
              title: `Appeal #${String(ap.ticketRef)}`,
              subtitle: String(ap.status),
              href: String(ap.href),
            }))}
          />
        </>
      ) : null}
    </div>
  );
}

function TimelineSection({ d }: { d: Record<string, unknown> }) {
  type Ev = Parameters<typeof EventTimeline>[0]["events"][number];
  const dsat: Ev[] = ((d.dsat as Array<Record<string, unknown>>) ?? []).map((row) => ({
    id: String(row.dateIst),
    time: row.dueAt ? formatWhen(String(row.dueAt)) : "—",
    title: `DSAT ${String(row.dateIst)}`,
    subtitle: row.completedAt ? `Done ${formatWhen(String(row.completedAt))}` : "Not completed",
    chip: row.onTime ? "On time" : "Late",
    chipTone: (row.onTime ? "ok" : "warn") as "ok" | "warn",
  }));
  const coach: Ev[] = ((d.coaching as Array<Record<string, unknown>>) ?? []).map((row) => ({
    id: String(row.id),
    time: row.createdAt ? formatWhen(String(row.createdAt)) : "—",
    title: "Coaching case",
    subtitle: row.acknowledgedAt ? `Ack ${formatWhen(String(row.acknowledgedAt))}` : "",
    chip: row.onTime ? "On time" : "Late",
    chipTone: (row.onTime ? "ok" : "warn") as "ok" | "warn",
    href: String(row.href),
  }));
  return <EventTimeline events={[...dsat, ...coach]} />;
}

function formatAuditOutcome(outcome: string) {
  if (outcome === "minor_issue") return "Minor";
  if (outcome === "major_issue") return "Major";
  if (outcome === "accurate") return "Accurate";
  return outcome;
}

function EventTimeline({
  events,
}: {
  events: Array<{
    id: string;
    time: string;
    title: string;
    subtitle?: string;
    chip?: string;
    chipTone?: "ok" | "warn" | "bad";
    href?: string;
  }>;
}) {
  if (!events.length) return <p className="text-sm text-muted-foreground">Nothing to show.</p>;
  return (
    <ul className="relative space-y-0 border-l border-border/70 pl-5">
      {events.map((e) => (
        <li key={e.id} className="relative pb-5 last:pb-0">
          <span className="absolute top-2 -left-[calc(1.25rem+5px)] size-2.5 rounded-full bg-primary ring-2 ring-card" />
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              {e.href ? (
                <Link to={e.href} className="text-sm font-medium text-primary hover:underline">
                  {e.title}
                </Link>
              ) : (
                <p className="text-sm font-medium">{e.title}</p>
              )}
              {e.subtitle ? <p className="mt-0.5 text-xs text-muted-foreground">{e.subtitle}</p> : null}
              <p className="mt-0.5 text-[11px] text-muted-foreground">{e.time}</p>
            </div>
            {e.chip ? (
              <span
                className={cn(
                  "shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium",
                  e.chipTone === "ok" && "bg-emerald-500/15 text-emerald-800",
                  e.chipTone === "warn" && "bg-amber-500/15 text-amber-900",
                  e.chipTone === "bad" && "bg-rose-500/15 text-rose-800",
                  !e.chipTone && "bg-muted text-muted-foreground",
                )}
              >
                {e.chip}
              </span>
            ) : null}
          </div>
        </li>
      ))}
    </ul>
  );
}