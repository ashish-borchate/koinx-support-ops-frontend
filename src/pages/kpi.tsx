import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, MoreHorizontal, Plus, Settings } from "lucide-react";
import type { StatTileTone } from "@/components/design/stat-tile";
import { KpiSummaryTile, type KpiSummaryTilePill } from "@/components/kpi/kpi-summary-tile";
import { KpiPeriodControl } from "@/components/kpi/kpi-period-control";
import { KpiDataGridDialog } from "@/components/kpi/kpi-data-grid-dialog";
import { KpiSlaValue, kpiSlaEmptyReason } from "@/components/kpi/kpi-sla-display";
import { KpiLeaderboard } from "@/components/kpi/kpi-leaderboard";
import { KpiAgentDrawer, type KpiLeaderboardRow } from "@/components/kpi/kpi-agent-drawer";
import { formatKpiDuration, type KpiStatusChip } from "@/lib/kpi-display";
import { toast } from "sonner";
import { HubIconButton } from "@/components/design/hub-icon-button";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { IstDatePicker } from "@/components/ui/ist-date-picker";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  DataRefreshShell,
  DataTableShell,
  Empty,
  ErrorBlock,
  LoadingBlock,
  PageHeader,
  SectionHeader,
} from "@/components/bits";
import { api, download } from "@/lib/api";
import { STALE } from "@/lib/query-client";
import { useAuth } from "@/lib/auth";
import { compareKpiTone, earnedPointsTone } from "@/lib/kpi-metric-tone";
import { formatKpiWeekDeltaPill, kpiWeekOverWeekPercentDelta } from "@/lib/kpi-period-delta";
import { KpiReportingHistoricalPanel } from "@/components/kpi/kpi-reporting-historical-panel";
import { KpiWeekDebugPanel } from "@/components/kpi/kpi-week-debug-panel";
import { ImportRequestsTable } from "@/components/support-analytics/import-requests-table";
import {
  isExportJobActive,
  recoverFailedExportJob,
  type SaExportJob,
} from "@/components/support-analytics/export-job-list";
import {
  addDays,
  formatDurationHours,
  formatNumber,
  formatWeek,
  formatWhen,
  formatMonth,
  currentWeekStart,
  monthKey,
  recentWeeks,
  type Metric,
} from "@/lib/format";
import { formatKpiTargetLine } from "@/lib/kpi-target-format";
import { cn } from "@/lib/utils";
import { HUB_MODAL_CLASS } from "@/lib/hub-layout";
import { KpiBreakdownDialog, type KpiBreakdownRequest } from "@/components/kpi-breakdown-dialog";
import { KpiFreshdeskImportDialog } from "@/components/kpi-freshdesk-import-dialog";
import { KpiDurationField } from "@/components/kpi-duration-field";
import { MetricBreakdownCardGrid, type MetricBreakdownCardItem } from "@/components/kpi/scorecard-breakdown-panel";
import { KpiTimingPendingCard } from "@/components/kpi/kpi-timing-pending-card";
import {
  isKpiOverallApprox,
  KpiTimingApproxBadge,
  kpiMetricApproxTooltipText,
  kpiMetricShowsApproxBadge,
  type KpiTimingDisplayContext,
} from "@/components/kpi/kpi-timing-approx-badge";
import {
  durationComponentsToHours,
  type DurationComponents,
  validateDurationComponents,
} from "@/lib/kpi-duration";

type KpiGoals = {
  firstResponseHours: number;
  resolutionHours: number;
  csatPercent: number;
  slaPercent: number;
  scheduleAdherencePercent: number;
};

type KpiScoreMetricRow = {
  id: string;
  label: string;
  actual: number | null;
  actualLabel: string;
  target: number | null;
  weight: number;
  points: number | null;
  pointsDisplay: string;
};

type KpiScorecard = {
  scoringConfigured: boolean;
  compositeScore: number | null;
  compositeDisplay: string;
  statusMessage: string | null;
  compositeRenormalizedWithoutSla?: boolean;
  qaEvaluationCount: number;
  qaAverage: number | null;
  metrics: KpiScoreMetricRow[];
};

type KpiScoringConfig = {
  weights: Record<string, number>;
  targets: Record<string, number | null>;
  targetsExplicit: Record<string, boolean>;
  scoringConfigured: boolean;
  versionId?: string;
  versionNumber?: number;
  effectiveFrom?: string;
  configurationLabel?: string;
};

type KpiConfigVersionRow = {
  id: string;
  versionNumber: number;
  effectiveFrom: string;
  effectiveMonthLabel: string;
  status: "active" | "scheduled" | "historical" | "cancelled";
  targets: Record<string, number | null>;
  weights: Record<string, number>;
  changeReason: string;
  source: string;
  createdAt: string;
  createdByName: string;
  cancelledAt?: string | null;
  revisions: {
    at: string;
    actorName: string;
    reason: string;
    previousTargets: Record<string, number | null>;
    previousWeights: Record<string, number>;
  }[];
};

type RecordRow = {
  id: string;
  agentId: string;
  agentName: string;
  periodType?: "weekly" | "monthly";
  periodStart?: string;
  periodEnd?: string;
  weekStart: string;
  ticketsHandled: Metric;
  firstResponseHours: Metric;
  averageResponseHours: Metric;
  resolutionHours: Metric;
  csatPercent: Metric;
  dsatPercent: Metric;
  slaPercent: Metric;
  csatPositiveCount: Metric;
  csatNegativeCount: Metric;
  csatNeutralCount: Metric;
  csatInputMode?: "survey_counts" | "percent_only" | "none";
  legacyPercentOnly?: boolean;
  reportingComplete?: boolean;
  surveyTotalAnswered?: number | null;
  zeroSurveyResponses?: boolean;
  reopened: Metric;
  coachingHours: Metric;
  scheduleAdherencePercent: Metric;
  notes: string;
  scorecard?: KpiScorecard;
  storedEntry?: {
    ticketsHandled: number | null;
    firstResponseHours: number | null;
    averageResponseHours: number | null;
    resolutionHours: number | null;
    slaPercent: number | null;
    csatPositiveCount: number | null;
    csatNegativeCount: number | null;
    csatNeutralCount: number | null;
    recordId?: string;
    periodStart?: string;
    weekStart?: string;
  };
  reportingStatus?: { complete: boolean; chips: KpiStatusChip[] };
};

type TeamSummary = {
  ticketsHandled: number;
  firstResponseHours: Metric | null;
  averageResponseHours: Metric | null;
  resolutionHours: Metric | null;
  csatPercent: Metric | null;
  dsatPercent: Metric | null;
  slaPercent: Metric | null;
  surveyTotals?: {
    positive: number;
    negative: number;
    neutral: number;
    totalAnswered: number;
    zeroSurveys: boolean;
  };
};

type AgentDirectoryEntry = { id: string; name: string };

type WeeklyTeamArtRecord = {
  weekStart: string;
  averageResponseHours: number;
  duration: { hours: number; minutes: number; seconds: number; milliseconds: number };
  source?: "pdf" | "manual";
  pdfReferenceHours?: number | null;
};

type KpiPayload = {
  periodType?: "weekly" | "monthly";
  month?: string;
  periodStart?: string;
  periodEnd?: string;
  weekStart: string;
  label: string;
  partial: boolean;
  goals: KpiGoals;
  scoringConfig: KpiScoringConfig;
  teamSummary: TeamSummary | null;
  weeklyTeamArt?: WeeklyTeamArtRecord | null;
  qaTeamAverage: number | null;
  qaByAgent: Record<string, number>;
  qaByAgentCounts?: Record<string, number>;
  qaTeamAgentCount?: number;
  qaReviewCount?: number;
  scorecardsByAgent?: Record<string, KpiScorecard>;
  teamScorecard?: KpiScorecard | null;
  teamKpiTarget?: number | null;
  records: RecordRow[];
  agents?: AgentDirectoryEntry[];
  kpiTimingNote?: string;
  timingMetricsAvailable?: boolean;
  timingPendingMessage?: string | null;
  timingSource?: "pdf" | "export_approx" | "none";
  timingApproxUpdatedAt?: string | null;
  timingExportDelayed?: boolean;
  kpiPdfApplied?: boolean;
  slaApproxFromWeeklyPdfs?: boolean;
  weeklySlaApproxTooltip?: string | null;
};

function kpiApproxContext(data: KpiPayload): KpiTimingDisplayContext {
  return {
    timingSource: data.timingSource,
    timingApproxUpdatedAt: data.timingApproxUpdatedAt,
    timingExportDelayed: data.timingExportDelayed,
    periodType: data.periodType ?? "weekly",
    slaApproxFromWeeklyPdfs: data.slaApproxFromWeeklyPdfs,
    weeklySlaApproxTooltip: data.weeklySlaApproxTooltip,
  };
}

const TIMING_SUMMARY_METRIC_IDS = new Set(["frt", "avgResponse", "resolution"]);

function kpiPayloadMatchesSelection(
  data: KpiPayload,
  periodType: "weekly" | "monthly",
  week: string,
  month: string,
): boolean {
  if (periodType === "monthly") {
    return data.periodType === "monthly" && data.month === month;
  }
  return data.weekStart === week;
}

type KpiDisplayRow = RecordRow & { hasKpiData: boolean };

type SummaryMetric = {
  id: string;
  shortLabel: string;
  value: string;
  target: string;
  weightPercentLabel: string;
  footerNote: string | null;
  tone: "success" | "warning" | "critical" | "neutral";
};

function metricValue(metric: Metric | null | undefined) {
  return metric?.value ?? null;
}

const compareTone = compareKpiTone;

function csatDisplayLabel(row: RecordRow | null, team: TeamSummary | null, csat: number | null) {
  if (row?.zeroSurveyResponses || team?.surveyTotals?.zeroSurveys) return "No surveys";
  if (csat == null) return "N/A";
  return `${formatNumber(csat, 1)}%`;
}

function summaryToneToStat(tone: SummaryMetric["tone"]): StatTileTone {
  if (tone === "success") return "success";
  if (tone === "warning") return "warning";
  if (tone === "critical") return "critical";
  if (tone === "neutral") return "muted";
  return "default";
}

const SUMMARY_SCORECARD_IDS = ["frt", "avgResponse", "resolution", "sla", "csat", "qa"] as const;
const SUMMARY_TO_SCORECARD: Record<(typeof SUMMARY_SCORECARD_IDS)[number], string> = {
  frt: "frt",
  avgResponse: "art",
  resolution: "resolution",
  sla: "sla",
  csat: "csat",
  qa: "qa",
};

const SUMMARY_TARGET_KEYS: Record<(typeof SUMMARY_SCORECARD_IDS)[number], keyof KpiScoringConfig["targets"]> = {
  frt: "firstResponseHours",
  avgResponse: "averageResponseHours",
  resolution: "resolutionHours",
  sla: "slaPercent",
  csat: "csatPercent",
  qa: "qaPercent",
};

const SCORECARD_TO_SUMMARY: Record<string, (typeof SUMMARY_SCORECARD_IDS)[number]> = {
  frt: "frt",
  art: "avgResponse",
  resolution: "resolution",
  sla: "sla",
  csat: "csat",
  qa: "qa",
};

const SUMMARY_WEIGHT_KEYS: Record<(typeof SUMMARY_SCORECARD_IDS)[number], keyof KpiScoringConfig["weights"]> = {
  frt: "firstResponseHours",
  avgResponse: "averageResponseHours",
  resolution: "resolutionHours",
  sla: "slaPercent",
  csat: "csatPercent",
  qa: "qaPercent",
};

function configuredTargetValue(config: KpiScoringConfig, summaryId: (typeof SUMMARY_SCORECARD_IDS)[number]): number | null {
  if (!config.scoringConfigured) return null;
  const key = SUMMARY_TARGET_KEYS[summaryId];
  if (!config.targetsExplicit[key]) return null;
  const value = config.targets[key];
  return value == null || Number.isNaN(value) ? null : value;
}

