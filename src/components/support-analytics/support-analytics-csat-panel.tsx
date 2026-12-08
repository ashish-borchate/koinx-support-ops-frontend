import { useMemo, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { isSupportTeamAgentName } from "@/components/support-analytics/support-agent-roster";
import { addDays, lastCompletedWeekStart } from "@/lib/format";
import { SectionHeader, LoadingBlock, ErrorBlock } from "@/components/bits";
import { CsatAnalysisInfoButton } from "@/components/support-analytics/csat-analysis-info";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { STALE } from "@/lib/query-client";
import { FreshdeskTicketLink } from "@/lib/freshdesk-ticket";
import { cn } from "@/lib/utils";

type CsatPreset =
  | "today"
  | "yesterday"
  | "this_week"
  | "last_week"
  | "this_month"
  | "last_month"
  | "this_year"
  | "custom";

type AnalysisMeta = {
  source: string;
  limitation?: string;
  exportCoverageNote?: string;
  ratingDatePolicy?: string;
  liveSegment?: { from: string; to: string } | null;
  exportSegment?: { from: string; to: string } | null;
};

type AnalysisPayload = {
  range: { from: string; to: string; timezone: string; preset: string };
  meta?: AnalysisMeta;
  company: {
    positive: number;
    negative: number;
    neutral: number;
    total: number;
    csatPercent: number | null;
    dsatPercent: number | null;
  };
  trend: Array<{ period: string; positive: number; negative: number; neutral: number; total: number }>;
  agents: Array<{ agentId: string; agentName: string; company: AnalysisPayload["company"] }>;
  classificationNote: string;
};

type CsatResponseRow = {
  id: string;
  source: "live_sync" | "account_export";
  ticketNumber: string | null;
  agentName: string | null;
  agentMapped: boolean;
  score: number | null;
  classification: string;
  ratingAt: string;
  feedbackPreview: string;
  hasFeedback: boolean;
  excludedFromAgentPerformance: boolean;
  canExclude: boolean;
};

type DrillFilter = {
  title: string;
  classification: "all" | "positive" | "negative" | "neutral";
  agentId?: string;
  subtitle?: string;
};

type DsatRow = {
  id: string;
  ticketNumber: string | null;
  agentName: string | null;
  agentMapped: boolean;
  score: number | null;
  ratingAt: string;
  feedbackPreview: string;
  reviewStatus: string;
  negativeReviewId: string | null;
  excludedFromAgentPerformance: boolean;
  source?: "live_sync" | "account_export";
};

const PRESETS: { id: CsatPreset; label: string }[] = [
  { id: "today", label: "Today" },
  { id: "yesterday", label: "Yesterday" },
  { id: "this_week", label: "This week" },
  { id: "last_week", label: "Last week" },
  { id: "this_month", label: "This month" },
  { id: "last_month", label: "Last month" },
  { id: "this_year", label: "This year" },
  { id: "custom", label: "Custom" },
];

function formatIstShort(iso: string | null) {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  }).format(new Date(iso));
}

