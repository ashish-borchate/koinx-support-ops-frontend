import { useQuery } from "@tanstack/react-query";
import { DashboardMakeCallCard } from "@/components/dashboard-make-call-card";
import { DashboardNeedsAttentionSection } from "@/components/dashboard-needs-attention-section";
import { SectionHeader } from "@/components/design/page-header";
import { DashboardGreetingHero } from "@/components/dashboard-greeting-hero";
import { ErrorBlock, LoadingBlock } from "@/components/bits";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { STALE } from "@/lib/query-client";
import { OperationsWorkspace, type WorkspacePayload } from "@/components/operations-workspace";
import { ModuleTasksBoard, type DashboardModuleGroup } from "@/components/module-tasks-board";
import { LatestSupportUpdatesSection, type SupportUpdateItem } from "@/components/support-updates-feed";
import { QaWorkflowSummaryCards } from "@/components/qa-workflow-summary-cards";
import { AgentWeekKpiStrip } from "@/components/agent-week-kpi-strip";
import { KpiTimingPendingCard } from "@/components/kpi/kpi-timing-pending-card";
import { DashboardHandbookLink } from "@/components/dashboard-handbook-link";
import type { Metric } from "@/lib/format";
import { canShowManualDialer } from "@/lib/manual-dial";
import { resolveManualDialBlockedReason } from "@/lib/manual-dial-blocked-reason";
import type { DialOptions } from "@/components/call-analytics-make-call-dialog";

type AttentionItem = {
  id: string;
  title: string;
  detail: string;
  href: string;
  sourceModule?: string;
  actionLabel?: string;
  priority?: string;
  acknowledgeGuideId?: string;
  hubDismissKey?: string;
};
type Dash = {
  roleName: string;
  attentionItems: AttentionItem[];
  moduleTaskGroups?: DashboardModuleGroup[];
  moduleTaskTotal?: number;
  workspace?: WorkspacePayload | null;
  kpiGoals?: {
    firstResponseHours: number;
    averageResponseHours: number;
    resolutionHours: number;
    csatPercent: number;
    slaPercent: number;
    qaPercent: number;
  };
  kpiTimingPendingMessage?: string | null;
  ownKpi: {
    label: string;
    timingMetricsAvailable?: boolean;
    ticketsHandled: Metric | null;
    csatPercent: Metric | null;
    slaPercent: Metric | null;
    firstResponseHours: Metric | null;
    averageResponseHours: Metric | null;
    resolutionHours: Metric | null;
    qaScore: number | null;
  } | null;
  latestSupportUpdates?: SupportUpdateItem[];
  qaWorkflowSummary?: { key: string; label: string; count: number; href: string }[] | null;
};

export function DashboardPage() {
  const { effective, can, readOnly } = useAuth();
  const hasCallAnalyticsAccess = can("call_analytics.view_own") || can("call_analytics.view_team");
  const mappedPhoneQ = useQuery({
    queryKey: ["call-analytics-mapped-phone"],
    queryFn: () => api<DialOptions>("/api/call-analytics/me/mapped-phone"),
    enabled: hasCallAnalyticsAccess && !readOnly,
    staleTime: STALE.operational,
  });
  const showMakeCallCard = canShowManualDialer({
    roleKey: effective?.roleKey,
    readOnly,
    hasCallAnalyticsAccess,
    hasMappedExotelPhone: Boolean(mappedPhoneQ.data?.agentPhone ?? mappedPhoneQ.data?.phone),
  });
  const makeCallDialBlockedReason = resolveManualDialBlockedReason({
    mappedPhone: mappedPhoneQ.data?.agentPhone ?? mappedPhoneQ.data?.phone ?? null,
    canClickToCall: mappedPhoneQ.data?.canClickToCall,
    readOnly,
  });
  const query = useQuery({
    queryKey: ["dashboard", effective?.id],
    queryFn: () => api<Dash>("/api/dashboard"),
    staleTime: STALE.workspace,
    placeholderData: (prev) => prev,
  });

  if (query.isPending && !query.data) return <LoadingBlock page />;
  if (query.isError) return <ErrorBlock message={query.error.message} />;
  const data = query.data;
  if (!data) {
    return (
      <ErrorBlock message="Dashboard data is unavailable. Refresh the page or try again in a moment." />
    );
  }

  return (
    <div className="space-y-6">
      <DashboardHandbookLink />
      {showMakeCallCard ? <DashboardMakeCallCard dialBlockedReason={makeCallDialBlockedReason} /> : null}
      {data.workspace ? (
        <OperationsWorkspace workspace={data.workspace} />
      ) : (
        <>
          {effective?.name ? <DashboardGreetingHero displayName={effective.name} /> : null}

          {data.ownKpi && data.kpiGoals ? (
            <section className="space-y-3">
              <SectionHeader title={`Your week · ${data.ownKpi.label}`} />
              {data.ownKpi.timingMetricsAvailable === false ? (
                <KpiTimingPendingCard message={data.kpiTimingPendingMessage} />
              ) : null}
              <AgentWeekKpiStrip
                ownKpi={data.ownKpi}
                goals={data.kpiGoals}
                timingMetricsAvailable={data.ownKpi.timingMetricsAvailable}
              />
            </section>
          ) : null}

          <DashboardNeedsAttentionSection items={data.attentionItems} />

          {(data.moduleTaskTotal ?? 0) > 0 && data.moduleTaskGroups ? (
            <section>
              <SectionHeader
                title="Your pending tasks"
                description="Track and manage your pending work across the Support Hub."
                action={
                  <span className="text-sm font-medium tabular-nums text-muted-foreground">{data.moduleTaskTotal} total</span>
                }
              />
              <ModuleTasksBoard groups={data.moduleTaskGroups} total={data.moduleTaskTotal ?? 0} />
            </section>
          ) : null}

          <QaWorkflowSummaryCards counters={data.qaWorkflowSummary} />

          {can("support_updates.view") && data.latestSupportUpdates && data.latestSupportUpdates.length > 0 ? (
            <LatestSupportUpdatesSection items={data.latestSupportUpdates} />
          ) : null}
        </>
      )}
    </div>
  );
}