function summaryTargetLabel(config: KpiScoringConfig, summaryId: (typeof SUMMARY_SCORECARD_IDS)[number]): string {
  const t = configuredTargetValue(config, summaryId);
  if (t == null) return "Target not configured";
  if (summaryId === "frt" || summaryId === "avgResponse" || summaryId === "resolution") {
    return formatKpiTargetLine(summaryId, t);
  }
  if (summaryId === "qa") return `Target ≥ ${formatNumber(t, 0)}/100`;
  return `Target ≥ ${formatNumber(t, 0)}%`;
}

function summaryMetricWeight(config: KpiScoringConfig, summaryId: (typeof SUMMARY_SCORECARD_IDS)[number]): number {
  return config.weights[SUMMARY_WEIGHT_KEYS[summaryId]];
}

function buildSummaryMetrics(
  scoringConfig: KpiScoringConfig,
  team: TeamSummary | null,
  qaTeam: number | null,
  record: RecordRow | null,
  qaAgent: number | null,
  scorecard?: KpiScorecard | null,
  options?: {
    agentId: string | null;
    qaCount: number;
    teamOverview: boolean;
    qaTeamReviewCount: number;
    qaTeamAgentCount: number;
    timingSource?: KpiPayload["timingSource"];
    kpiPdfApplied?: boolean;
  },
): SummaryMetric[] {
  const frt = record ? metricValue(record.firstResponseHours) : metricValue(team?.firstResponseHours);
  const art = record ? metricValue(record.averageResponseHours) : metricValue(team?.averageResponseHours);
  const res = record ? metricValue(record.resolutionHours) : metricValue(team?.resolutionHours);
  const sla = record ? metricValue(record.slaPercent) : metricValue(team?.slaPercent);
  const csat = record ? metricValue(record.csatPercent) : metricValue(team?.csatPercent);
  const teamOverview = options?.teamOverview ?? false;
  const qaCount = teamOverview
    ? options?.qaTeamReviewCount ?? 0
    : options?.agentId != null
      ? options.qaCount
      : record?.scorecard?.qaEvaluationCount ?? scorecard?.qaEvaluationCount ?? 0;
  const qaTeamAgentCount = options?.qaTeamAgentCount ?? 0;
  const qa = teamOverview ? qaTeam : options?.agentId != null ? qaAgent : record ? qaAgent : qaTeam;

  const toneFor = (summaryId: (typeof SUMMARY_SCORECARD_IDS)[number], value: number | null, direction: "lte" | "gte") => {
    const goal = configuredTargetValue(scoringConfig, summaryId);
    return compareTone(value, goal, direction);
  };

  const metrics = [
    {
      id: "frt",
      shortLabel: "First response",
      value: formatKpiDuration(frt),
      target: summaryTargetLabel(scoringConfig, "frt"),
      tone: toneFor("frt", frt, "lte"),
    },
    {
      id: "avgResponse",
      shortLabel: "Avg response",
      value:
        teamOverview && art == null
          ? options?.timingSource === "export_approx" || !options?.kpiPdfApplied
            ? "No data"
            : "Not recorded"
          : formatKpiDuration(art),
      target: summaryTargetLabel(scoringConfig, "avgResponse"),
      tone: teamOverview && art == null ? "neutral" : toneFor("avgResponse", art, "lte"),
    },
    {
      id: "resolution",
      shortLabel: "Resolution",
      value: formatKpiDuration(res),
      target: summaryTargetLabel(scoringConfig, "resolution"),
      tone: toneFor("resolution", res, "lte"),
    },
    {
      id: "sla",
      shortLabel: "SLA",
      value: sla == null ? "N/A" : `${formatNumber(sla, 1)}%`,
      target: summaryTargetLabel(scoringConfig, "sla"),
      tone: toneFor("sla", sla, "gte"),
    },
    {
      id: "csat",
      shortLabel: "CSAT",
      value: csatDisplayLabel(record, team, csat),
      target: summaryTargetLabel(scoringConfig, "csat"),
      tone: toneFor("csat", csat, "gte"),
    },
    {
      id: "qa",
      shortLabel: "QA",
      value:
        qaCount === 0 && (record != null || options?.agentId != null || teamOverview)
          ? "No QA"
          : qa == null
            ? "N/A"
            : `${formatNumber(qa, 1)}/100`,
      target: summaryTargetLabel(scoringConfig, "qa"),
      tone: toneFor("qa", qa, "gte"),
    },
  ] satisfies Omit<SummaryMetric, "weightPercentLabel" | "footerNote">[];

  return metrics.map((item) => {
    const scoreId = SUMMARY_TO_SCORECARD[item.id as (typeof SUMMARY_SCORECARD_IDS)[number]];
    const scored = scorecard?.metrics.find((m) => m.id === scoreId);
    const weight = summaryMetricWeight(scoringConfig, item.id as (typeof SUMMARY_SCORECARD_IDS)[number]);
    const weightPercentLabel = scoringConfig.scoringConfigured ? `${weight}%` : "—";
    let footerNote: string | null = null;
    if (teamOverview && item.id === "qa" && qaTeamAgentCount > 0) {
      footerNote = `${qaTeamAgentCount} evaluated agents · ${qaCount} reviews`;
    } else if (!teamOverview && item.id === "qa" && qaCount > 0) {
      footerNote = `${qaCount} review${qaCount === 1 ? "" : "s"}`;
    } else if (!teamOverview && scored?.points != null) {
      footerNote = `Earned ${scored.pointsDisplay} of ${scored.weight}`;
    }
    return { ...item, weightPercentLabel, footerNote };
  });
}

function emptyKpiMetric(): Metric {
  return { value: null, freshdeskValue: null, source: "manual", provenance: "user" };
}

const TIMING_SUMMARY_IDS = TIMING_SUMMARY_METRIC_IDS;

function summaryMetricField(
  metricId: string,
  team: TeamSummary | null,
  record: RecordRow | null,
): Metric | null | undefined {
  if (record) {
    switch (metricId) {
      case "frt":
        return record.firstResponseHours;
      case "avgResponse":
        return record.averageResponseHours;
      case "resolution":
        return record.resolutionHours;
      case "sla":
        return record.slaPercent;
      case "csat":
        return record.csatPercent;
      default:
        return null;
    }
  }
  if (!team) return null;
  switch (metricId) {
    case "frt":
      return team.firstResponseHours;
    case "avgResponse":
      return team.averageResponseHours;
    case "resolution":
      return team.resolutionHours;
    case "sla":
      return team.slaPercent;
    case "csat":
      return team.csatPercent;
    default:
      return null;
  }
}

function resolveSummaryTilePill(
  metricId: string,
  ctx: KpiTimingDisplayContext,
  options: {
    kpiPdfApplied?: boolean;
    teamArtSource?: "pdf" | "manual";
    metric?: Metric | null | undefined;
  },
): KpiSummaryTilePill | null {
  if (kpiMetricShowsApproxBadge(metricId, ctx)) {
    return {
      kind: "approx",
      tooltip: kpiMetricApproxTooltipText(metricId, ctx),
      periodType: ctx.periodType,
      timingApproxUpdatedAt: ctx.timingApproxUpdatedAt,
      timingExportDelayed: ctx.timingExportDelayed,
    };
  }
  if (metricId === "avgResponse" && options.teamArtSource === "manual") {
    return { kind: "manual" };
  }
  if (
    options.kpiPdfApplied &&
    options.metric?.source === "admin" &&
    (TIMING_SUMMARY_IDS.has(metricId) || metricId === "sla")
  ) {
    return { kind: "pdf" };
  }
  return null;
}

function buildKpiDisplayRows(agents: AgentDirectoryEntry[], records: RecordRow[]): KpiDisplayRow[] {
  const byAgent = new Map(records.map((row) => [row.agentId, row]));
  return agents.map((agent) => {
    const rec = byAgent.get(agent.id);
    if (rec) return { ...rec, agentName: agent.name, hasKpiData: true };
    return {
      id: `missing-kpi-${agent.id}`,
      agentId: agent.id,
      agentName: agent.name,
      weekStart: "",
      hasKpiData: false,
      ticketsHandled: emptyKpiMetric(),
      firstResponseHours: emptyKpiMetric(),
      averageResponseHours: emptyKpiMetric(),
      resolutionHours: emptyKpiMetric(),
      csatPercent: emptyKpiMetric(),
      dsatPercent: emptyKpiMetric(),
      slaPercent: emptyKpiMetric(),
      csatPositiveCount: emptyKpiMetric(),
      csatNegativeCount: emptyKpiMetric(),
      csatNeutralCount: emptyKpiMetric(),
      reopened: emptyKpiMetric(),
      coachingHours: emptyKpiMetric(),
      scheduleAdherencePercent: emptyKpiMetric(),
      notes: "",
    };
  });
}

function totalChats(records: RecordRow[]) {
  return records.reduce((sum, row) => sum + (row.ticketsHandled.value ?? 0), 0);
}

function TeamArtSourceTag({ source }: { source?: "pdf" | "manual" }) {
  if (source === "manual") {
    return (
      <span className="rounded-full border border-violet-500/35 bg-violet-500/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-violet-950 dark:text-violet-100">
        Manual
      </span>
    );
  }
  if (source === "pdf") {
    return (
      <span className="rounded-full border border-sky-500/35 bg-sky-500/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-sky-950 dark:text-sky-100">
        PDF
      </span>
    );
  }
  return null;
}

