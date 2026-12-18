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
import { DashboardHandbookLink } from "@/components/dashboard-handbook-link";
import { DashboardAgentStatusControl } from "@/components/dashboard-agent-status";
import { canShowManualDialer } from "@/lib/manual-dial";
import { resolveManualDialBlockedReason } from "@/lib/manual-dial-blocked-reason";
import type { DialOptions } from "@/components/call-analytics-make-call-dialog";
import { DashboardMyDayCard } from "@/components/dashboard-my-day-card";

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

  const initialLoading = query.isPending && !query.data;
  const data = query.data;
  if (query.isError) return <ErrorBlock message={query.error.message} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <DashboardHandbookLink />
        <DashboardAgentStatusControl />
      </div>
      {initialLoading ? <LoadingBlock label="Loading dashboard…" /> : null}
      {!initialLoading && !data ? (
        <ErrorBlock message="Dashboard data is unavailable. Refresh the page or try again in a moment." />
      ) : null}
      {data ? (
        <>
      {showMakeCallCard ? <DashboardMakeCallCard dialBlockedReason={makeCallDialBlockedReason} /> : null}
      {data.workspace ? (
        <OperationsWorkspace workspace={data.workspace} />
      ) : (
        <>
          {effective?.name ? <DashboardGreetingHero displayName={effective.name} /> : null}

          {(effective?.roleKey === "agent" || effective?.roleKey === "training_agent") && can("agent_day.view_own") ? (
            <DashboardMyDayCard />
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
        </>
      ) : null}
    </div>
  );
}