export function SupportAnalyticsCsatPanel() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [preset, setPreset] = useState<CsatPreset>("this_month");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");

  const [excludeRow, setExcludeRow] = useState<DsatRow | null>(null);
  const [drill, setDrill] = useState<DrillFilter | null>(null);
  const [excludeReason, setExcludeReason] = useState("");
  const [excludeExplanation, setExcludeExplanation] = useState("");
  const [reinstateRow, setReinstateRow] = useState<DsatRow | null>(null);
  const [reinstateExplanation, setReinstateExplanation] = useState("");
  const [showOtherAgents, setShowOtherAgents] = useState(false);

  const exclusionMeta = useQuery({
    queryKey: ["support-analytics", "csat", "exclusion-reasons"],
    queryFn: () => api<{ reasons: { key: string; label: string }[]; canExclude: boolean }>("/api/support-analytics/csat/exclusion-reasons"),
    staleTime: STALE.reference,
  });

  const analysisQs = useMemo(() => {
    const params = new URLSearchParams({ preset });
    if (preset === "custom" && customFrom && customTo) {
      params.set("from", customFrom);
      params.set("to", customTo);
    }
    return params.toString();
  }, [preset, customFrom, customTo]);

  const previousQs = useMemo(() => {
    if (preset === "today") return "preset=yesterday";
    if (preset === "yesterday") {
      const y = addDays(customFrom || "", -1);
      return y ? `preset=custom&from=${y}&to=${y}` : "preset=yesterday";
    }
    if (preset === "this_week") return "preset=last_week";
    if (preset === "last_week") {
      const w = lastCompletedWeekStart();
      const prevEnd = addDays(w, -1);
      const prevStart = addDays(w, -7);
      return `preset=custom&from=${prevStart}&to=${prevEnd}`;
    }
    if (preset === "this_month") return "preset=last_month";
    if (preset === "last_month") return null;
    if (preset === "this_year") return null;
    if (preset === "custom" && customFrom && customTo) {
      const days = Math.max(1, Math.round((new Date(customTo).getTime() - new Date(customFrom).getTime()) / 86400000) + 1);
      const prevTo = addDays(customFrom, -1);
      const prevFrom = addDays(prevTo, -(days - 1));
      return `preset=custom&from=${prevFrom}&to=${prevTo}`;
    }
    return null;
  }, [preset, customFrom, customTo]);

  const analysis = useQuery({
    queryKey: ["support-analytics", "csat", "analysis", analysisQs],
    queryFn: () => api<AnalysisPayload>(`/api/support-analytics/csat/analysis?${analysisQs}`),
    enabled: preset !== "custom" || Boolean(customFrom && customTo),
    staleTime: STALE.operational,
  });

  const previousAnalysis = useQuery({
    queryKey: ["support-analytics", "csat", "analysis", "previous", previousQs],
    queryFn: () => api<AnalysisPayload>(`/api/support-analytics/csat/analysis?${previousQs}`),
    enabled: Boolean(previousQs && (preset !== "custom" || Boolean(customFrom && customTo))),
    staleTime: STALE.operational,
  });

  const dsat = useQuery({
    queryKey: ["support-analytics", "csat", "dsat", analysisQs],
    queryFn: () => api<{ rows: DsatRow[]; meta?: AnalysisMeta }>(`/api/support-analytics/csat/dsat?${analysisQs}`),
    enabled: preset !== "custom" || Boolean(customFrom && customTo),
    staleTime: STALE.operational,
  });

  const drillQs = useMemo(() => {
    if (!drill) return "";
    const params = new URLSearchParams(analysisQs);
    params.set("classification", drill.classification);
    if (drill.agentId) params.set("agentId", drill.agentId);
    return params.toString();
  }, [analysisQs, drill]);

  const drillResponses = useQuery({
    queryKey: ["support-analytics", "csat", "responses", drillQs],
    queryFn: () =>
      api<{ rows: CsatResponseRow[]; meta?: AnalysisMeta }>(`/api/support-analytics/csat/responses?${drillQs}`),
    enabled: Boolean(drill && drillQs),
    staleTime: STALE.operational,
  });

  const reinstateMutation = useMutation({
    mutationFn: (payload: { id: string; explanation: string }) =>
      api(`/api/support-analytics/csat/responses/${payload.id}/reinstate`, {
        method: "POST",
        body: JSON.stringify({ explanation: payload.explanation }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["support-analytics", "csat"] });
      toast.success("Rating reinstated for agent performance");
      setReinstateRow(null);
      setReinstateExplanation("");
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Reinstatement failed"),
  });

  const excludeMutation = useMutation({
    mutationFn: (payload: { id: string; reason: string; explanation: string }) =>
      api(`/api/support-analytics/csat/responses/${payload.id}/exclude`, {
        method: "POST",
        body: JSON.stringify({ reason: payload.reason, explanation: payload.explanation }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["support-analytics", "csat"] });
      toast.success("Rating excluded from agent performance");
      setExcludeRow(null);
      setExcludeReason("");
      setExcludeExplanation("");
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Exclusion failed"),
  });

  async function reviewDsat(row: DsatRow) {
    try {
      const target = await api<{
        negativeReviewId: string | null;
        createPrefill: { ticketNumber: string; agentId: string; summaryOfIssue: string };
      }>(`/api/support-analytics/csat/responses/${row.id}/review-target`);
      if (target.negativeReviewId) {
        navigate(`/negative-reviews/tracker?review=${target.negativeReviewId}`);
        return;
      }
      const params = new URLSearchParams();
      if (target.createPrefill.ticketNumber) params.set("ticket", target.createPrefill.ticketNumber);
      if (target.createPrefill.agentId) params.set("agentId", target.createPrefill.agentId);
      if (target.createPrefill.summaryOfIssue) params.set("summary", target.createPrefill.summaryOfIssue.slice(0, 500));
      params.set("csatResponseId", row.id);
      navigate(`/negative-reviews/tracker?${params.toString()}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not open review");
    }
  }

  const company = analysis.data?.company;
  const trendData = analysis.data?.trend ?? [];
  const prevCompany = previousAnalysis.data?.company;

  const donutData = company
    ? [
        { name: "Positive", value: company.positive, fill: "#16a34a" },
        { name: "Neutral", value: company.neutral, fill: "#ca8a04" },
        { name: "Negative", value: company.negative, fill: "#dc2626" },
      ].filter((d) => d.value > 0)
    : [];

  const visibleAgents = useMemo(() => {
    const rows = analysis.data?.agents ?? [];
    if (showOtherAgents) return rows;
    return rows.filter((a) => isSupportTeamAgentName(a.agentName));
  }, [analysis.data?.agents, showOtherAgents]);

  function pctDelta(current: number | null | undefined, prev: number | null | undefined) {
    if (current == null || prev == null) return null;
    return Math.round((current - prev) * 10) / 10;
  }

  return (
    <div className="space-y-4">
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold tracking-tight">CSAT overview</h2>
            <CsatAnalysisInfoButton
              classificationNote={analysis.data?.classificationNote}
              meta={analysis.data?.meta ?? null}
            />
          </div>
          <CsatPresetBar
            preset={preset}
            setPreset={setPreset}
            customFrom={customFrom}
            customTo={customTo}
            setCustomFrom={setCustomFrom}
            setCustomTo={setCustomTo}
          />

          {analysis.isLoading ? <LoadingBlock label="Loading CSAT analysis…" /> : null}
          {analysis.isError ? <ErrorBlock message="Could not load CSAT analysis." /> : null}

          {company ? (
            <>
              <div className="grid gap-4 lg:grid-cols-[minmax(10rem,12rem)_1fr] xl:grid-cols-[12rem_1fr_auto]">
                {donutData.length ? (
                  <ChartCard title="Sentiment mix">
                    <ResponsiveContainer width="100%" height={200}>
                      <PieChart>
                        <Pie data={donutData} dataKey="value" nameKey="name" innerRadius={52} outerRadius={72} paddingAngle={2}>
                          {donutData.map((d) => (
                            <Cell key={d.name} fill={d.fill} />
                          ))}
                        </Pie>
                        <Tooltip />
                        <Legend wrapperStyle={{ fontSize: 11 }} />
                      </PieChart>
                    </ResponsiveContainer>
                  </ChartCard>
                ) : null}
                {trendData.length > 0 ? (
                  <ChartCard title="Daily sentiment (IST)">
                    <ResponsiveContainer width="100%" height={200}>
                      <BarChart data={trendData}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="period" tick={{ fontSize: 10 }} />
                        <YAxis allowDecimals={false} width={28} />
                        <Tooltip />
                        <Bar dataKey="positive" stackId="a" fill="#16a34a" name="Pos" />
                        <Bar dataKey="neutral" stackId="a" fill="#ca8a04" name="Neu" />
                        <Bar dataKey="negative" stackId="a" fill="#dc2626" name="Neg" />
                      </BarChart>
                    </ResponsiveContainer>
                  </ChartCard>
                ) : null}
                <div className="flex flex-col gap-2">
                  <HeroPct
                    label="CSAT %"
                    value={company.csatPercent}
                    delta={pctDelta(company.csatPercent, prevCompany?.csatPercent)}
                    tooltip={`${company.positive} positive of ${company.total} classified`}
                    onClick={() =>
                      setDrill({
                        title: "CSAT % breakdown",
                        classification: "all",
                        subtitle: `Numerator: ${company.positive} positive · Denominator: ${company.total} classified ratings`,
                      })
                    }
                  />
                  <HeroPct
                    label="DSAT %"
                    value={company.dsatPercent}
                    delta={pctDelta(company.dsatPercent, prevCompany?.dsatPercent)}
                    tooltip={`${company.negative} negative of ${company.total} classified`}
                    onClick={() =>
                      setDrill({
                        title: "DSAT % breakdown",
                        classification: "all",
                        subtitle: `Numerator: ${company.negative} negative · Denominator: ${company.total} classified ratings`,
                      })
                    }
                  />
                  <button
                    type="button"
                    className="text-left text-xs text-muted-foreground hover:text-foreground"
                    onClick={() => setDrill({ title: "All ratings", classification: "all" })}
                  >
                    <span className={cn(company.total === 0 && "opacity-40")}>{company.total} ratings total</span>
                  </button>
                </div>
              </div>

              <div>
                <SectionHeader title="Agent CSAT" />
                <label className="mb-2 flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
                  <input
                    type="checkbox"
                    className="size-3.5 rounded border"
                    checked={showOtherAgents}
                    onChange={(e) => setShowOtherAgents(e.target.checked)}
                  />
                  Show others
                </label>
              </div>

              {visibleAgents.length > 0 ? (
                <CsatAgentsTable agents={visibleAgents} onDrill={(filter) => setDrill(filter)} />
              ) : (
                <p className="text-sm text-muted-foreground">
                  No mapped agent ratings in this period for the agent table. Historical export rows need a Freshdesk
                  responder mapped via Support Analytics agents; live-synced tickets can also supply agent mapping.
                </p>
              )}

              <SectionHeader title="DSAT inbox" description="Negative ratings — open review in Negative Reviews tracker." />
              {dsat.isLoading ? <LoadingBlock label="Loading DSAT list…" /> : null}
              <CsatDsatTable
                rows={dsat.data?.rows ?? []}
                onReview={reviewDsat}
                canExclude={Boolean(exclusionMeta.data?.canExclude)}
                onExclude={(row) => {
                  setExcludeRow(row);
                  setExcludeReason("");
                  setExcludeExplanation("");
                }}
                onReinstate={(row) => {
                  setReinstateRow(row);
                  setReinstateExplanation("");
                }}
              />
            </>
          ) : null}
        </div>

      <Dialog open={Boolean(drill)} onOpenChange={(open) => !open && setDrill(null)}>
        <DialogContent className="flex max-h-[min(88svh,40rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-[min(94vw,52rem)]">
          <DialogHeader className="shrink-0 border-b px-5 py-4 text-left">
            <DialogTitle>{drill?.title ?? "Ratings"}</DialogTitle>
            {drill?.subtitle ? <p className="text-xs text-muted-foreground">{drill.subtitle}</p> : null}
          </DialogHeader>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-3">
            {drillResponses.isLoading ? <LoadingBlock label="Loading ratings…" /> : null}
            {drillResponses.isError ? <ErrorBlock message="Could not load ratings." /> : null}
            <CsatResponsesTable rows={drillResponses.data?.rows ?? []} />
          </div>
          <DialogFooter className="shrink-0 border-t px-5 py-3">
            <Button type="button" variant="outline" onClick={() => setDrill(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(excludeRow)} onOpenChange={(open) => !open && setExcludeRow(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Exclude rating from agent performance</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Company CSAT/DSAT totals are unchanged. This rating remains visible but is removed from the agent&apos;s
            performance-eligible counts and monthly KPI CSAT calculation.
          </p>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label>Reason</Label>
              <Select value={excludeReason} onValueChange={setExcludeReason}>
                <SelectTrigger>
                  <SelectValue placeholder="Select reason" />
                </SelectTrigger>
                <SelectContent>
                  {(exclusionMeta.data?.reasons ?? []).map((r) => (
                    <SelectItem key={r.key} value={r.key}>
                      {r.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Explanation</Label>
              <Textarea value={excludeExplanation} onChange={(e) => setExcludeExplanation(e.target.value)} rows={3} />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setExcludeRow(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              disabled={!excludeRow || !excludeReason || !excludeExplanation.trim() || excludeMutation.isPending}
              onClick={() => {
                if (!excludeRow) return;
                excludeMutation.mutate({
                  id: excludeRow.id,
                  reason: excludeReason,
                  explanation: excludeExplanation.trim(),
                });
              }}
            >
              Approve exclusion
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(reinstateRow)} onOpenChange={(open) => !open && setReinstateRow(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reinstate rating for agent performance</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            This restores the rating to performance-eligible counts and monthly KPI CSAT math. Company-wide CSAT/DSAT
            totals are unchanged. Prior exclusion history is preserved in the audit log.
          </p>
          <div className="space-y-1">
            <Label>Reinstatement explanation</Label>
            <Textarea
              value={reinstateExplanation}
              onChange={(e) => setReinstateExplanation(e.target.value)}
              rows={3}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setReinstateRow(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              disabled={!reinstateRow || !reinstateExplanation.trim() || reinstateMutation.isPending}
              onClick={() => {
                if (!reinstateRow) return;
                if (!window.confirm("Reinstate this rating for agent performance KPI calculations?")) return;
                reinstateMutation.mutate({
                  id: reinstateRow.id,
                  explanation: reinstateExplanation.trim(),
                });
              }}
            >
              Confirm reinstatement
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function HeroPct({
  label,
  value,
  delta,
  tooltip,
  onClick,
}: {
  label: string;
  value: number | null;
  delta: number | null;
  tooltip: string;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      title={tooltip}
      onClick={onClick}
      className="rounded-xl border bg-card px-4 py-3 text-left transition hover:border-primary/40 hover:bg-primary/5"
    >
      <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-1 text-3xl font-semibold tabular-nums">{value != null ? `${value}%` : "—"}</p>
      {delta != null ? (
        <p className={cn("mt-1 text-xs tabular-nums", delta > 0 ? "text-emerald-700" : delta < 0 ? "text-destructive" : "text-muted-foreground")}>
          {delta > 0 ? "+" : ""}
          {delta} pts vs previous period
        </p>
      ) : (
        <p className="mt-1 text-xs text-muted-foreground">vs previous period</p>
      )}
    </button>
  );
}

function ChartCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-lg border border-border/60 p-3">
      <p className="mb-2 text-sm font-medium">{title}</p>
      {children}
    </div>
  );
}

function CsatPresetBar(props: {
  preset: CsatPreset;
  setPreset: (p: CsatPreset) => void;
  customFrom: string;
  customTo: string;
  setCustomFrom: (v: string) => void;
  setCustomTo: (v: string) => void;
}) {
  return (
    <div className="flex flex-wrap items-end gap-2">
      {PRESETS.map((p) => (
        <Button
          key={p.id}
          type="button"
          size="sm"
          variant={props.preset === p.id ? "default" : "outline"}
          onClick={() => props.setPreset(p.id)}
        >
          {p.label}
        </Button>
      ))}
      {props.preset === "custom" ? (
        <>
          <div className="space-y-1">
            <Label className="text-xs">From (IST)</Label>
            <Input type="date" className="h-8" value={props.customFrom} onChange={(e) => props.setCustomFrom(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">To (IST)</Label>
            <Input type="date" className="h-8" value={props.customTo} onChange={(e) => props.setCustomTo(e.target.value)} />
          </div>
        </>
      ) : null}
    </div>
  );
}

function AgentSentimentBar({ positive, neutral, negative }: { positive: number; neutral: number; negative: number }) {
  const total = positive + neutral + negative;
  if (total <= 0) return <span className="text-xs text-muted-foreground">—</span>;
  return (
    <div className="flex min-w-[5rem] items-center gap-2">
      <div className="flex h-2 flex-1 overflow-hidden rounded-full bg-muted/40">
        {positive > 0 ? <span className="bg-emerald-500" style={{ width: `${(positive / total) * 100}%` }} /> : null}
        {neutral > 0 ? <span className="bg-amber-500" style={{ width: `${(neutral / total) * 100}%` }} /> : null}
        {negative > 0 ? <span className="bg-destructive" style={{ width: `${(negative / total) * 100}%` }} /> : null}
      </div>
      <span className="text-[10px] tabular-nums text-muted-foreground">
        {positive}/{neutral}/{negative}
      </span>
    </div>
  );
}

function CsatAgentsTable({
  agents,
  onDrill,
}: {
  agents: AnalysisPayload["agents"];
  onDrill: (filter: DrillFilter) => void;
}) {
  return (
    <div className="overflow-x-auto rounded-lg border border-border/60">
      <table className="w-full min-w-[640px] text-sm">
        <thead className="bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
          <tr>
            <th className="px-3 py-2">Agent</th>
            <th className="px-3 py-2 text-right">Total</th>
            <th className="px-3 py-2">Mix</th>
            <th className="px-3 py-2 text-right">CSAT %</th>
          </tr>
        </thead>
        <tbody>
          {agents.map((a) => {
            const csatDisplay =
              a.company.positive === 0 && a.company.negative === 0 && a.company.neutral > 0
                ? "—"
                : a.company.csatPercent != null
                  ? `${a.company.csatPercent}%`
                  : "—";
            return (
              <tr key={a.agentId} className="border-t border-border/50">
                <td className="px-3 py-2">
                  <button
                    type="button"
                    className="font-medium text-primary hover:underline"
                    onClick={() =>
                      onDrill({
                        title: `${a.agentName} — all ratings`,
                        classification: "all",
                        agentId: a.agentId,
                      })
                    }
                  >
                    {a.agentName}
                  </button>
                </td>
                <td className="px-3 py-2 text-right">
                  <CountLink
                    count={a.company.total}
                    onClick={() =>
                      onDrill({ title: `${a.agentName} — total`, classification: "all", agentId: a.agentId })
                    }
                  />
                </td>
                <td className="px-3 py-2">
                  <AgentSentimentBar
                    positive={a.company.positive}
                    neutral={a.company.neutral}
                    negative={a.company.negative}
                  />
                </td>
                <td className="px-3 py-2 text-right tabular-nums">
                  <button
                    type="button"
                    className="hover:underline"
                    onClick={() =>
                      onDrill({
                        title: `${a.agentName} — CSAT %`,
                        classification: "all",
                        agentId: a.agentId,
                        subtitle: `${a.company.positive} positive of ${a.company.total} classified`,
                      })
                    }
                  >
                    {csatDisplay}
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function CountLink({ count, onClick }: { count: number; onClick: () => void }) {
  if (count <= 0) return <span className="tabular-nums text-muted-foreground">0</span>;
  return (
    <button type="button" className="tabular-nums text-primary hover:underline" onClick={onClick}>
      {count}
    </button>
  );
}

function CsatResponsesTable({ rows }: { rows: CsatResponseRow[] }) {
  if (rows.length === 0) {
    return <p className="py-6 text-center text-sm text-muted-foreground">No ratings match this filter.</p>;
  }
  return (
    <div className="overflow-x-auto rounded-lg border border-border/60">
      <table className="w-full min-w-[640px] text-sm">
        <thead className="bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
          <tr>
            <th className="px-3 py-2">Ticket</th>
            <th className="px-3 py-2">Agent</th>
            <th className="px-3 py-2">Class</th>
            <th className="px-3 py-2">Score</th>
            <th className="px-3 py-2">Date (IST)</th>
            <th className="px-3 py-2">Feedback</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className="border-t border-border/50">
              <td className="px-3 py-2">
                {row.ticketNumber ? <FreshdeskTicketLink ticketRef={row.ticketNumber} /> : "—"}
              </td>
              <td className="px-3 py-2">{row.agentMapped ? row.agentName ?? "Agent" : "Unmapped"}</td>
              <td className="px-3 py-2 capitalize">{row.classification}</td>
              <td className="px-3 py-2 tabular-nums">{row.score ?? "—"}</td>
              <td className="px-3 py-2 text-xs whitespace-nowrap">{formatIstShort(row.ratingAt)}</td>
              <td className="px-3 py-2 max-w-[200px] truncate text-xs text-muted-foreground">
                {row.hasFeedback ? row.feedbackPreview : "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function dsatStatusChip(row: DsatRow) {
  if (row.excludedFromAgentPerformance) return { label: "Excluded", variant: "muted" as const };
  if (row.reviewStatus === "export_only") return { label: "Export only", variant: "muted" as const };
  if (row.negativeReviewId || row.reviewStatus === "reviewed" || row.reviewStatus === "in_tracker") {
    return { label: "Reviewed", variant: "default" as const };
  }
  return { label: "In tracker", variant: "warn" as const };
}

function ratingAgeLabel(iso: string) {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  if (days <= 0) return "Today";
  if (days === 1) return "1 day";
  return `${days} days`;
}

function CsatDsatTable({
  rows,
  onReview,
  canExclude,
  onExclude,
  onReinstate,
}: {
  rows: DsatRow[];
  onReview: (row: DsatRow) => void;
  canExclude?: boolean;
  onExclude?: (row: DsatRow) => void;
  onReinstate?: (row: DsatRow) => void;
}) {
  if (rows.length === 0) {
    return (
      <div className="rounded-xl border border-dashed bg-muted/20 px-4 py-10 text-center text-sm text-muted-foreground">
        No negative ratings in this period.
      </div>
    );
  }
  return (
    <div className="space-y-2">
      {rows.map((row) => {
        const chip = dsatStatusChip(row);
        return (
          <div
            key={row.id}
            className="flex flex-col gap-3 rounded-xl border bg-card p-3 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                {row.ticketNumber ? <FreshdeskTicketLink ticketRef={row.ticketNumber} /> : <span>—</span>}
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-[10px] font-medium capitalize",
                    chip.variant === "warn" && "bg-amber-500/15 text-amber-900 dark:text-amber-100",
                    chip.variant === "muted" && "bg-muted text-muted-foreground",
                    chip.variant === "default" && "bg-primary/10 text-primary",
                  )}
                >
                  {chip.label}
                </span>
              </div>
              <p className="text-sm text-muted-foreground">
                {row.agentMapped ? row.agentName ?? "Agent" : "Unmapped"} ·{" "}
                <span className="tabular-nums">{row.score != null ? `${row.score}★` : "—"}</span> ·{" "}
                {ratingAgeLabel(row.ratingAt)}
              </p>
              <p className="text-xs text-muted-foreground">{formatIstShort(row.ratingAt)}</p>
            </div>
            <div className="flex shrink-0 items-center gap-2 sm:justify-end">
              {canExclude && row.excludedFromAgentPerformance && onReinstate ? (
                <Button type="button" size="sm" variant="ghost" onClick={() => onReinstate(row)}>
                  Reinstate
                </Button>
              ) : null}
              {canExclude && !row.excludedFromAgentPerformance && onExclude ? (
                <Button type="button" size="sm" variant="ghost" onClick={() => onExclude(row)}>
                  Exclude
                </Button>
              ) : null}
              <Button type="button" size="sm" onClick={() => onReview(row)}>
                Review
              </Button>
            </div>
          </div>
        );
      })}
    </div>
  );
}