function TeamArtControl({
  periodType,
  periodKey,
  periodLabel,
  record,
  timingMetricsAvailable,
  kpiPdfApplied,
  canAdminOverride,
  onNavigatePeriod,
  kpiQueryKey,
}: {
  periodType: "weekly" | "monthly";
  periodKey: string;
  periodLabel: string;
  record: WeeklyTeamArtRecord | null | undefined;
  timingMetricsAvailable: boolean;
  kpiPdfApplied?: boolean;
  canAdminOverride: boolean;
  onNavigatePeriod?: (key: string) => void;
  kpiQueryKey: readonly ["kpi", "weekly" | "monthly", string, string];
}) {
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const [targetPeriod, setTargetPeriod] = useState(periodKey);
  const [hours, setHours] = useState("");
  const durationRef = useRef<DurationComponents | null>(null);

  const hasTeamArt = record != null && record.averageResponseHours > 0;
  const showMissingFromPdf = Boolean(kpiPdfApplied) && timingMetricsAvailable && !hasTeamArt;

  const periodArtQuery = useQuery({
    queryKey: ["kpi-weekly-team-art", targetPeriod],
    queryFn: () =>
      api<{ record: WeeklyTeamArtRecord | null }>(
        `/api/kpi/weekly-team-art?week=${encodeURIComponent(targetPeriod)}`,
      ).then((r) => r.record),
    enabled: open,
    staleTime: 0,
  });

  const savedHoursForTarget = periodArtQuery.data
    ? String(periodArtQuery.data.averageResponseHours)
    : "";

  useEffect(() => {
    setTargetPeriod(periodKey);
  }, [open, periodKey]);

  useEffect(() => {
    if (!open || periodArtQuery.isFetching) return;
    if (periodArtQuery.data) {
      setHours(String(periodArtQuery.data.averageResponseHours));
      durationRef.current = periodArtQuery.data.duration;
    } else {
      setHours("");
      durationRef.current = null;
    }
  }, [open, targetPeriod, periodArtQuery.data, periodArtQuery.isFetching]);

  const save = useMutation({
    mutationFn: () => {
      const duration = durationRef.current;
      if (!duration) {
        throw new Error("Enter team average response time from Freshdesk.");
      }
      const validation = validateDurationComponents(duration);
      if (validation) throw new Error(validation);
      const numericHours = durationComponentsToHours(duration);
      if (!Number.isFinite(numericHours) || numericHours <= 0) {
        throw new Error("Enter team average response time from Freshdesk.");
      }
      return api("/api/kpi/weekly-team-art", {
        method: "PUT",
        body: JSON.stringify({ weekStart: targetPeriod, duration }),
      });
    },
    onSuccess: () => {
      const savedLabel =
        periodType === "weekly" ? formatWeek(targetPeriod) : formatMonth(targetPeriod.slice(0, 7));
      toast.success(
        periodArtQuery.data ? `Team ART updated for ${savedLabel}` : `Team ART saved for ${savedLabel}`,
      );
      setOpen(false);
      if (targetPeriod !== periodKey) onNavigatePeriod?.(targetPeriod);
      void client.invalidateQueries({ queryKey: ["kpi"] });
      void client.invalidateQueries({ queryKey: ["kpi-weekly-team-art"] });
      void client.invalidateQueries({ queryKey: ["management-overview"] });
    },
    onError: (error) => toast.error(error.message),
  });

  const clearOverride = useMutation({
    mutationFn: (weekStart: string) =>
      api<{ ok: boolean; record: WeeklyTeamArtRecord }>(
        `/api/kpi/weekly-team-art?week=${encodeURIComponent(weekStart)}`,
        { method: "DELETE" },
      ),
    onSuccess: async (_data, weekStart) => {
      toast.success(
        periodType === "weekly"
          ? `Manual team ART removed for ${formatWeek(weekStart)}`
          : `Manual team ART removed for ${formatMonth(weekStart.slice(0, 7))}`,
      );
      setOpen(false);
      client.setQueryData<KpiPayload>([...kpiQueryKey], (prev) => {
        if (!prev) return prev;
        const teamSummary = prev.teamSummary
          ? {
              ...prev.teamSummary,
              averageResponseHours: prev.teamSummary.averageResponseHours
                ? { ...prev.teamSummary.averageResponseHours, value: null }
                : prev.teamSummary.averageResponseHours,
            }
          : prev.teamSummary;
        return { ...prev, weeklyTeamArt: null, teamSummary };
      });
      await client.refetchQueries({ queryKey: [...kpiQueryKey] });
      void client.invalidateQueries({ queryKey: ["kpi-weekly-team-art"] });
      void client.invalidateQueries({ queryKey: ["management-overview"] });
    },
    onError: (error) => toast.error(error.message),
  });

  const parsedHours = Number(hours);
  const dirty =
    savedHoursForTarget === ""
      ? Number.isFinite(parsedHours) && parsedHours > 0
      : Number.isFinite(parsedHours) && Math.abs(parsedHours - Number(savedHoursForTarget)) > 1e-9;

  if (!hasTeamArt && !showMissingFromPdf) return null;

  const periodSelect =
    periodType === "weekly" ? (
      <Select value={targetPeriod} onValueChange={setTargetPeriod} disabled={!canAdminOverride}>
        <SelectTrigger className="h-9 w-full bg-card" aria-label="Reporting week for team ART">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {[...recentWeeks(16)].reverse().map((item) => (
            <SelectItem key={item} value={item}>
              {formatWeek(item)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    ) : (
      <Input className="h-9 bg-card" value={periodLabel} readOnly disabled aria-readonly />
    );

  return (
    <>
      <span className="inline-flex h-9 max-w-full flex-wrap items-center gap-2 rounded-full border border-border/60 bg-card px-3 text-xs shadow-sm">
        {hasTeamArt ? (
          <>
            <span className="font-medium tabular-nums">
              Team ART · {formatDurationHours(record!.averageResponseHours)}
            </span>
            {record!.source === "manual" ? (
              <span className="font-medium text-violet-950 dark:text-violet-100">
                Manual
                {record!.pdfReferenceHours != null && record!.pdfReferenceHours > 0
                  ? ` · PDF says ${formatDurationHours(record!.pdfReferenceHours)}`
                  : ""}
              </span>
            ) : (
              <TeamArtSourceTag source={record!.source} />
            )}
            {canAdminOverride ? (
              <>
                <button
                  type="button"
                  className="font-medium text-primary underline-offset-2 hover:underline"
                  onClick={() => setOpen(true)}
                >
                  Edit
                </button>
                {record!.source === "manual" ? (
                  <button
                    type="button"
                    className="font-medium text-destructive underline-offset-2 hover:underline"
                    onClick={() => clearOverride.mutate(periodKey)}
                    disabled={clearOverride.isPending}
                  >
                    Clear
                  </button>
                ) : null}
              </>
            ) : null}
          </>
        ) : (
          <>
            <span className="font-medium text-amber-950 dark:text-amber-100">Team ART missing from PDF</span>
            {canAdminOverride ? (
              <button
                type="button"
                className="font-medium text-primary underline-offset-2 hover:underline"
                onClick={() => setOpen(true)}
              >
                Enter manually
              </button>
            ) : null}
          </>
        )}
      </span>
      {canAdminOverride ? (
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent className={cn("sm:max-w-md", HUB_MODAL_CLASS)}>
            <DialogHeader>
              <DialogTitle>Override team ART</DialogTitle>
            </DialogHeader>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Admin override replaces PDF team ART for this period. Use the Team ART tile from Freshdesk when the PDF did
              not parse correctly.
            </p>
            <div className="space-y-1.5">
              <Label className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                {periodType === "weekly" ? "Reporting week" : "Reporting month"}
              </Label>
              {periodSelect}
            </div>
            <div>
              <Label className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Team ART</Label>
              {open && !periodArtQuery.isFetching ? (
                <KpiDurationField
                  key={targetPeriod}
                  variant="inline"
                  label="Team average response time"
                  value={hours}
                  onChange={setHours}
                  onDurationChange={(parts) => {
                    durationRef.current = parts;
                  }}
                />
              ) : periodArtQuery.isFetching ? (
                <p className="mt-2 text-xs text-muted-foreground">Loading saved value…</p>
              ) : null}
            </div>
            <DialogFooter className="flex flex-row flex-wrap justify-between gap-2 sm:justify-between">
              {periodArtQuery.data?.source === "manual" ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 text-destructive hover:text-destructive"
                  disabled={clearOverride.isPending || save.isPending}
                  onClick={() => clearOverride.mutate(targetPeriod)}
                >
                  Remove manual override
                </Button>
              ) : (
                <span />
              )}
              <Button
                type="button"
                size="sm"
                className="h-8"
                disabled={save.isPending || clearOverride.isPending || !dirty || !Number.isFinite(parsedHours) || parsedHours <= 0}
                onClick={() => save.mutate()}
              >
                Save override
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}
    </>
  );
}

export function KpiPage() {
  const { can, canMutate, effective } = useAuth();
  const [searchParams] = useSearchParams();
  const teamView = can("kpi.view_team");
  const ownKpiView = can("kpi.view_own");
  const canViewTeamAggregate = teamView || ownKpiView;
  const showAgentFilter = teamView || ownKpiView;
  const [periodType, setPeriodType] = useState<"weekly" | "monthly">("weekly");
  const [week, setWeek] = useState(() => currentWeekStart());
  const [month, setMonth] = useState(monthKey());
  const [agentFilter, setAgentFilter] = useState("all");

  useEffect(() => {
    const pt = searchParams.get("periodType");
    const weekParam = searchParams.get("week");
    const monthParam = searchParams.get("month");
    const agentParam = searchParams.get("agentId");
    if (pt === "monthly" && monthParam && /^\d{4}-\d{2}$/.test(monthParam)) {
      setPeriodType("monthly");
      setMonth(monthParam);
    } else if (weekParam && /^\d{4}-\d{2}-\d{2}$/.test(weekParam)) {
      setPeriodType("weekly");
      setWeek(weekParam);
    }
    if (agentParam && showAgentFilter) {
      setAgentFilter(agentParam);
    }
  }, [searchParams, showAgentFilter]);
  const [drawerRow, setDrawerRow] = useState<KpiLeaderboardRow | null>(null);
  const [dataGridOpen, setDataGridOpen] = useState(false);
  const [dataGridImport, setDataGridImport] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [breakdownRequest, setBreakdownRequest] = useState<KpiBreakdownRequest | null>(null);
  const [breakdownOpen, setBreakdownOpen] = useState(false);

  const openMetricBreakdown = (metricId: string, agentId?: string) => {
    const useTeam = canViewTeamAggregate && agentId == null;
    setBreakdownRequest({
      periodType,
      week,
      month,
      scope: useTeam ? "team" : "agent",
      metric: metricId,
      agentId: useTeam ? undefined : agentId ?? (agentFilter !== "all" ? agentFilter : query.data?.records[0]?.agentId),
    });
    setBreakdownOpen(true);
  };

  const openAddKpi = () => {
    setDataGridImport(false);
    setDataGridOpen(true);
  };

  const query = useQuery({
    queryKey: ["kpi", periodType, week, month],
    queryFn: () => {
      const params = new URLSearchParams({ periodType });
      if (periodType === "monthly") params.set("month", month);
      else params.set("week", week);
      return api<KpiPayload>(`/api/kpi?${params.toString()}`);
    },
    staleTime: STALE.operational,
  });

  const periodSynced = Boolean(
    query.data && kpiPayloadMatchesSelection(query.data, periodType, week, month),
  );
  const showPeriodLoading = !periodSynced && (query.isLoading || query.isFetching);
  const kpiRefreshing = periodSynced && query.isFetching;

  const selectedRecord = useMemo(() => {
    if (!query.data || !periodSynced) return null;
    if (agentFilter === "all") return null;
    return query.data.records.find((row) => row.agentId === agentFilter) ?? null;
  }, [agentFilter, periodSynced, query.data]);

  const activeScorecard = useMemo(() => {
    if (!query.data || !periodSynced) return null;
    if (selectedRecord?.scorecard) return selectedRecord.scorecard;
    if (agentFilter !== "all") return query.data.scorecardsByAgent?.[agentFilter] ?? null;
    return null;
  }, [agentFilter, periodSynced, query.data, selectedRecord]);

  const summaryMetrics = useMemo(() => {
    if (!query.data || !periodSynced) return [];
    const useTeam = canViewTeamAggregate;
    const focusedAgentId = agentFilter !== "all" ? agentFilter : selectedRecord?.agentId ?? null;
    const qaAgent = focusedAgentId ? query.data.qaByAgent[focusedAgentId] ?? null : null;
    const qaCount = focusedAgentId ? query.data.qaByAgentCounts?.[focusedAgentId] ?? 0 : 0;
    const all = buildSummaryMetrics(
      query.data.scoringConfig,
      useTeam ? query.data.teamSummary : null,
      useTeam ? query.data.qaTeamAverage : null,
      useTeam ? null : selectedRecord,
      useTeam ? null : qaAgent,
      useTeam ? null : activeScorecard,
      {
        agentId: useTeam ? null : focusedAgentId,
        qaCount: useTeam ? 0 : qaCount,
        teamOverview: useTeam,
        qaTeamReviewCount: query.data.qaReviewCount ?? 0,
        qaTeamAgentCount: query.data.qaTeamAgentCount ?? 0,
        timingSource: query.data.timingSource,
        kpiPdfApplied: query.data.kpiPdfApplied,
      },
    );
    if (query.data.timingMetricsAvailable !== false) return all;
    const hasRecordedTeamArt =
      query.data.weeklyTeamArt != null && query.data.weeklyTeamArt.averageResponseHours > 0;
    return all.filter((m) => {
      if (m.id === "avgResponse" && hasRecordedTeamArt) return true;
      return !TIMING_SUMMARY_METRIC_IDS.has(m.id);
    });
  }, [activeScorecard, agentFilter, canViewTeamAggregate, periodSynced, query.data, selectedRecord]);

  const workloadLabel = useMemo(() => {
    if (!query.data || !periodSynced) return null;
    const chats =
      agentFilter === "all"
        ? query.data.teamSummary?.ticketsHandled ?? totalChats(query.data.records)
        : selectedRecord?.ticketsHandled.value;
    if (chats == null) return null;
    return `${formatNumber(chats, 0)} chats`;
  }, [agentFilter, periodSynced, query.data, selectedRecord]);

  const agents = useMemo(() => (periodSynced ? query.data?.agents ?? [] : []), [periodSynced, query.data]);

  const selectedDisplayRow = useMemo(() => {
    if (!query.data || !periodSynced || agentFilter === "all") return null;
    const row = buildKpiDisplayRows(agents, query.data.records).find((item) => item.agentId === agentFilter);
    if (!row) return null;
    const scorecard = row.scorecard ?? query.data.scorecardsByAgent?.[agentFilter];
    return scorecard ? { ...row, scorecard } : row;
  }, [agentFilter, agents, periodSynced, query.data]);

  const displayRows = useMemo(() => {
    if (!query.data || !periodSynced || !teamView) return [];
    const rows = buildKpiDisplayRows(agents, query.data.records).map((row) => ({
      ...row,
      scorecard: row.scorecard ?? query.data.scorecardsByAgent?.[row.agentId],
    }));
    if (agentFilter === "all") return rows;
    return rows.filter((row) => row.agentId === agentFilter);
  }, [agentFilter, agents, periodSynced, query.data, teamView]);

  const drawerRank = useMemo(() => {
    if (!drawerRow) return null;
    const sorted = [...displayRows].sort(
      (a, b) => (b.scorecard?.compositeScore ?? -1) - (a.scorecard?.compositeScore ?? -1),
    );
    const idx = sorted.findIndex((r) => r.agentId === drawerRow.agentId);
    return idx >= 0 ? idx + 1 : null;
  }, [displayRows, drawerRow]);

  const sparkWeeks = useMemo(
    () =>
      periodType === "weekly"
        ? Array.from({ length: 8 }, (_, i) => addDays(week, -7 * (7 - i)))
        : [],
    [periodType, week],
  );

  type KpiPeriodPayload = {
    teamSummary: TeamSummary | null;
    records: RecordRow[];
    scorecardsByAgent?: Record<string, KpiScorecard>;
  };

  const sparkQueries = useQueries({
    queries: sparkWeeks.map((w) => ({
      queryKey: ["kpi", "spark", w, agentFilter],
      queryFn: () => {
        const params = new URLSearchParams({ periodType: "weekly", week: w });
        return api<KpiPeriodPayload>(`/api/kpi?${params.toString()}`);
      },
      staleTime: STALE.catalog,
      enabled: periodSynced && periodType === "weekly" && Boolean(query.data),
    })),
  });

  const sparkByMetric = useMemo(() => {
    const out: Record<string, number[]> = {};
    const ids = ["frt", "avgResponse", "resolution", "sla", "csat", "qa"] as const;
    for (const id of ids) out[id] = [];
    for (const q of sparkQueries) {
      const data = q.data;
      if (!data) continue;
      const record = agentFilter !== "all" ? data.records.find((r) => r.agentId === agentFilter) : null;
      const team = data.teamSummary;
      const push = (id: (typeof ids)[number], value: number | null) => {
        out[id]!.push(value != null && Number.isFinite(value) ? value : Number.NaN);
      };
      if (agentFilter === "all") {
        push("frt", team?.firstResponseHours?.value ?? null);
        push("avgResponse", team?.averageResponseHours?.value ?? null);
        push("resolution", team?.resolutionHours?.value ?? null);
        push("sla", team?.slaPercent?.value ?? null);
        push("csat", team?.csatPercent?.value ?? null);
        push("qa", null);
      } else if (record) {
        push("frt", record.firstResponseHours?.value ?? null);
        push("avgResponse", record.averageResponseHours?.value ?? null);
        push("resolution", record.resolutionHours?.value ?? null);
        push("sla", record.slaPercent?.value ?? null);
        push("csat", record.csatPercent?.value ?? null);
        const sc = data.scorecardsByAgent?.[agentFilter];
        const qaMetric = sc?.metrics.find((m) => m.id === "qa");
        const qaPts = qaMetric?.points;
        push("qa", qaPts != null ? qaPts : null);
      } else {
        for (const id of ids) push(id, null);
      }
    }
    return out;
  }, [agentFilter, sparkQueries]);

  const sparkDeltaByMetric = useMemo(() => {
    const delta: Record<string, number | null> = {};
    for (const [id, series] of Object.entries(sparkByMetric)) {
      if (series.length < 2) {
        delta[id] = null;
        continue;
      }
      const curRaw = series[series.length - 1]!;
      const prevRaw = series[series.length - 2]!;
      const cur = Number.isFinite(curRaw) ? curRaw : null;
      const prev = Number.isFinite(prevRaw) ? prevRaw : null;
      const requirePositive = id === "frt" || id === "avgResponse" || id === "resolution";
      delta[id] = kpiWeekOverWeekPercentDelta(cur, prev, requirePositive ? { requirePositiveActuals: true } : undefined);
    }
    return delta;
  }, [sparkByMetric]);

  const showAgentKpiEmpty =
    showAgentFilter &&
    agentFilter !== "all" &&
    periodSynced &&
    query.data != null &&
    !query.data.records.some((row) => row.agentId === agentFilter) &&
    (query.data.qaByAgentCounts?.[agentFilter] ?? 0) === 0;

  const filterRow = (
    <div className="flex flex-nowrap items-center gap-2 overflow-x-auto pb-0.5">
      <KpiPeriodControl
        periodType={periodType}
        onPeriodTypeChange={setPeriodType}
        week={week}
        onWeekChange={setWeek}
        month={month}
        onMonthChange={setMonth}
      />
      {showAgentFilter ? (
        <Select value={agentFilter} onValueChange={setAgentFilter}>
          <SelectTrigger className="h-9 w-[10rem] bg-card" aria-label="Agent filter">
            <SelectValue placeholder="All agents" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All agents</SelectItem>
            {agents.map((agent) => (
              <SelectItem key={agent.id} value={agent.id}>{agent.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : null}
      {canViewTeamAggregate && periodSynced && query.data ? (
        <TeamArtControl
          periodType={periodType}
          periodKey={periodType === "weekly" ? week : query.data.periodStart ?? `${month}-01`}
          periodLabel={periodType === "weekly" ? formatWeek(week) : formatMonth(month)}
          record={query.data.weeklyTeamArt}
          timingMetricsAvailable={query.data.timingMetricsAvailable !== false}
          kpiPdfApplied={query.data.kpiPdfApplied}
          canAdminOverride={effective?.roleKey === "admin"}
          onNavigatePeriod={periodType === "weekly" ? setWeek : undefined}
          kpiQueryKey={["kpi", periodType, week, month]}
        />
      ) : null}
      {query.data && isKpiOverallApprox(kpiApproxContext(query.data)) ? (
        <KpiTimingApproxBadge
          periodType={periodType}
          timingApproxUpdatedAt={query.data.timingApproxUpdatedAt}
          timingExportDelayed={query.data.timingExportDelayed}
          tooltipOverride={kpiMetricApproxTooltipText("overall", {
            ...kpiApproxContext(query.data),
            periodType,
          })}
          size="sm"
        />
      ) : query.data?.partial ? (
        <span className="rounded-full bg-sky-500/15 px-2 py-0.5 text-[11px] font-medium text-sky-800 dark:text-sky-200">
          Live
        </span>
      ) : null}
    </div>
  );

  const headerActions = (
    <div className="flex flex-wrap items-center gap-2">
      {canMutate("kpi.edit") ? (
        <div className="flex">
          <Button size="sm" className="h-9 gap-1.5 rounded-r-none" onClick={() => { setDataGridImport(false); setDataGridOpen(true); }}>
            <Plus className="size-4" />
            Add data
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm" className="h-9 rounded-l-none border-l border-primary-foreground/20 px-2">
                <ChevronDown className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => { setDataGridImport(false); setDataGridOpen(true); }}>Add / edit KPI data</DropdownMenuItem>
              <DropdownMenuItem onClick={() => setImportOpen(true)}>Import Freshdesk PDF</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      ) : null}
      {canMutate("kpi.manage_goals") ? (
        <HubIconButton label="Settings" size="icon-lg" className="h-9 w-9" onClick={() => setSettingsOpen(true)}>
          <Settings className="size-4" />
        </HubIconButton>
      ) : null}
      {can("kpi.view_team") ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <HubIconButton label="More actions" size="icon-lg" className="h-9 w-9" variant="outline">
              <MoreHorizontal className="size-4" />
            </HubIconButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem
              disabled={periodType === "monthly"}
              onClick={() => {
                if (periodType === "monthly") return;
                download(`/api/kpi/export?week=${week}`, `kpi-${week}.csv`).catch((error) => toast.error(error.message));
              }}
            >
              Export CSV (weekly)
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
    </div>
  );

  return (
    <div className="space-y-4">
      <PageHeader title="KPI Performance" className="mb-2 gap-2" action={headerActions} />
      {filterRow}

      {showPeriodLoading ? <LoadingBlock label="Loading KPI data…" /> : null}
      {query.isError ? <ErrorBlock message={query.error.message} /> : null}

      {query.data && periodSynced ? (
        <DataRefreshShell refreshing={kpiRefreshing} label="Updating KPI data…" banner bannerLabel="Refreshing KPI data — please wait…">
        <>
          {query.data.timingMetricsAvailable === false ? (
            <KpiTimingPendingCard message={query.data.timingPendingMessage} />
          ) : null}

          <div className="grid auto-rows-fr grid-cols-2 items-stretch gap-2.5 md:grid-cols-3 xl:grid-cols-6">
            {summaryMetrics.map((metric) => {
              const approxCtx = kpiApproxContext(query.data);
              const useTeam = canViewTeamAggregate && agentFilter === "all";
              const metricField = summaryMetricField(
                metric.id,
                useTeam ? query.data.teamSummary : null,
                useTeam ? null : selectedRecord,
              );
              const pill = resolveSummaryTilePill(metric.id, approxCtx, {
                kpiPdfApplied: query.data.kpiPdfApplied,
                teamArtSource: metric.id === "avgResponse" ? query.data.weeklyTeamArt?.source : undefined,
                metric: metricField,
              });
              const delta = sparkDeltaByMetric[metric.id];
              const deltaLabel = periodType === "weekly" ? formatKpiWeekDeltaPill(delta) : null;
              const deltaPill =
                deltaLabel != null ? (
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-[10px] font-medium tabular-nums",
                      delta != null && delta >= 0
                        ? "bg-emerald-500/15 text-emerald-800 dark:text-emerald-200"
                        : delta != null
                          ? "bg-rose-500/15 text-rose-800 dark:text-rose-200"
                          : "bg-muted text-muted-foreground",
                    )}
                  >
                    {deltaLabel}
                  </span>
                ) : (
                  <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                    —
                  </span>
                );
              const progress =
                metric.tone === "success" ? 1 : metric.tone === "warning" ? 0.65 : metric.tone === "critical" ? 0.35 : 0;
              const slaSummaryValue =
                metric.id === "sla"
                  ? (() => {
                      const slaNum = useTeam
                        ? metricValue(query.data.teamSummary?.slaPercent)
                        : selectedRecord
                          ? metricValue(selectedRecord.slaPercent)
                          : metricValue(query.data.teamSummary?.slaPercent);
                      const tickets = useTeam
                        ? (query.data.teamSummary?.ticketsHandled ??
                          totalChats(query.data.records))
                        : selectedRecord?.ticketsHandled.value ?? null;
                      if (slaNum != null) return metric.value;
                      return (
                        <KpiSlaValue
                          value={null}
                          emptyReason={kpiSlaEmptyReason({
                            slaPendingWeekly: Boolean(query.data.teamScorecard?.compositeRenormalizedWithoutSla),
                            ticketsHandled: tickets,
                          })}
                        />
                      );
                    })()
                  : metric.value;
              return (
                <KpiSummaryTile
                  key={metric.id}
                  shortLabel={metric.shortLabel}
                  weightLabel={metric.weightPercentLabel}
                  value={slaSummaryValue}
                  target={metric.target}
                  tone={summaryToneToStat(metric.tone)}
                  progress={progress}
                  pill={pill}
                  deltaPill={deltaPill}
                  footerNote={metric.footerNote}
                  onClick={() => openMetricBreakdown(metric.id)}
                />
              );
            })}
          </div>

          {query.data.scoringConfig && !query.data.scoringConfig.scoringConfigured && !(canViewTeamAggregate && agentFilter === "all") ? (
            <p className="rounded-md border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-xs text-amber-900 dark:text-amber-100">
              KPI scoring not configured — an admin must set all six targets and weights.
            </p>
          ) : null}

          {teamView ? (
            <>
              {showAgentKpiEmpty ? (
                <div className="space-y-3">
                  <Empty
                    title="No KPI data for this period"
                    body={
                      periodType === "monthly"
                        ? "Monthly KPI has not been entered for this agent yet."
                        : "Weekly KPI has not been entered for this agent yet."
                    }
                  />
                  {canMutate("kpi.edit") ? (
                    <Button size="sm" onClick={() => openAddKpi()}>Add KPI data</Button>
                  ) : null}
                </div>
              ) : (
                <KpiLeaderboard
                  rows={displayRows}
                  qaByAgent={query.data.qaByAgent}
                  scoringConfig={query.data.scoringConfig}
                  workloadLabel={workloadLabel}
                  teamCompositeScore={query.data.teamScorecard?.compositeScore ?? null}
                  teamKpiTarget={query.data.teamKpiTarget ?? null}
                  teamCompositeApprox={isKpiOverallApprox(kpiApproxContext(query.data))}
                  teamCompositeSlaPending={Boolean(query.data.teamScorecard?.compositeRenormalizedWithoutSla)}
                  timingMetricsAvailable={query.data.timingMetricsAvailable}
                  timingApprox={isKpiOverallApprox(kpiApproxContext(query.data))}
                  timingApproxUpdatedAt={query.data.timingApproxUpdatedAt}
                  timingExportDelayed={query.data.timingExportDelayed}
                  overallApproxTooltip={kpiMetricApproxTooltipText("overall", kpiApproxContext(query.data))}
                  periodType={periodType}
                  onRowClick={(row) => setDrawerRow(row)}
                />
              )}
            </>
          ) : ownKpiView && agentFilter !== "all" ? (
            showAgentKpiEmpty ? (
              <Empty
                title="No KPI data for this period"
                body={
                  agentFilter === effective?.id
                    ? periodType === "monthly"
                      ? "Monthly KPI has not been entered for you yet."
                      : "Weekly KPI has not been entered for you yet."
                    : periodType === "monthly"
                      ? "Monthly KPI has not been entered for this agent yet."
                      : "Weekly KPI has not been entered for this agent yet."
                }
              />
            ) : (
              <OwnPerformanceSection
                row={selectedDisplayRow ?? undefined}
                scoringConfig={query.data.scoringConfig}
                qa={query.data.qaByAgent[agentFilter]}
                timingMetricsAvailable={query.data.timingMetricsAvailable}
                timingPendingMessage={query.data.timingPendingMessage}
                timingSource={query.data.timingSource}
                timingApproxUpdatedAt={query.data.timingApproxUpdatedAt}
                timingExportDelayed={query.data.timingExportDelayed}
                slaApproxFromWeeklyPdfs={query.data.slaApproxFromWeeklyPdfs}
                weeklySlaApproxTooltip={query.data.weeklySlaApproxTooltip}
                periodType={periodType}
                title={
                  agentFilter === effective?.id
                    ? "Your performance"
                    : `${agents.find((agent) => agent.id === agentFilter)?.name ?? "Agent"} performance`
                }
              />
            )
          ) : null}
        </>
        </DataRefreshShell>
      ) : null}

      <KpiDataGridDialog
        open={dataGridOpen}
        onOpenChange={setDataGridOpen}
        periodType={periodType}
        week={week}
        month={month}
        agents={agents}
        initialImport={dataGridImport}
      />
      <KpiAgentDrawer
        row={drawerRow}
        rank={query.data?.timingMetricsAvailable === false ? null : drawerRank}
        qaScore={drawerRow ? query.data?.qaByAgent[drawerRow.agentId] ?? null : null}
        timingMetricsAvailable={query.data?.timingMetricsAvailable}
        timingPendingMessage={query.data?.timingPendingMessage}
        timingApprox={query.data ? isKpiOverallApprox(kpiApproxContext(query.data)) : false}
        timingApproxUpdatedAt={query.data?.timingApproxUpdatedAt}
        timingExportDelayed={query.data?.timingExportDelayed}
        overallApproxTooltip={
          query.data ? kpiMetricApproxTooltipText("overall", kpiApproxContext(query.data)) : null
        }
        slaApproxFromWeeklyPdfs={query.data?.slaApproxFromWeeklyPdfs}
        weeklySlaApproxTooltip={query.data?.weeklySlaApproxTooltip}
        periodType={periodType}
        open={Boolean(drawerRow)}
        onOpenChange={(o) => !o && setDrawerRow(null)}
      />
      {settingsOpen ? (
        <KpiSettingsDialog onClose={() => setSettingsOpen(false)} debugWeekStart={periodType === "weekly" ? week : undefined} />
      ) : null}
      <KpiBreakdownDialog
        request={breakdownRequest}
        open={breakdownOpen}
        onOpenChange={(next) => {
          setBreakdownOpen(next);
          if (!next) setBreakdownRequest(null);
        }}
      />
      <KpiFreshdeskImportDialog open={importOpen} onOpenChange={setImportOpen} agents={agents} />
    </div>
  );
}

function OwnPerformanceSection({
  row,
  scoringConfig,
  qa,
  title,
  timingMetricsAvailable,
  timingPendingMessage,
  timingSource,
  timingApproxUpdatedAt,
  timingExportDelayed,
  slaApproxFromWeeklyPdfs,
  weeklySlaApproxTooltip,
  periodType,
}: {
  row?: KpiDisplayRow;
  scoringConfig: KpiScoringConfig;
  qa?: number;
  title: string;
  timingMetricsAvailable?: boolean;
  timingPendingMessage?: string | null;
  timingSource?: KpiPayload["timingSource"];
  timingApproxUpdatedAt?: string | null;
  timingExportDelayed?: boolean;
  slaApproxFromWeeklyPdfs?: boolean;
  weeklySlaApproxTooltip?: string | null;
  periodType: "weekly" | "monthly";
}) {
  if (!row) {
    return <p className="text-sm text-muted-foreground">No KPI data for this period yet.</p>;
  }
  return (
    <section className="space-y-3">
      <SectionHeader title={title} />
      {timingMetricsAvailable === false ? <KpiTimingPendingCard message={timingPendingMessage} /> : null}
      <AgentBreakdown
        row={row}
        scoringConfig={scoringConfig}
        qaScore={qa ?? null}
        timingMetricsAvailable={timingMetricsAvailable}
        timingApprox={isKpiOverallApprox({
          timingSource,
          timingApproxUpdatedAt,
          timingExportDelayed,
          periodType,
          slaApproxFromWeeklyPdfs,
          weeklySlaApproxTooltip,
        })}
        timingApproxUpdatedAt={timingApproxUpdatedAt}
        timingExportDelayed={timingExportDelayed}
        overallApproxTooltip={kpiMetricApproxTooltipText("overall", {
          timingSource,
          timingApproxUpdatedAt,
          timingExportDelayed,
          periodType,
          slaApproxFromWeeklyPdfs,
          weeklySlaApproxTooltip,
        })}
        slaApprox={kpiMetricShowsApproxBadge("sla", {
          timingSource,
          slaApproxFromWeeklyPdfs,
          weeklySlaApproxTooltip,
          periodType,
        })}
        slaApproxTooltip={kpiMetricApproxTooltipText("sla", {
          timingSource,
          slaApproxFromWeeklyPdfs,
          weeklySlaApproxTooltip,
          periodType,
        })}
        periodType={periodType}
        className="rounded-lg border border-border/60 bg-card px-3 py-3 shadow-[var(--shadow-card)]"
      />
    </section>
  );
}

function AgentBreakdown({
  row,
  scoringConfig,
  qaScore,
  timingMetricsAvailable = true,
  timingApprox = false,
  timingApproxUpdatedAt,
  timingExportDelayed = false,
  overallApproxTooltip,
  slaApprox = false,
  slaApproxTooltip,
  periodType = "weekly",
  canAddKpi,
  onAddKpi,
  className,
}: {
  row: KpiDisplayRow;
  scoringConfig: KpiScoringConfig;
  qaScore: number | null;
  timingMetricsAvailable?: boolean;
  timingApprox?: boolean;
  timingApproxUpdatedAt?: string | null;
  timingExportDelayed?: boolean;
  overallApproxTooltip?: string | null;
  slaApprox?: boolean;
  slaApproxTooltip?: string | null;
  periodType?: "weekly" | "monthly";
  canAddKpi?: boolean;
  onAddKpi?: () => void;
  className?: string;
}) {
  const showTiming = timingMetricsAvailable !== false;
  if (!row.hasKpiData) {
    return (
      <div className={className}>
        <p className="text-sm text-muted-foreground">No KPI metrics entered for this period.</p>
        {canAddKpi && onAddKpi ? (
          <Button size="sm" className="mt-2" onClick={onAddKpi}>Add KPI data</Button>
        ) : null}
      </div>
    );
  }
  const scoredCsat = row.scorecard?.metrics.find((m) => m.id === "csat");
  const csatLabel =
    scoredCsat?.actualLabel === "No survey responses" ||
    (row.zeroSurveyResponses && row.csatInputMode === "survey_counts")
      ? "No survey responses"
      : scoredCsat?.actual != null
        ? `${formatNumber(scoredCsat.actual, 1)}%`
        : row.csatPercent.value == null
          ? "N/A"
          : `${formatNumber(row.csatPercent.value, 1)}%`;
  const scoreById = new Map(row.scorecard?.metrics.map((m) => [m.id, m]) ?? []);
  const targetShort = (summaryId: (typeof SUMMARY_SCORECARD_IDS)[number]) => {
    const label = summaryTargetLabel(scoringConfig, summaryId);
    return label.replace(/^Target /, "");
  };
  const metrics = [
    ...(showTiming
      ? [
          { id: "frt", label: "First Response Time", value: formatDurationHours(row.firstResponseHours.value), target: targetShort("frt") },
          { id: "art", label: "Average Response Time", value: formatDurationHours(row.averageResponseHours?.value), target: targetShort("avgResponse") },
          { id: "resolution", label: "Resolution Time", value: formatDurationHours(row.resolutionHours.value), target: targetShort("resolution") },
        ]
      : []),
    { id: "sla", label: "SLA", value: row.slaPercent.value == null ? "N/A" : `${formatNumber(row.slaPercent.value, 1)}%`, target: targetShort("sla") },
    { id: "csat", label: "CSAT", value: csatLabel, target: targetShort("csat") },
    {
      id: "qa",
      label: "QA",
      value: qaScore == null ? "N/A" : `${formatNumber(qaScore, 1)}/100`,
      target: targetShort("qa"),
    },
  ];

  const surveyLine =
    row.csatInputMode === "survey_counts"
      ? `Positive ${formatNumber(row.csatPositiveCount?.value ?? 0, 0)} · Negative ${formatNumber(row.csatNegativeCount?.value ?? 0, 0)} · Neutral ${formatNumber(row.csatNeutralCount?.value ?? 0, 0)}`
      : row.legacyPercentOnly
        ? "Historical CSAT stored as percentage only"
        : null;

  const cards: MetricBreakdownCardItem[] = metrics.map((item) => {
    const scored = scoreById.get(item.id);
    const labelNode =
      item.id === "sla" && slaApprox ? (
        <span className="inline-flex flex-wrap items-center gap-1">
          {item.label}
          <KpiTimingApproxBadge periodType={periodType} tooltipOverride={slaApproxTooltip} size="sm" />
        </span>
      ) : (
        item.label
      );
    return {
      id: item.id,
      label: labelNode,
      value: item.value,
      targetLabel: item.target,
      weight: scored?.weight ?? (scoringConfig.scoringConfigured ? summaryMetricWeight(scoringConfig, SCORECARD_TO_SUMMARY[item.id] ?? "frt") : undefined),
      pointsDisplay: scored?.points != null ? scored.pointsDisplay : null,
      tone: scored?.points != null ? earnedPointsTone(scored.points, scored.weight) : "neutral",
    };
  });

  return (
    <div className={className}>
      <p className="text-xs font-semibold text-foreground">Metric breakdown</p>
      {surveyLine ? <p className="mt-1 text-[11px] text-muted-foreground">{surveyLine}</p> : null}
      <MetricBreakdownCardGrid items={cards} className="mt-2" />
      {showTiming && row.scorecard?.compositeScore != null ? (
        <p className="mt-3 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          Overall KPI: <span className="font-medium text-foreground">{row.scorecard.compositeDisplay}</span>
          {timingApprox ? (
            <KpiTimingApproxBadge
              periodType={periodType}
              timingApproxUpdatedAt={timingApproxUpdatedAt}
              timingExportDelayed={timingExportDelayed}
              tooltipOverride={overallApproxTooltip}
              size="sm"
            />
          ) : null}
        </p>
      ) : null}
    </div>
  );
}

type KpiReportingConfig = {
  launchDateIst: string | null;
};

/** Strip % and commas; reject empty/invalid so JSON never sends null from NaN. */
function parseKpiSettingsNumber(raw: string, label: string): number {
  const cleaned = raw.trim().replace(/%/g, "").replace(/,/g, "");
  if (!cleaned) throw new Error(`${label} is required.`);
  const n = Number(cleaned);
  if (!Number.isFinite(n)) throw new Error(`${label} must be a number (do not include “%”).`);
  return n;
}

function formatIstDateLabel(dateKey: string) {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

function scoringFormSnapshot(config: KpiScoringConfig) {
  const t = config.targets;
  return JSON.stringify({
    frt: t.firstResponseHours != null ? String(t.firstResponseHours) : "",
    art: t.averageResponseHours != null ? String(t.averageResponseHours) : "",
    resolution: t.resolutionHours != null ? String(t.resolutionHours) : "",
    csat: t.csatPercent != null ? String(t.csatPercent) : "",
    sla: t.slaPercent != null ? String(t.slaPercent) : "",
    qa: t.qaPercent != null ? String(t.qaPercent) : "",
    wFrt: String(config.weights.firstResponseHours),
    wArt: String(config.weights.averageResponseHours),
    wRes: String(config.weights.resolutionHours),
    wSla: String(config.weights.slaPercent),
    wCsat: String(config.weights.csatPercent),
    wQa: String(config.weights.qaPercent),
  });
}

function applyScoringConfigToForm(config: KpiScoringConfig, setters: {
  setFrt: (v: string) => void;
  setArt: (v: string) => void;
  setResolution: (v: string) => void;
  setCsat: (v: string) => void;
  setSla: (v: string) => void;
  setQa: (v: string) => void;
  setWFrt: (v: string) => void;
  setWArt: (v: string) => void;
  setWRes: (v: string) => void;
  setWSla: (v: string) => void;
  setWCsat: (v: string) => void;
  setWQa: (v: string) => void;
}) {
  const t = config.targets;
  setters.setFrt(t.firstResponseHours != null ? String(t.firstResponseHours) : "");
  setters.setArt(t.averageResponseHours != null ? String(t.averageResponseHours) : "");
  setters.setResolution(t.resolutionHours != null ? String(t.resolutionHours) : "");
  setters.setCsat(t.csatPercent != null ? String(t.csatPercent) : "");
  setters.setSla(t.slaPercent != null ? String(t.slaPercent) : "");
  setters.setQa(t.qaPercent != null ? String(t.qaPercent) : "");
  setters.setWFrt(String(config.weights.firstResponseHours));
  setters.setWArt(String(config.weights.averageResponseHours));
  setters.setWRes(String(config.weights.resolutionHours));
  setters.setWSla(String(config.weights.slaPercent));
  setters.setWCsat(String(config.weights.csatPercent));
  setters.setWQa(String(config.weights.qaPercent));
}

function KpiDurationTargetField({
  label,
  hoursValue,
  onHoursChange,
  unit: fixedUnit,
}: {
  label: string;
  hoursValue: string;
  onHoursChange: (hours: string) => void;
  unit?: "hours" | "minutes";
}) {
  const hoursNum = Number(hoursValue);
  const [unit, setUnit] = useState<"hours" | "minutes">(fixedUnit ?? "hours");

  useEffect(() => {
    if (fixedUnit) {
      setUnit(fixedUnit);
      return;
    }
    if (hoursValue !== "" && Number.isFinite(hoursNum) && hoursNum > 0 && hoursNum < 1) {
      setUnit("minutes");
    }
  }, [hoursValue, hoursNum, fixedUnit]);

  const displayValue =
    unit === "minutes"
      ? hoursValue === "" || !Number.isFinite(hoursNum)
        ? ""
        : String(Math.round(hoursNum * 60 * 1000) / 1000)
      : hoursValue;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <Label>{label}</Label>
        {fixedUnit ? (
          <span className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">{fixedUnit}</span>
        ) : (
          <div className="inline-flex shrink-0 rounded-md border border-border bg-muted/30 p-0.5 text-[10px] font-medium">
            <button
              type="button"
              className={cn("rounded px-2 py-0.5", unit === "hours" && "bg-background shadow-sm")}
              onClick={() => setUnit("hours")}
            >
              Hours
            </button>
            <button
              type="button"
              className={cn("rounded px-2 py-0.5", unit === "minutes" && "bg-background shadow-sm")}
              onClick={() => setUnit("minutes")}
            >
              Minutes
            </button>
          </div>
        )}
      </div>
      <Input
        inputMode="decimal"
        value={displayValue}
        onChange={(e) => {
          const raw = e.target.value;
          if (unit === "minutes") {
            if (raw === "") onHoursChange("");
            else {
              const minutes = Number(raw);
              if (!Number.isFinite(minutes)) return;
              onHoursChange(String(minutes / 60));
            }
          } else {
            onHoursChange(raw);
          }
        }}
      />
      {fixedUnit === "minutes" && hoursValue !== "" && Number.isFinite(hoursNum) ? (
        <p className="text-[10px] tabular-nums text-muted-foreground">Stored as {hoursNum} h for scoring</p>
      ) : null}
    </div>
  );
}

type KpiTimingParityEntry = {
  agentId: string | null;
  agentName: string;
  approxFrtHours: number | null;
  pdfFrtHours: number | null;
  approxResolutionHours: number | null;
  pdfResolutionHours: number | null;
  approxArtHours: number | null;
  pdfArtHours: number | null;
};

function KpiExportHealthPanel() {
  const client = useQueryClient();
  const { can, readOnly } = useAuth();
  const canManage = can("support_analytics.import") && !readOnly;
  const healthQuery = useQuery({
    queryKey: ["kpi-export-health"],
    queryFn: () =>
      api<{
        exports: SaExportJob[];
        lastSuccessfulFinishedAt: string | null;
        exportDelayed: boolean;
      }>("/api/kpi/export-health"),
    refetchInterval: (query) => {
      const rows = (query.state.data as { exports?: SaExportJob[] } | undefined)?.exports ?? [];
      return rows.some(isExportJobActive) ? 12_000 : false;
    },
  });
  const recoverAll = useMutation({
    mutationFn: () =>
      api<{ results: Array<{ id: string; freshdeskJobId: string; outcome: string }> }>(
        "/api/kpi/export-health/recover-all",
        { method: "POST" },
      ),
    onSuccess: (res) => {
      const ok = res.results.filter((r) => r.outcome === "recovered").length;
      toast.success(`Recovered ${ok} export(s) from Freshdesk.`);
      void client.invalidateQueries({ queryKey: ["kpi-export-health"] });
      void client.invalidateQueries({ queryKey: ["support-analytics", "exports"] });
      void client.invalidateQueries({ queryKey: ["kpi"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });
  const rerun = useMutation({
    mutationFn: () =>
      api<{ skipped?: boolean; job?: SaExportJob; reason?: string }>("/api/kpi/export-health/rerun", {
        method: "POST",
      }),
    onSuccess: (res) => {
      if (res.skipped) toast.message("Export already in progress — live sync will finish the import.");
      else toast.success("Export job created (finishes on Freshdesk + live sync poll).");
      void client.invalidateQueries({ queryKey: ["kpi-export-health"] });
      void client.invalidateQueries({ queryKey: ["support-analytics", "exports"] });
      void client.invalidateQueries({ queryKey: ["kpi"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  if (healthQuery.isLoading) return <LoadingBlock />;
  const jobs = healthQuery.data?.exports ?? [];
  const activeJob = jobs.find(isExportJobActive) ?? null;

  return (
    <div className="space-y-2 border-t border-border/60 pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold text-foreground">Export health</p>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={recoverAll.isPending || rerun.isPending}
            onClick={() => recoverAll.mutate()}
          >
            Recover all eligible
          </Button>
          <Button type="button" size="sm" variant="outline" disabled={rerun.isPending} onClick={() => rerun.mutate()}>
            Re-run export now
          </Button>
        </div>
      </div>
      <p className="text-[11px] text-muted-foreground">
        Daily Freshdesk account export (≈06:00 IST). Last success:{" "}
        {healthQuery.data?.lastSuccessfulFinishedAt ? formatWhen(healthQuery.data.lastSuccessfulFinishedAt) : "never"}
        {healthQuery.data?.exportDelayed ? " · delayed" : ""}
      </p>
      <ImportRequestsTable
        jobs={jobs.slice(0, 14)}
        activeJob={activeJob}
        canManage={canManage}
        onRetryFailed={async (id) => {
          try {
            await recoverFailedExportJob(id);
            toast.success("Export recover started.");
            void client.invalidateQueries({ queryKey: ["kpi-export-health"] });
            void client.invalidateQueries({ queryKey: ["support-analytics", "exports"] });
          } catch (e) {
            toast.error(e instanceof Error ? e.message : "Retry failed");
          }
        }}
        showEmpty
      />
    </div>
  );
}

function KpiTimingParityPanel() {
  const parityQuery = useQuery({
    queryKey: ["kpi-timing-parity"],
    queryFn: () =>
      api<{
        logs: Array<{
          weekStart: string;
          periodStart: string;
          periodEnd: string;
          entries: KpiTimingParityEntry[];
          teamGapFlagged?: boolean;
        }>;
      }>("/api/kpi/timing-parity?limit=8"),
  });
  const log = parityQuery.data?.logs[0];
  if (parityQuery.isLoading) return <LoadingBlock />;
  if (parityQuery.isError) {
    return <p className="text-xs text-muted-foreground">Timing parity log unavailable.</p>;
  }
  if (!log?.entries?.length) {
    return (
      <div className="rounded-lg border border-dashed border-border/70 px-3 py-2 text-xs text-muted-foreground">
        No closed-week parity snapshots yet. A row is stored when an official weekly KPI PDF is applied.
      </div>
    );
  }
  const fmt = (h: number | null) => (h == null ? "—" : formatDurationHours(h));
  const delta = (a: number | null, b: number | null) =>
    a != null && b != null ? `${(a - b >= 0 ? "+" : "")}${formatDurationHours(a - b)}` : "—";
  return (
    <div className="space-y-2 border-t border-border/60 pt-4">
      <p className="text-xs font-semibold text-foreground">Export vs PDF timing parity</p>
      <p className="text-[11px] text-muted-foreground">
        Latest closed week with PDF: {formatWeek(log.weekStart)}. Δ = approx − PDF (hours).
        {log.teamGapFlagged ? (
          <span className="ml-1 font-medium text-amber-800 dark:text-amber-200">
            Team timing gap &gt;10% on at least one metric.
          </span>
        ) : null}
      </p>
      <div className="max-h-48 overflow-auto rounded-md border border-border/60">
        <table className="w-full text-[11px]">
          <thead className="sticky top-0 bg-muted/80 text-left text-muted-foreground">
            <tr>
              <th className="px-2 py-1.5 font-medium">Agent</th>
              <th className="px-2 py-1.5 font-medium text-right">FRT Δ</th>
              <th className="px-2 py-1.5 font-medium text-right">ART Δ</th>
              <th className="px-2 py-1.5 font-medium text-right">Res. Δ</th>
            </tr>
          </thead>
          <tbody>
            {log.entries.map((e) => (
              <tr key={e.agentId ?? "team"} className="border-t border-border/40">
                <td className="px-2 py-1 font-medium">{e.agentName}</td>
                <td className="px-2 py-1 text-right tabular-nums" title={`${fmt(e.approxFrtHours)} vs ${fmt(e.pdfFrtHours)}`}>
                  {delta(e.approxFrtHours, e.pdfFrtHours)}
                </td>
                <td className="px-2 py-1 text-right tabular-nums" title={`${fmt(e.approxArtHours)} vs ${fmt(e.pdfArtHours)}`}>
                  {delta(e.approxArtHours, e.pdfArtHours)}
                </td>
                <td className="px-2 py-1 text-right tabular-nums" title={`${fmt(e.approxResolutionHours)} vs ${fmt(e.pdfResolutionHours)}`}>
                  {delta(e.approxResolutionHours, e.pdfResolutionHours)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const KPI_TARGET_LABELS: Record<string, string> = {
  firstResponseHours: "FRT (minutes)",
  averageResponseHours: "ART (minutes)",
  resolutionHours: "Resolution (hours)",
  slaPercent: "SLA (%)",
  csatPercent: "CSAT (%)",
  qaPercent: "QA (%)",
};

function KpiSettingsDialog({
  onClose,
  debugWeekStart,
}: {
  onClose: () => void;
  debugWeekStart?: string;
}) {
  const client = useQueryClient();
  const goalsQuery = useQuery({
    queryKey: ["kpi-goals"],
    queryFn: () =>
      api<{
        goals: KpiGoals;
        scoringConfig: KpiScoringConfig;
        activeConfig: KpiScoringConfig;
        scheduledConfig: KpiScoringConfig | null;
        nextScheduleEffectiveFrom: string;
      }>("/api/kpi/goals"),
  });
  const [historyTabOpen, setHistoryTabOpen] = useState(false);
  const versionsQuery = useQuery({
    queryKey: ["kpi-config-versions"],
    queryFn: () =>
      api<{ versions: KpiConfigVersionRow[]; nextScheduleEffectiveFrom: string }>("/api/kpi/config/versions"),
    enabled: historyTabOpen,
  });
  const reportingQuery = useQuery({
    queryKey: ["kpi-reporting"],
    queryFn: () => api<{ reporting: KpiReportingConfig }>("/api/kpi/reporting"),
  });
  const [reportingLaunchDate, setReportingLaunchDate] = useState("");
  const [frt, setFrt] = useState("");
  const [art, setArt] = useState("");
  const [resolution, setResolution] = useState("");
  const [csat, setCsat] = useState("");
  const [sla, setSla] = useState("");
  const [qa, setQa] = useState("");
  const [wFrt, setWFrt] = useState("10");
  const [wArt, setWArt] = useState("10");
  const [wRes, setWRes] = useState("15");
  const [wSla, setWSla] = useState("15");
  const [wCsat, setWCsat] = useState("25");
  const [wQa, setWQa] = useState("25");
  const [settingsTab, setSettingsTab] = useState("scoring");
  const [reportingBaseline, setReportingBaseline] = useState({ launch: "" });
  const [scoringBaseline, setScoringBaseline] = useState("");
  const [changeReason, setChangeReason] = useState("");
  const [expandedVersionId, setExpandedVersionId] = useState<string | null>(null);
  const [effectiveTimingOpen, setEffectiveTimingOpen] = useState(false);

  const weightTotal = useMemo(() => {
    const parts = [wFrt, wArt, wRes, wSla, wCsat, wQa].map((v) => Number(v));
    if (parts.some((n) => Number.isNaN(n))) return null;
    return parts.reduce((sum, n) => sum + n, 0);
  }, [wArt, wCsat, wFrt, wQa, wRes, wSla]);

  const reportingDirty =
    reportingLaunchDate !== reportingBaseline.launch;
  const scoringSnapshot = JSON.stringify({ frt, art, resolution, csat, sla, qa, wFrt, wArt, wRes, wSla, wCsat, wQa });
  const scoringDirty = scoringBaseline !== "" && scoringSnapshot !== scoringBaseline;

  function requestClose() {
    if (reportingDirty || scoringDirty) {
      if (!window.confirm("Discard unsaved changes?")) return;
    }
    onClose();
  }

  useEffect(() => {
    const data = goalsQuery.data;
    if (!data) return;
    const editConfig = data.scheduledConfig ?? data.activeConfig;
    applyScoringConfigToForm(editConfig, {
      setFrt,
      setArt,
      setResolution,
      setCsat,
      setSla,
      setQa,
      setWFrt,
      setWArt,
      setWRes,
      setWSla,
      setWCsat,
      setWQa,
    });
    setScoringBaseline(scoringFormSnapshot(editConfig));
  }, [goalsQuery.data]);

  useEffect(() => {
    setHistoryTabOpen(settingsTab === "history");
  }, [settingsTab]);

  useEffect(() => {
    const reporting = reportingQuery.data?.reporting;
    if (!reporting) return;
    const launch = reporting.launchDateIst ?? "";
    setReportingLaunchDate(launch);
    setReportingBaseline({ launch });
  }, [reportingQuery.data]);

  const saveReporting = useMutation({
    mutationFn: () =>
      api<{ reporting: KpiReportingConfig }>("/api/kpi/reporting", {
        method: "PUT",
        body: JSON.stringify({
          launchDateIst: reportingLaunchDate.trim() || null,
        }),
      }),
    onSuccess: () => {
      toast.success("Daily DSAT launch date updated");
      setReportingBaseline({ launch: reportingLaunchDate });
      void client.invalidateQueries({ queryKey: ["kpi-reporting"] });
      void client.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: (error) => toast.error(error.message),
  });

  const cancelScheduled = useMutation({
    mutationFn: (cancelReason: string) =>
      api("/api/kpi/config/scheduled", {
        method: "DELETE",
        body: JSON.stringify({ cancelReason }),
      }),
    onSuccess: () => {
      toast.success("Scheduled configuration cancelled");
      void client.invalidateQueries({ queryKey: ["kpi-goals"] });
      void client.invalidateQueries({ queryKey: ["kpi-config-versions"] });
    },
    onError: (error) => toast.error(error.message),
  });

  const save = useMutation({
    mutationFn: (effectiveTiming: "next_month" | "current_month") => {
      const reason = changeReason.trim();
      if (reason.length < 3) throw new Error("Change reason is required (at least 3 characters).");
      const weights = {
        firstResponseHours: parseKpiSettingsNumber(wFrt, "FRT weight"),
        averageResponseHours: parseKpiSettingsNumber(wArt, "ART weight"),
        resolutionHours: parseKpiSettingsNumber(wRes, "Resolution weight"),
        slaPercent: parseKpiSettingsNumber(wSla, "SLA weight"),
        csatPercent: parseKpiSettingsNumber(wCsat, "CSAT weight"),
        qaPercent: parseKpiSettingsNumber(wQa, "QA weight"),
      };
      const total = Object.values(weights).reduce((sum, n) => sum + n, 0);
      if (total !== 100) throw new Error("Metric weights must total 100.");
      return api("/api/kpi/goals", {
        method: "PUT",
        body: JSON.stringify({
          targets: {
            firstResponseHours: parseKpiSettingsNumber(frt, "First response (hours)"),
            averageResponseHours: parseKpiSettingsNumber(art, "Average response (hours)"),
            resolutionHours: parseKpiSettingsNumber(resolution, "Resolution (hours)"),
            slaPercent: parseKpiSettingsNumber(sla, "SLA (%)"),
            csatPercent: parseKpiSettingsNumber(csat, "CSAT (%)"),
            qaPercent: parseKpiSettingsNumber(qa, "QA score (%)"),
          },
          weights,
          changeReason: reason,
          effectiveTiming,
        }),
      });
    },
    onSuccess: (_data, effectiveTiming) => {
      const hasActive = goalsQuery.data?.activeConfig?.scoringConfigured;
      toast.success(
        effectiveTiming === "current_month"
          ? "KPI targets and weights updated for the current month (scores recalculate on refresh)"
          : hasActive
            ? "KPI targets and weights scheduled for the next calendar month"
            : "KPI scoring configuration saved",
      );
      setEffectiveTimingOpen(false);
      setScoringBaseline(scoringSnapshot);
      setChangeReason("");
      void client.invalidateQueries({ queryKey: ["kpi"] });
      void client.invalidateQueries({ queryKey: ["kpi-goals"] });
      void client.invalidateQueries({ queryKey: ["kpi-config-versions"] });
      void client.invalidateQueries({ queryKey: ["management-overview"] });
      onClose();
    },
    onError: (error) => toast.error(error.message),
  });

  function trySaveScoring() {
    try {
      parseKpiSettingsNumber(frt, "First response (hours)");
      if (changeReason.trim().length < 3) {
        toast.error("Change reason is required (at least 3 characters).");
        return;
      }
      if (weightTotal !== 100) return;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Check all fields.");
      return;
    }
    if (goalsQuery.data?.activeConfig?.scoringConfigured) {
      setEffectiveTimingOpen(true);
      return;
    }
    save.mutate("current_month");
  }

  const activeConfig = goalsQuery.data?.activeConfig;
  const scheduledConfig = goalsQuery.data?.scheduledConfig;
  const nextEffective = goalsQuery.data?.nextScheduleEffectiveFrom ?? "";
  const schedulingActive = Boolean(activeConfig?.scoringConfigured);

  const weightSegments = [
    { label: "FRT", value: Number(wFrt), className: "bg-sky-500" },
    { label: "ART", value: Number(wArt), className: "bg-indigo-500" },
    { label: "Resolution", value: Number(wRes), className: "bg-violet-500" },
    { label: "SLA", value: Number(wSla), className: "bg-amber-500" },
    { label: "CSAT", value: Number(wCsat), className: "bg-emerald-500" },
    { label: "QA", value: Number(wQa), className: "bg-rose-500" },
  ];

  function weightStackBar() {
    const total = weightTotal ?? 0;
    return (
      <div className="space-y-1">
        <div className="flex h-2.5 overflow-hidden rounded-full bg-muted">
          {weightSegments.map((seg) =>
            Number.isFinite(seg.value) && total > 0 ? (
              <div
                key={seg.label}
                className={cn(seg.className, "h-full")}
                style={{ width: `${(seg.value / total) * 100}%` }}
                title={`${seg.label} ${seg.value}%`}
              />
            ) : null,
          )}
        </div>
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-muted-foreground">
          {weightSegments.map((seg) => (
            <span key={seg.label}>
              {seg.label} {seg.value || "—"}
            </span>
          ))}
        </div>
      </div>
    );
  }

  const scoringTable = (
    <div className="space-y-3">
      {weightStackBar()}
      <DataTableShell className="overflow-x-auto">
        <table className="w-full min-w-[40rem] text-sm">
          <thead className="border-b bg-muted/20 text-left text-xs text-muted-foreground">
            <tr>
              <th className="px-2 py-2 font-medium">Metric</th>
              <th className="px-2 py-2 font-medium">Target</th>
              <th className="px-2 py-2 font-medium">Direction</th>
              <th className="px-2 py-2 font-medium">Weight</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-t">
              <td className="px-2 py-2 font-medium">FRT</td>
              <td className="px-2 py-2"><KpiDurationTargetField label="First response (minutes)" hoursValue={frt} onHoursChange={setFrt} unit="minutes" /></td>
              <td className="px-2 py-2 text-xs text-muted-foreground">Lower is better</td>
              <td className="px-2 py-2"><Input inputMode="numeric" value={wFrt} onChange={(e) => setWFrt(e.target.value)} aria-label="FRT weight" /></td>
            </tr>
            <tr className="border-t">
              <td className="px-2 py-2 font-medium">ART</td>
              <td className="px-2 py-2"><KpiDurationTargetField label="Average response (minutes)" hoursValue={art} onHoursChange={setArt} unit="minutes" /></td>
              <td className="px-2 py-2 text-xs text-muted-foreground">Lower is better</td>
              <td className="px-2 py-2"><Input inputMode="numeric" value={wArt} onChange={(e) => setWArt(e.target.value)} aria-label="ART weight" /></td>
            </tr>
            <tr className="border-t">
              <td className="px-2 py-2 font-medium">Resolution</td>
              <td className="px-2 py-2"><KpiDurationTargetField label="Resolution (hours)" hoursValue={resolution} onHoursChange={setResolution} unit="hours" /></td>
              <td className="px-2 py-2 text-xs text-muted-foreground">Lower is better</td>
              <td className="px-2 py-2"><Input inputMode="numeric" value={wRes} onChange={(e) => setWRes(e.target.value)} aria-label="Resolution weight" /></td>
            </tr>
            <tr className="border-t">
              <td className="px-2 py-2 font-medium">SLA</td>
              <td className="px-2 py-2"><div className="space-y-1.5"><Label className="sr-only">SLA</Label><Input inputMode="decimal" value={sla} onChange={(e) => setSla(e.target.value)} /></div></td>
              <td className="px-2 py-2 text-xs text-muted-foreground">Higher is better</td>
              <td className="px-2 py-2"><Input inputMode="numeric" value={wSla} onChange={(e) => setWSla(e.target.value)} aria-label="SLA weight" /></td>
            </tr>
            <tr className="border-t">
              <td className="px-2 py-2 font-medium">CSAT</td>
              <td className="px-2 py-2"><div className="space-y-1.5"><Label className="sr-only">CSAT</Label><Input inputMode="decimal" value={csat} onChange={(e) => setCsat(e.target.value)} /></div></td>
              <td className="px-2 py-2 text-xs text-muted-foreground">Higher is better</td>
              <td className="px-2 py-2"><Input inputMode="numeric" value={wCsat} onChange={(e) => setWCsat(e.target.value)} aria-label="CSAT weight" /></td>
            </tr>
            <tr className="border-t">
              <td className="px-2 py-2 font-medium">QA</td>
              <td className="px-2 py-2"><div className="space-y-1.5"><Label className="sr-only">QA</Label><Input inputMode="decimal" value={qa} onChange={(e) => setQa(e.target.value)} /></div></td>
              <td className="px-2 py-2 text-xs text-muted-foreground">Higher is better</td>
              <td className="px-2 py-2"><Input inputMode="numeric" value={wQa} onChange={(e) => setWQa(e.target.value)} aria-label="QA weight" /></td>
            </tr>
          </tbody>
        </table>
      </DataTableShell>
      <p className={cn("text-sm tabular-nums", weightTotal === 100 ? "text-muted-foreground" : "font-medium text-destructive")}>
        Total weight: {weightTotal ?? "—"} / 100
      </p>
    </div>
  );

  const activeSummary = activeConfig?.scoringConfigured ? (
    <div className="rounded-md border border-border/60 bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
      <p className="font-medium text-foreground">
        Active now{activeConfig.configurationLabel ? `: ${activeConfig.configurationLabel}` : ""}
      </p>
      <p className="mt-1 tabular-nums">
        SLA {activeConfig.targets.slaPercent}% · QA {activeConfig.targets.qaPercent}% · weights total 100
      </p>
    </div>
  ) : null;

  const scheduledSummary = scheduledConfig ? (
    <div className="rounded-md border border-primary/30 bg-primary/5 px-3 py-2 text-xs">
      <p className="font-medium text-foreground">
        Scheduled{nextEffective ? ` for ${formatIstDateLabel(nextEffective)}` : ""}
        {scheduledConfig.configurationLabel ? ` · ${scheduledConfig.configurationLabel}` : ""}
      </p>
      <p className="mt-1 tabular-nums text-muted-foreground">
        SLA {scheduledConfig.targets.slaPercent}% · QA {scheduledConfig.targets.qaPercent}%
      </p>
      <Button
        type="button"
        variant="link"
        className="mt-1 h-auto p-0 text-xs"
        disabled={cancelScheduled.isPending}
        onClick={() => {
          const reason = window.prompt("Reason for cancelling the scheduled configuration?");
          if (!reason || reason.trim().length < 3) {
            if (reason !== null) toast.error("Cancellation reason is required.");
            return;
          }
          cancelScheduled.mutate(reason.trim());
        }}
      >
        Cancel scheduled change
      </Button>
    </div>
  ) : null;

  const changeReasonField = (
    <div className="space-y-1.5">
      <Label>Change reason</Label>
      <Textarea
        value={changeReason}
        onChange={(e) => setChangeReason(e.target.value)}
        placeholder="Why are these targets or weights changing?"
        rows={2}
      />
    </div>
  );

  function formatVersionTargetDisplay(key: string, value: number | null | undefined) {
    if (value == null) return "—";
    if (key === "firstResponseHours") return formatKpiTargetLine("frt", value, { prefix: "" }).trim();
    if (key === "averageResponseHours") return formatKpiTargetLine("avgResponse", value, { prefix: "" }).trim();
    if (key === "resolutionHours") return formatKpiTargetLine("resolution", value, { prefix: "" }).trim();
    if (key === "qaPercent") return `≥ ${value}/100`;
    return `≥ ${value}%`;
  }

  function renderVersionDetail(version: KpiConfigVersionRow, compareTo?: KpiConfigVersionRow | null) {
    const keys = Object.keys(KPI_TARGET_LABELS);
    return (
      <div className="mt-2 space-y-2 text-xs">
        <div className="grid gap-1 sm:grid-cols-2">
          {keys.map((key) => {
            const cur = version.targets[key];
            const prev = compareTo?.targets[key];
            const changed = compareTo && prev !== cur;
            return (
              <p key={key} className={cn(changed && "font-medium text-foreground")}>
                {KPI_TARGET_LABELS[key]}: {formatVersionTargetDisplay(key, cur)}
                {changed ? ` (was ${formatVersionTargetDisplay(key, prev)})` : ""}
              </p>
            );
          })}
        </div>
        <div className="grid gap-1 sm:grid-cols-2">
          {keys.map((key) => {
            const cur = version.weights[key];
            const prev = compareTo?.weights[key];
            const changed = compareTo && prev !== cur;
            return (
              <p key={`w-${key}`} className={cn("text-muted-foreground", changed && "font-medium text-foreground")}>
                Weight {KPI_TARGET_LABELS[key]}: {cur}
                {changed ? ` (was ${prev})` : ""}
              </p>
            );
          })}
        </div>
        {version.revisions.length > 0 ? (
          <div className="border-t border-border/40 pt-2">
            <p className="font-medium">Scheduled revisions</p>
            <ul className="mt-1 list-disc space-y-1 pl-4 text-muted-foreground">
              {version.revisions.map((r, i) => (
                <li key={i}>
                  {r.actorName} · {new Date(r.at).toLocaleString()} — {r.reason}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    );
  }

  const historyPanel = (
    <div className="space-y-3">
      {versionsQuery.isLoading ? <LoadingBlock /> : null}
      {versionsQuery.isError ? <ErrorBlock message={versionsQuery.error.message} /> : null}
      {versionsQuery.data ? (
        <div className="relative space-y-4 border-l-2 border-border/60 pl-4">
          {versionsQuery.data.versions
            .filter((v) => v.status !== "cancelled")
            .map((version, index, list) => {
              const previous = list[index + 1] ?? null;
              const expanded = expandedVersionId === version.id;
              return (
                <div key={version.id} className="relative">
                  <span className="absolute -left-[1.3rem] top-1.5 size-2.5 rounded-full border-2 border-background bg-primary" />
                  <div className="rounded-md border border-border/60 bg-card px-3 py-2">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-medium">
                          V{version.versionNumber} · {version.effectiveMonthLabel}
                          <span className="ml-2 text-xs font-normal capitalize text-muted-foreground">{version.status}</span>
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {version.createdByName} · {new Date(version.createdAt).toLocaleString()}
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">{version.changeReason}</p>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setExpandedVersionId((id) => (id === version.id ? null : version.id))}
                      >
                        {expanded ? "Hide diff" : "What changed"}
                      </Button>
                    </div>
                    {expanded ? renderVersionDetail(version, previous) : null}
                  </div>
                </div>
              );
            })}
        </div>
      ) : null}
    </div>
  );

  return (
    <Dialog open onOpenChange={(open) => !open && requestClose()}>
      <DialogContent className={cn(HUB_MODAL_CLASS, "flex max-h-[min(92svh,52rem)] flex-col gap-0 overflow-hidden p-0")}>
        <DialogHeader className="shrink-0 border-b border-border/60 px-5 py-4 text-left">
          <DialogTitle>KPI settings</DialogTitle>
          <p className="text-xs text-muted-foreground">Daily DSAT schedule, scoring targets, and metric weights.</p>
        </DialogHeader>
        {goalsQuery.isLoading || reportingQuery.isLoading ? (
          <div className="px-5 py-6"><LoadingBlock /></div>
        ) : null}
        {goalsQuery.isError ? <div className="px-5"><ErrorBlock message={goalsQuery.error.message} /></div> : null}
        {reportingQuery.isError ? <div className="px-5"><ErrorBlock message={reportingQuery.error.message} /></div> : null}
        {goalsQuery.data && reportingQuery.data ? (
          <Tabs value={settingsTab} onValueChange={setSettingsTab} className="flex min-h-0 flex-1 flex-col gap-0">
            <TabsList className="mx-5 mt-3 w-full flex-wrap justify-start sm:w-auto">
              <TabsTrigger value="reporting">Reporting</TabsTrigger>
              <TabsTrigger value="scoring">Targets & weights</TabsTrigger>
              <TabsTrigger value="history">Configuration history</TabsTrigger>
            </TabsList>
            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
              <TabsContent value="reporting" className="mt-0 space-y-3">
                <p className="text-xs text-muted-foreground">
                  Daily DSAT Deep Dive is handled by Senior Agents (Monday–Saturday IST). Set the launch date to start derived
                  dashboard tasks. Supervisors own weekly and monthly KPI reporting completion on the dashboard.
                </p>
                <div className="grid gap-3 sm:max-w-md">
                  <div className="space-y-1.5">
                    <Label>DSAT launch date (IST)</Label>
                    <IstDatePicker value={reportingLaunchDate} onChange={setReportingLaunchDate} aria-label="Reporting launch date" />
                  </div>
                </div>
                <KpiExportHealthPanel />
                <KpiReportingHistoricalPanel />
                {debugWeekStart ? <KpiWeekDebugPanel weekStart={debugWeekStart} /> : null}
                <KpiTimingParityPanel />
              </TabsContent>
              <TabsContent value="scoring" className="mt-0 space-y-3">
                <p className="text-xs text-muted-foreground">
                  Set targets and weights together. Weights must total 100 before you can save.
                </p>
                {activeSummary}
                {scheduledSummary}
                {scoringTable}
                {changeReasonField}
              </TabsContent>
              <TabsContent value="history" className="mt-0 space-y-3">
                <p className="text-xs text-muted-foreground">
                  Versions are immutable once active. Scheduled versions can be revised or cancelled before their effective date.
                </p>
                {historyPanel}
              </TabsContent>
            </div>
          </Tabs>
        ) : null}
        <DialogFooter className="!mx-0 !mb-0 shrink-0 rounded-b-xl border-t border-border bg-background px-5 py-4">
          <Button variant="outline" type="button" onClick={requestClose}>Cancel</Button>
          {settingsTab === "reporting" ? (
            <Button type="button" disabled={saveReporting.isPending || !reportingDirty} onClick={() => saveReporting.mutate()}>
              Save reporting configuration
            </Button>
          ) : settingsTab === "history" ? null : (
            <Button
              type="button"
              disabled={save.isPending || weightTotal !== 100 || changeReason.trim().length < 3}
              onClick={trySaveScoring}
            >
              {schedulingActive ? "Save scoring changes" : "Save scoring settings"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>

      <Dialog open={effectiveTimingOpen} onOpenChange={setEffectiveTimingOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>When should these targets apply?</DialogTitle>
            <p className="text-sm text-muted-foreground">
              Choose whether updated targets and weights recalculate KPI scores for the current calendar month (IST) or
              start from the next month only.
            </p>
          </DialogHeader>
          <DialogFooter className="flex-col gap-2 sm:flex-col sm:justify-stretch">
            <Button
              type="button"
              disabled={save.isPending}
              onClick={() => save.mutate("current_month")}
            >
              Apply to current month
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={save.isPending}
              onClick={() => save.mutate("next_month")}
            >
              Start from next month
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Dialog>
  );
}
