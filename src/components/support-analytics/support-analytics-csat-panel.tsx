import { useMemo, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { cn } from "@/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { PerformanceExcludedChip } from "@/components/support-analytics/csat-excluded-chip";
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
import { api } from "@/lib/api";
import { STALE } from "@/lib/query-client";
import { FreshdeskTicketLink } from "@/lib/freshdesk-ticket";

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
    excludedCount?: number;
  };
  trend: Array<{ period: string; positive: number; negative: number; neutral: number; total: number }>;
  agents: Array<{
    agentId: string;
    agentName: string;
    company: AnalysisPayload["company"];
    receivedTotal: number;
    performanceExclusions: Array<{
      ticketFreshdeskId: number | null;
      classification: string;
      exclusionReason: string | null;
      exclusionExcludedByName: string | null;
      exclusionExcludedAt: string | null;
    }>;
  }>;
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
  exclusionReason?: string | null;
  exclusionExcludedAt?: string | null;
  exclusionExcludedByName?: string | null;
};

type DrillFilter = {
  title: string;
  classification: "all" | "positive" | "negative" | "neutral";
  agentId?: string;
  subtitle?: string;
  ratingDateIst?: string;
  excludedOnly?: boolean;
  agentPerformanceEligible?: boolean;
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
  const [preset, setPreset] = useState<CsatPreset>("this_month");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");

  const [drill, setDrill] = useState<DrillFilter | null>(null);
  const [showOtherAgents, setShowOtherAgents] = useState(false);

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

  const drillQs = useMemo(() => {
    if (!drill) return "";
    const params = new URLSearchParams(analysisQs);
    params.set("classification", drill.classification);
    if (drill.agentId) params.set("agentId", drill.agentId);
    if (drill.excludedOnly) params.set("excludedOnly", "true");
    if (drill.agentPerformanceEligible) params.set("agentPerformanceEligible", "true");
    if (drill.ratingDateIst) params.set("ratingDateIst", drill.ratingDateIst);
    return params.toString();
  }, [analysisQs, drill]);

  const drillResponses = useQuery({
    queryKey: ["support-analytics", "csat", "responses", drillQs],
    queryFn: () =>
      api<{ rows: CsatResponseRow[]; meta?: AnalysisMeta }>(`/api/support-analytics/csat/responses?${drillQs}`),
    enabled: Boolean(drill && drillQs),
    staleTime: STALE.operational,
  });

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

  function openTrendDayDrill(period: string, bucket?: { positive: number; negative: number; neutral: number; total: number }) {
    const parts: string[] = [];
    if (bucket && bucket.total > 0) {
      if (bucket.positive) parts.push(`${bucket.positive} positive`);
      if (bucket.neutral) parts.push(`${bucket.neutral} neutral`);
      if (bucket.negative) parts.push(`${bucket.negative} negative`);
    }
    setDrill({
      title: `Ratings — ${period} (IST)`,
      classification: "all",
      ratingDateIst: period,
      subtitle: parts.length ? parts.join(" · ") : "No ratings this day",
    });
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
                  <ChartCard title="Daily sentiment (IST)" hint="Click a day to list ratings">
                    <ResponsiveContainer width="100%" height={200}>
                      <BarChart data={trendData} style={{ cursor: "pointer" }}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="period" tick={{ fontSize: 10 }} />
                        <YAxis allowDecimals={false} width={28} />
                        <Tooltip />
                        <Bar
                          dataKey="positive"
                          stackId="a"
                          fill="#16a34a"
                          name="Pos"
                          onClick={(bar) => {
                            const row = (bar as { payload?: (typeof trendData)[number] }).payload;
                            if (row?.period) openTrendDayDrill(row.period, row);
                          }}
                        />
                        <Bar
                          dataKey="neutral"
                          stackId="a"
                          fill="#ca8a04"
                          name="Neu"
                          onClick={(bar) => {
                            const row = (bar as { payload?: (typeof trendData)[number] }).payload;
                            if (row?.period) openTrendDayDrill(row.period, row);
                          }}
                        />
                        <Bar
                          dataKey="negative"
                          stackId="a"
                          fill="#dc2626"
                          name="Neg"
                          onClick={(bar) => {
                            const row = (bar as { payload?: (typeof trendData)[number] }).payload;
                            if (row?.period) openTrendDayDrill(row.period, row);
                          }}
                        />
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
                    footer={
                      company.excludedCount ? (
                        <button
                          type="button"
                          className="text-left text-[11px] text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDrill({
                              title: "Excluded from performance",
                              classification: "all",
                              excludedOnly: true,
                              subtitle: `${company.excludedCount} rating(s) omitted from KPI performance math only`,
                            });
                          }}
                        >
                          {company.excludedCount} excluded from performance
                        </button>
                      ) : undefined
                    }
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
                    tooltip={`${company.negative} negative + ${company.neutral} neutral of ${company.total} classified`}
                    footer={
                      company.excludedCount ? (
                        <button
                          type="button"
                          className="text-left text-[11px] text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDrill({
                              title: "Excluded from performance",
                              classification: "all",
                              excludedOnly: true,
                              subtitle: `${company.excludedCount} rating(s) omitted from KPI performance math only`,
                            });
                          }}
                        >
                          {company.excludedCount} excluded from performance
                        </button>
                      ) : undefined
                    }
                    onClick={() =>
                      setDrill({
                        title: "DSAT % breakdown",
                        classification: "all",
                        subtitle: `Numerator: ${company.negative} negative + ${company.neutral} neutral · Denominator: ${company.total} classified ratings`,
                      })
                    }
                  />
                  <div className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                    <button
                      type="button"
                      className="text-left hover:text-foreground"
                      onClick={() => setDrill({ title: "All ratings", classification: "all" })}
                    >
                      <span className={cn(company.total === 0 && "opacity-40")}>
                        {company.total} rating{company.total === 1 ? "" : "s"}
                      </span>
                    </button>
                    {company.excludedCount ? (
                      <>
                        <span aria-hidden>·</span>
                        <button
                          type="button"
                          className="underline-offset-2 hover:text-foreground hover:underline"
                          onClick={() =>
                            setDrill({
                              title: "Excluded from performance",
                              classification: "all",
                              excludedOnly: true,
                            })
                          }
                        >
                          {company.excludedCount} excluded
                        </button>
                      </>
                    ) : null}
                  </div>
                </div>
              </div>

              <SectionHeader
                title="Agent CSAT"
                action={
                  <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
                    <input
                      type="checkbox"
                      className="size-3.5 rounded border"
                      checked={showOtherAgents}
                      onChange={(e) => setShowOtherAgents(e.target.checked)}
                    />
                    Show others
                  </label>
                }
              />

              {visibleAgents.length > 0 ? (
                <CsatAgentsTable agents={visibleAgents} onDrill={(filter) => setDrill(filter)} />
              ) : (
                <p className="text-sm text-muted-foreground">
                  No mapped agent ratings in this period for the agent table. Historical export rows need a Freshdesk
                  responder mapped via Support Analytics agents; live-synced tickets can also supply agent mapping.
                </p>
              )}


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

    </div>
  );
}

