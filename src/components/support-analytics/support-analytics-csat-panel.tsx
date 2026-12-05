import { useMemo, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { SectionHeader, LoadingBlock, ErrorBlock } from "@/components/bits";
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
  | "this_week"
  | "last_week"
  | "this_month"
  | "last_month"
  | "this_year"
  | "custom";

type SyncStatusPayload = {
  enabled: boolean;
  configured: boolean;
  totalResponsesStored: number;
  state: {
    lastSuccessfulSyncAt: string | null;
    lastError: string;
    hasContinuation: boolean;
  } | null;
  lastRun: {
    status: string;
    message: string;
    imported: number;
    duplicates: number;
    unmappedAgents: number;
    partial: boolean;
    error?: string;
  } | null;
  lastSuccessAt: string | null;
  budget: { maxRequestsPerRun: number };
};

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
  const [section, setSection] = useState<"live" | "analysis">("analysis");
  const [preset, setPreset] = useState<CsatPreset>("this_month");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");

  const [excludeRow, setExcludeRow] = useState<DsatRow | null>(null);
  const [drill, setDrill] = useState<DrillFilter | null>(null);
  const [excludeReason, setExcludeReason] = useState("");
  const [excludeExplanation, setExcludeExplanation] = useState("");
  const [reinstateRow, setReinstateRow] = useState<DsatRow | null>(null);
  const [reinstateExplanation, setReinstateExplanation] = useState("");

  const exclusionMeta = useQuery({
    queryKey: ["support-analytics", "csat", "exclusion-reasons"],
    queryFn: () => api<{ reasons: { key: string; label: string }[]; canExclude: boolean }>("/api/support-analytics/csat/exclusion-reasons"),
    staleTime: STALE.reference,
  });

  const syncStatus = useQuery({
    queryKey: ["support-analytics", "csat", "sync-status"],
    queryFn: () => api<SyncStatusPayload>("/api/support-analytics/csat/sync/status"),
    staleTime: STALE.operational,
  });

  const analysisQs = useMemo(() => {
    const params = new URLSearchParams({ preset });
    if (preset === "custom" && customFrom && customTo) {
      params.set("from", customFrom);
      params.set("to", customTo);
    }
    return params.toString();
  }, [preset, customFrom, customTo]);

  const analysis = useQuery({
    queryKey: ["support-analytics", "csat", "analysis", analysisQs],
    queryFn: () => api<AnalysisPayload>(`/api/support-analytics/csat/analysis?${analysisQs}`),
    enabled: section === "analysis" && (preset !== "custom" || Boolean(customFrom && customTo)),
    staleTime: STALE.operational,
  });

  const dsat = useQuery({
    queryKey: ["support-analytics", "csat", "dsat", analysisQs],
    queryFn: () => api<{ rows: DsatRow[]; meta?: AnalysisMeta }>(`/api/support-analytics/csat/dsat?${analysisQs}`),
    enabled: section === "analysis" && (preset !== "custom" || Boolean(customFrom && customTo)),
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

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5 border-b border-border pb-2">
        {(
          [
            { id: "live" as const, label: "Live sync" },
            { id: "analysis" as const, label: "CSAT analysis" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSection(tab.id)}
            className={cn(
              "rounded-lg border px-3 py-1.5 text-sm font-medium",
              section === tab.id ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground",
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {section === "live" ? (
        <div className="space-y-3">
          <SectionHeader
            title="CSAT sync status"
            description="Freshdesk CSAT responses are imported automatically on the scheduler (separate budget from ticket sync). Manual sync is not required."
          />
          {syncStatus.isLoading ? <LoadingBlock label="Loading sync status…" /> : null}
          {syncStatus.isError ? <ErrorBlock message="Could not load CSAT sync status." /> : null}
          {syncStatus.data ? (
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard label="Responses stored" value={String(syncStatus.data.totalResponsesStored)} />
              <StatCard label="Last success" value={formatIstShort(syncStatus.data.lastSuccessAt)} />
              <StatCard
                label="Latest run"
                value={syncStatus.data.lastRun ? `${syncStatus.data.lastRun.status} · +${syncStatus.data.lastRun.imported}` : "—"}
              />
              <StatCard
                label="Duplicates skipped (last run)"
                value={syncStatus.data.lastRun ? String(syncStatus.data.lastRun.duplicates) : "—"}
              />
              <StatCard
                label="Unmapped agents (last run)"
                value={syncStatus.data.lastRun ? String(syncStatus.data.lastRun.unmappedAgents) : "—"}
              />
              <StatCard label="Request budget / run" value={String(syncStatus.data.budget.maxRequestsPerRun)} />
            </div>
          ) : null}
          {syncStatus.data?.lastRun?.error ? (
            <p className="text-sm text-destructive">{syncStatus.data.lastRun.error}</p>
          ) : null}
          {syncStatus.data?.state?.lastError ? (
            <p className="text-sm text-amber-800 dark:text-amber-200">{syncStatus.data.state.lastError}</p>
          ) : null}
        </div>
      ) : (
        <div className="space-y-4">
          <SectionHeader title="CSAT overview" description="Company and agent CSAT for the selected reporting period." />
          <CsatPresetBar
            preset={preset}
            setPreset={setPreset}
            customFrom={customFrom}
            customTo={customTo}
            setCustomFrom={setCustomFrom}
            setCustomTo={setCustomTo}
          />

          {analysis.data?.meta ? <CsatSourceBanner meta={analysis.data.meta} /> : null}

          {analysis.isLoading ? <LoadingBlock label="Loading CSAT analysis…" /> : null}
          {analysis.isError ? <ErrorBlock message="Could not load CSAT analysis." /> : null}

          {company ? (
            <>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
                <StatCard
                  label="Total ratings"
                  value={String(company.total)}
                  onClick={() => setDrill({ title: "All ratings", classification: "all" })}
                />
                <StatCard
                  label="Positive (CSAT)"
                  value={String(company.positive)}
                  onClick={() => setDrill({ title: "Positive (CSAT) ratings", classification: "positive" })}
                />
                <StatCard
                  label="Negative (DSAT)"
                  value={String(company.negative)}
                  onClick={() => setDrill({ title: "Negative (DSAT) ratings", classification: "negative" })}
                />
                <StatCard
                  label="Neutral"
                  value={String(company.neutral)}
                  onClick={() => setDrill({ title: "Neutral ratings", classification: "neutral" })}
                />
                <StatCard
                  label="CSAT %"
                  value={company.csatPercent != null ? `${company.csatPercent}%` : "—"}
                  onClick={() =>
                    setDrill({
                      title: "CSAT % breakdown",
                      classification: "all",
                      subtitle: `Numerator: ${company.positive} positive · Denominator: ${company.total} classified ratings`,
                    })
                  }
                />
                <StatCard
                  label="DSAT %"
                  value={company.dsatPercent != null ? `${company.dsatPercent}%` : "—"}
                  onClick={() =>
                    setDrill({
                      title: "DSAT % breakdown",
                      classification: "all",
                      subtitle: `Numerator: ${company.negative} negative · Denominator: ${company.total} classified ratings`,
                    })
                  }
                />
              </div>
              <p className="text-xs text-muted-foreground">{analysis.data?.classificationNote}</p>

              {trendData.length > 0 ? (
                <ChartCard title="Sentiment trend (daily, IST)">
                  <ResponsiveContainer width="100%" height={240}>
                    <BarChart data={trendData}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="period" tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="positive" stackId="a" fill="#16a34a" name="Positive" />
                      <Bar dataKey="neutral" stackId="a" fill="#ca8a04" name="Neutral" />
                      <Bar dataKey="negative" stackId="a" fill="#dc2626" name="Negative" />
                    </BarChart>
                  </ResponsiveContainer>
                </ChartCard>
              ) : null}

              <SectionHeader
                title="Agent CSAT"
                description="Performance-eligible counts per agent (excludes management-approved exclusions). Company totals above include all ratings."
              />
              {analysis.data?.agents && analysis.data.agents.length > 0 ? (
                <CsatAgentsTable
                  agents={analysis.data.agents}
                  onDrill={(filter) => setDrill(filter)}
                />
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
      )}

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

function StatCard({ label, value, onClick }: { label: string; value: string; onClick?: () => void }) {
  const clickable = Boolean(onClick);
  return (
    <button
      type="button"
      disabled={!clickable}
      onClick={onClick}
      className={cn(
        "rounded-lg border border-border/60 bg-card/40 px-3 py-2.5 text-left transition-colors",
        clickable && "cursor-pointer hover:border-primary/40 hover:bg-primary/5",
      )}
    >
      <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-0.5 text-lg font-semibold tabular-nums">{value}</p>
    </button>
  );
}

function CsatSourceBanner({ meta }: { meta: AnalysisMeta }) {
  const label =
    meta.source === "sa_csat_live_store"
      ? "Data source: live CSAT sync"
      : meta.source === "account_export_tickets"
        ? "Data source: account export (ticket satisfaction)"
        : "Data source: live CSAT sync (full selected range) + export ratings where present";
  const composite = meta.source === "composite_live_and_export";
  const exportOnly = meta.source === "account_export_tickets";
  return (
    <div className="rounded-lg border border-border/60 bg-muted/20 px-3 py-2 text-xs text-muted-foreground">
      <p className="font-medium text-foreground">{label}</p>
      {composite && meta.liveSegment ? (
        <p className="mt-1">
          Live survey responses:{" "}
          <span className="font-medium">
            {meta.liveSegment.from} → {meta.liveSegment.to} (IST)
          </span>
          . Export-backed ratings are merged for the same range only when imported tickets include satisfaction scores.
        </p>
      ) : null}
      {exportOnly ? (
        <p className="mt-1">
          <span className="font-medium text-foreground">Rating dates: </span>
          Export uses each ticket&apos;s <span className="font-medium">resolution/closed day (IST)</span>.
        </p>
      ) : composite ? (
        <p className="mt-1">
          <span className="font-medium text-foreground">Rating dates: </span>
          Live rows use <span className="font-medium">survey response created time (IST)</span>; export rows use{" "}
          <span className="font-medium">resolution/closed day (IST)</span> when available.
        </p>
      ) : (
        <p className="mt-1">
          Rating dates use <span className="font-medium">Freshdesk survey response created time (IST)</span>.
        </p>
      )}
      {meta.exportCoverageNote ? <p className="mt-1">{meta.exportCoverageNote}</p> : null}
      {meta.limitation ? <p className="mt-1">{meta.limitation}</p> : null}
      {meta.ratingDatePolicy ? <p className="mt-1 text-muted-foreground/90">{meta.ratingDatePolicy}</p> : null}
    </div>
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
            <th className="px-3 py-2 text-right">CSAT</th>
            <th className="px-3 py-2 text-right">DSAT</th>
            <th className="px-3 py-2 text-right">Neutral</th>
            <th className="px-3 py-2 text-right">CSAT %</th>
          </tr>
        </thead>
        <tbody>
          {agents.map((a) => (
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
              <td className="px-3 py-2 text-right">
                <CountLink
                  count={a.company.positive}
                  onClick={() =>
                    onDrill({ title: `${a.agentName} — CSAT`, classification: "positive", agentId: a.agentId })
                  }
                />
              </td>
              <td className="px-3 py-2 text-right">
                <CountLink
                  count={a.company.negative}
                  onClick={() =>
                    onDrill({ title: `${a.agentName} — DSAT`, classification: "negative", agentId: a.agentId })
                  }
                />
              </td>
              <td className="px-3 py-2 text-right">
                <CountLink
                  count={a.company.neutral}
                  onClick={() =>
                    onDrill({ title: `${a.agentName} — neutral`, classification: "neutral", agentId: a.agentId })
                  }
                />
              </td>
              <td className="px-3 py-2 text-right">
                <button
                  type="button"
                  className="tabular-nums text-primary hover:underline"
                  onClick={() =>
                    onDrill({
                      title: `${a.agentName} — CSAT %`,
                      classification: "all",
                      agentId: a.agentId,
                      subtitle: `${a.company.positive} positive of ${a.company.total} classified`,
                    })
                  }
                >
                  {a.company.csatPercent ?? "—"}%
                </button>
              </td>
            </tr>
          ))}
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
    return <p className="text-sm text-muted-foreground">No DSAT ratings in this period.</p>;
  }
  return (
    <div className="overflow-x-auto rounded-lg border border-border/60">
      <table className="w-full min-w-[720px] text-sm">
        <thead className="bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
          <tr>
            <th className="px-3 py-2">Ticket</th>
            <th className="px-3 py-2">Agent</th>
            <th className="px-3 py-2">Rating</th>
            <th className="px-3 py-2">Date (IST)</th>
            <th className="px-3 py-2">Review</th>
            {canExclude ? <th className="px-3 py-2" /> : null}
            <th className="px-3 py-2" />
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className="border-t border-border/50">
              <td className="px-3 py-2">
                {row.ticketNumber ? <FreshdeskTicketLink ticketRef={row.ticketNumber} /> : "—"}
              </td>
              <td className="px-3 py-2">{row.agentMapped ? row.agentName ?? "Agent" : "Unmapped"}</td>
              <td className="px-3 py-2 tabular-nums">{row.score ?? "—"}</td>
              <td className="px-3 py-2 text-xs">{formatIstShort(row.ratingAt)}</td>
              <td className="px-3 py-2 text-xs capitalize">
                {row.excludedFromAgentPerformance
                  ? "Excluded"
                  : row.reviewStatus === "export_only"
                    ? "Export only"
                    : row.reviewStatus.replace(/_/g, " ")}
              </td>
              {canExclude ? (
                <td className="px-3 py-2 text-right">
                  {row.excludedFromAgentPerformance && onReinstate ? (
                    <Button type="button" size="sm" variant="ghost" onClick={() => onReinstate(row)}>
                      Reinstate
                    </Button>
                  ) : !row.excludedFromAgentPerformance && onExclude ? (
                    <Button type="button" size="sm" variant="ghost" onClick={() => onExclude(row)}>
                      Exclude
                    </Button>
                  ) : null}
                </td>
              ) : null}
              <td className="px-3 py-2 text-right">
                <Button type="button" size="sm" variant="outline" onClick={() => onReview(row)}>
                  Review this DSAT
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}