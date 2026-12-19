import { useQuery } from "@tanstack/react-query";
import { CallAnalyticsMakeCallButton } from "@/components/call-analytics-make-call-dialog";
import { DashboardNeedsAttentionSection } from "@/components/dashboard-needs-attention-section";
import { SectionHeader } from "@/components/design/page-header";
import { DashboardGreetingHero } from "@/components/dashboard-greeting-hero";
import { ErrorBlock, LoadingBlock } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { STALE } from "@/lib/query-client";
import { OperationsWorkspace, type WorkspacePayload } from "@/components/operations-workspace";
import { ModuleTasksBoard, type DashboardModuleGroup } from "@/components/module-tasks-board";
import { LatestSupportUpdatesSection, type SupportUpdateItem } from "@/components/support-updates-feed";
import { QaWorkflowSummaryCards } from "@/components/qa-workflow-summary-cards";
import { DashboardHandbookLink } from "@/components/dashboard-handbook-link";
import { canShowManualDialer } from "@/lib/manual-dial";
import { resolveManualDialBlockedReason } from "@/lib/manual-dial-blocked-reason";
import type { DialOptions } from "@/components/call-analytics-make-call-dialog";
import { DashboardMyDayCard } from "@/components/dashboard-my-day-card";
import { RoleHomeDashboard } from "@/components/home-dashboard/role-home-dashboard";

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
  roleHome?: { layout: string } | null;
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
    enabled: Boolean(effective?.id),
    staleTime: STALE.workspace,
    placeholderData: (prev) => prev,
  });

  const initialLoading = query.isPending && !query.data;
  const data = query.data;
  const retryDashboard = () => {
    void query.refetch();
  };
  const showMyDay =
    (effective?.roleKey === "agent" ||
      effective?.roleKey === "training_agent" ||
      effective?.roleKey === "senior_agent") &&
    can("agent_day.view_own");
  const roleHomeLayout = Boolean(data?.roleHome);
  const agentHomeLayout = Boolean(data && !data.workspace && !roleHomeLayout && showMyDay);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <DashboardHandbookLink />
      </div>
      {query.isError ?
        <div className="space-y-2">
          <ErrorBlock message={query.error instanceof Error ? query.error.message : "Could not load dashboard."} />
          <Button type="button" size="sm" variant="outline" onClick={retryDashboard}>
            Retry
          </Button>
        </div>
      : null}
      {initialLoading ? <LoadingBlock label="Loading dashboard…" /> : null}
      {!initialLoading && !data && !query.isError ?
        <div className="space-y-2">
          <ErrorBlock message="Dashboard data is unavailable." />
          <Button type="button" size="sm" variant="outline" onClick={retryDashboard}>
            Retry
          </Button>
        </div>
      : null}
      {data ? (
        <>
      {roleHomeLayout ?
        <RoleHomeDashboard
          displayName={effective?.name ?? "there"}
          layout={data.roleHome!.layout as "admin" | "supervisor" | "senior_agent"}
        />
      : data.workspace ?
        <OperationsWorkspace workspace={data.workspace} />
      : agentHomeLayout ?
        <>
          {effective?.name ?
            <DashboardGreetingHero
              displayName={effective.name}
              compact
              action={
                showMakeCallCard ?
                  <CallAnalyticsMakeCallButton dialBlockedReason={makeCallDialBlockedReason} variant="default" className="h-9" />
                : null
              }
            />
          : null}
          <DashboardMyDayCard />
          <QaWorkflowSummaryCards counters={data.qaWorkflowSummary} />
          {can("support_updates.view") && data.latestSupportUpdates && data.latestSupportUpdates.length > 0 ?
            <LatestSupportUpdatesSection items={data.latestSupportUpdates} />
          : null}
        </>
      : (
        <>
          {showMakeCallCard ?
            <section className="rounded-xl border border-border bg-card p-4 shadow-[var(--shadow-card)]">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm font-semibold text-foreground">Make a call</p>
                <CallAnalyticsMakeCallButton dialBlockedReason={makeCallDialBlockedReason} variant="default" className="h-9" />
              </div>
            </section>
          : null}
          {showMyDay ? <DashboardMyDayCard /> : null}
          {effective?.name ? <DashboardGreetingHero displayName={effective.name} /> : null}
          <DashboardNeedsAttentionSection items={data.attentionItems} />
          {(data.moduleTaskTotal ?? 0) > 0 && data.moduleTaskGroups ?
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
          : null}
          <QaWorkflowSummaryCards counters={data.qaWorkflowSummary} />
          {can("support_updates.view") && data.latestSupportUpdates && data.latestSupportUpdates.length > 0 ?
            <LatestSupportUpdatesSection items={data.latestSupportUpdates} />
          : null}
        </>
      )}
        </>
      ) : null}
    </div>
  );
}