function HeroPct({
  label,
  value,
  delta,
  tooltip,
  footer,
  onClick,
}: {
  label: string;
  value: number | null;
  delta: number | null;
  tooltip: string;
  footer?: ReactNode;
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
      {footer ? <div className="mt-1">{footer}</div> : null}
    </button>
  );
}

function ChartCard({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <div className="rounded-lg border border-border/60 p-3">
      <div className="mb-2">
        <p className="text-sm font-medium">{title}</p>
        {hint ? <p className="text-[11px] text-muted-foreground">{hint}</p> : null}
      </div>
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
  if (total <= 0) return <span className="text-xs text-muted-foreground">No ratings</span>;
  const legendParts: ReactNode[] = [];
  if (positive > 0) {
    legendParts.push(
      <span key="p">
        <span className="text-emerald-600 dark:text-emerald-400">●</span> {positive} positive
      </span>,
    );
  }
  if (neutral > 0) {
    legendParts.push(
      <span key="n">
        <span className="text-amber-600 dark:text-amber-400">●</span> {neutral} neutral
      </span>,
    );
  }
  if (negative > 0) {
    legendParts.push(
      <span key="neg">
        <span className="text-red-600 dark:text-red-400">●</span> {negative} negative
      </span>,
    );
  }
  return (
    <div className="flex w-[380px] max-w-full items-center gap-3">
      <div className="flex h-2 w-[200px] shrink-0 overflow-hidden rounded-full bg-muted/50">
        {positive > 0 ? <SentimentBarSegment className="bg-emerald-500" flex={positive} /> : null}
        {neutral > 0 ? <SentimentBarSegment className="bg-amber-500" flex={neutral} /> : null}
        {negative > 0 ? <SentimentBarSegment className="bg-red-500" flex={negative} /> : null}
      </div>
      <span className="inline-flex min-w-0 flex-wrap items-center gap-x-1.5 text-[12px] text-muted-foreground">
        {legendParts.map((part, i) => (
          <span key={i} className="inline-flex items-center gap-1 whitespace-nowrap">
            {i > 0 ? <span aria-hidden>·</span> : null}
            {part}
          </span>
        ))}
      </span>
    </div>
  );
}

function SentimentBarSegment({ className, flex }: { className: string; flex: number }) {
  return <div className={cn("h-full min-w-0", className)} style={{ flex }} />;
}

type AgentSortKey = "agent" | "total" | "csat";

function csatPercentSortKey(a: AnalysisPayload["agents"][number]) {
  if (a.company.total <= 0) return Infinity;
  if (a.company.positive === 0 && a.company.negative === 0 && a.company.neutral > 0) return Infinity;
  if (a.company.csatPercent == null) return Infinity;
  return a.company.csatPercent;
}

function csatPercentDisplay(a: AnalysisPayload["agents"][number]) {
  if (a.company.total <= 0) return null;
  if (a.company.positive === 0 && a.company.negative === 0 && a.company.neutral > 0) return null;
  return a.company.csatPercent ?? null;
}

function csatPercentColor(pct: number | null) {
  if (pct == null) return "text-muted-foreground";
  if (pct >= 90) return "text-emerald-700 dark:text-emerald-400 font-medium";
  if (pct >= 70) return "text-amber-700 dark:text-amber-400 font-medium";
  return "text-red-700 dark:text-red-400 font-medium";
}

function CsatAgentsTable({
  agents,
  onDrill,
}: {
  agents: AnalysisPayload["agents"];
  onDrill: (filter: DrillFilter) => void;
}) {
  const [sortKey, setSortKey] = useState<AgentSortKey>("csat");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  const sortedAgents = useMemo(() => {
    const rows = [...agents];
    const dir = sortDir === "asc" ? 1 : -1;
    rows.sort((a, b) => {
      if (sortKey === "agent") return dir * a.agentName.localeCompare(b.agentName);
      if (sortKey === "total") return dir * (a.company.total - b.company.total);
      return dir * (csatPercentSortKey(a) - csatPercentSortKey(b));
    });
    return rows;
  }, [agents, sortDir, sortKey]);

  function toggleSort(key: AgentSortKey) {
    if (sortKey === key) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortKey(key);
      setSortDir(key === "agent" ? "asc" : key === "csat" ? "asc" : "desc");
    }
  }

  function SortHead({ label, col, align = "left" }: { label: string; col: AgentSortKey; align?: "left" | "right" }) {
    const active = sortKey === col;
    return (
      <th className={cn("px-3 py-2.5", align === "right" ? "text-right" : "text-left")}>
        <button
          type="button"
          className={cn("inline-flex items-center gap-1 uppercase tracking-wide hover:text-foreground", align === "right" && "ml-auto")}
          onClick={() => toggleSort(col)}
        >
          {label}
          {active ? (sortDir === "asc" ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />) : null}
        </button>
      </th>
    );
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-border/60">
      <table className="w-full table-fixed text-sm">
        <colgroup>
          <col />
          <col style={{ width: 80 }} />
          <col style={{ width: 380 }} />
          <col style={{ width: 100 }} />
        </colgroup>
        <thead className="sticky top-0 z-[1] border-b bg-muted/50 text-[10px] font-semibold text-muted-foreground">
          <tr>
            <SortHead label="Agent" col="agent" />
            <SortHead label="Ratings" col="total" align="right" />
            <th className="px-3 py-2.5 text-left font-semibold uppercase tracking-wide">Mix</th>
            <SortHead label="CSAT %" col="csat" align="right" />
          </tr>
        </thead>
        <tbody>
          {sortedAgents.map((a) => {
            const pct = csatPercentDisplay(a);
            const csatDisplay = pct == null ? "—" : `${pct}%`;
            const excludedChip =
              (a.company.excludedCount ?? 0) > 0 ? (
                <AgentExcludedNote agentName={a.agentName} exclusions={a.performanceExclusions} count={a.company.excludedCount!} />
              ) : null;
            const agentDrillBase = {
              agentId: a.agentId,
              agentPerformanceEligible: true as const,
            };
            return (
              <tr key={a.agentId} className="h-12 border-t border-border/40">
                <td className="px-3 py-2 align-middle text-left">
                  <span className="inline-flex max-w-full flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      className="truncate text-left font-medium text-foreground hover:underline"
                      onClick={() =>
                        onDrill({
                          title: `${a.agentName} — performance-eligible`,
                          classification: "all",
                          ...agentDrillBase,
                        })
                      }
                    >
                      {a.agentName}
                    </button>
                    {excludedChip}
                  </span>
                </td>
                <td className="px-3 py-2 text-right align-middle tabular-nums">
                  <CountLink
                    count={a.company.total}
                    mutedZero
                    onClick={() =>
                      onDrill({
                        title: `${a.agentName} — performance-eligible`,
                        classification: "all",
                        ...agentDrillBase,
                      })
                    }
                  />
                </td>
                <td className="px-3 py-2 align-middle">
                  <AgentSentimentBar
                    positive={a.company.positive}
                    neutral={a.company.neutral}
                    negative={a.company.negative}
                  />
                </td>
                <td className="px-3 py-2 text-right align-middle tabular-nums">
                  <button
                    type="button"
                    className={cn("hover:underline", csatPercentColor(pct))}
                    onClick={() =>
                      onDrill({
                        title: `${a.agentName} — CSAT %`,
                        classification: "all",
                        ...agentDrillBase,
                        subtitle: `${a.company.positive} positive of ${a.company.total} performance-eligible`,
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

function AgentExcludedNote({
  agentName,
  count,
  exclusions,
}: {
  agentName: string;
  count: number;
  exclusions: AnalysisPayload["agents"][number]["performanceExclusions"];
}) {
  const lines = exclusions.map((ex) => {
    const ticket = ex.ticketFreshdeskId != null ? `#${ex.ticketFreshdeskId}` : "Ticket";
    const by = ex.exclusionExcludedByName ? ` · ${ex.exclusionExcludedByName}` : "";
    const reason = ex.exclusionReason?.trim() ? ` — ${ex.exclusionReason.trim()}` : "";
    return `${ticket} (${ex.classification})${reason}${by}`;
  });
  const title = [
    `${agentName}: ${count} rating${count === 1 ? "" : "s"} excluded from performance`,
    ...lines,
  ].join("\n");
  return (
    <span
      className="inline-flex shrink-0 rounded-full border border-border/70 bg-muted/40 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground"
      title={title}
    >
      +{count} excluded
    </span>
  );
}

function CountLink({ count, onClick, mutedZero }: { count: number; onClick: () => void; mutedZero?: boolean }) {
  if (count <= 0) {
    return <span className={cn("tabular-nums", mutedZero ? "text-muted-foreground" : "text-muted-foreground")}>0</span>;
  }
  return (
    <button type="button" className="tabular-nums text-foreground hover:underline" onClick={onClick}>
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
            <th className="px-3 py-2">Status</th>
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
              <td className="px-3 py-2">
                {row.excludedFromAgentPerformance ? <PerformanceExcludedChip /> : (
                  <span className="text-xs text-muted-foreground">—</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
