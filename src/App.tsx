import { Navigate, Outlet, Route, Routes, useParams, useSearchParams } from "react-router-dom";
import { lazy, Suspense, type ReactNode } from "react";
import { Shell } from "@/components/shell";
import { useAuth } from "@/lib/auth";
import { PeoplePage } from "@/pages/admin";
import { DashboardPage } from "@/pages/dashboard";
import { ProductGuidesRoutes } from "@/pages/product-guides";
import { FeatureImpactDetailPage, FeatureImpactFormPage, FeatureImpactsPage } from "@/pages/feature-impacts";
import { IntegrationStepsRoutes } from "@/pages/integration-steps";
import { ProductFeedbackRoutes } from "@/pages/product-feedback";
import { SupportedFilesRoutes } from "@/pages/supported-files";
import { NegativeReviewsRoutes, NrDailyDsatPage } from "@/pages/negative-reviews";
import { canAccessDailyDsat } from "@/lib/dsat-daily-access";
import { TokenMigrationRoutes } from "@/pages/token-migration";
import { KnowledgeBaseRoutes } from "@/pages/knowledge-base";
import { TrainingRoutes } from "@/pages/training";
import { PasswordPage, ProfilePage, ViewAsPage } from "@/pages/account";
import { LoginPage } from "@/pages/login";
import { AcceptInvitePage } from "@/pages/accept-invite";
import { ForgotPasswordPage } from "@/pages/forgot-password";
import { ResetPasswordPage } from "@/pages/reset-password";
import { PrivacyPolicyPage } from "@/pages/privacy";
import { QaDetailPage, QaFormPage, QaListPage } from "@/pages/qa";
import { QaMyScorecardPage } from "@/pages/qa-my-scorecard";
import { QaMyCasesQaPage } from "@/pages/qa-my-cases-qa";
import { QaSrAgentQaPage } from "@/pages/qa-sr-agent-qa";
import { QaSrAgentScorecardPage } from "@/pages/qa-sr-agent-scorecard";
import { QaRandomAuditsPage } from "@/pages/qa-random-audits";
import { QaChecklistWeightsPage } from "@/pages/qa-checklist-weights";
import { QaChecklistReferencePage } from "@/pages/qa-checklist-reference";
import { QaAppealDetailPage, QaAppealsPage } from "@/pages/qa-appeals";
import { CoachingPage } from "@/pages/coaching";
import { ManagementOverviewPage } from "@/pages/management-overview";
import { SupportAnalyticsPage } from "@/pages/support-analytics";
import { CallAnalyticsPage } from "@/pages/call-analytics";
import { SeniorAgentScorecardPage } from "@/pages/senior-agent-scorecard";
import { SeniorAgentScorecardSettingsPage } from "@/pages/senior-agent-scorecard-settings";
import { SupportUpdatesPage } from "@/pages/support-updates";
import { DeletedReportedIssuesPage, ReportedIssuesPage, ReportedIssueDetailPage } from "@/pages/reported-issues";
import { AgentCalendarPage } from "@/pages/agent-calendar";
import { AgentDayTeamPage } from "@/pages/agent-day-team";
import { AgentDayDetailPage } from "@/pages/agent-day-detail";
import { LegacyPerformanceRedirect, PerformanceCenterPage } from "@/pages/performance-center";
import { NotificationsPage } from "@/pages/notifications";
import { NotificationSettingsPage } from "@/pages/notification-settings";
import { SlackSettingsPage } from "@/pages/slack-settings";
import { ResponsibilitySettingsPage } from "@/pages/responsibility-settings";
import { PageUsageReportPage } from "@/pages/page-usage-report";
import { PageLoader } from "@/components/bits";

const HandbookRoutes = lazy(() =>
  import("@/handbook/pages/HandbookPages").then((m) => ({ default: m.HandbookRoutes })),
);
const KpiPage = lazy(() => import("@/pages/kpi").then((m) => ({ default: m.KpiPage })));
function AgentDayMeRedirect() {
  const { user } = useAuth();
  if (!user?.id) return <PageLoader />;
  return <Navigate to={`/live-ops/agent-day/${user.id}`} replace />;
}

function AgentDayLegacyRedirect() {
  const { agentId } = useParams<{ agentId: string }>();
  const [search] = useSearchParams();
  const q = new URLSearchParams(search);
  if (agentId) q.set("agent", agentId);
  q.delete("date");
  const date = search.get("date");
  if (date) q.set("date", date);
  const qs = q.toString();
  return <Navigate to={`/live-ops/agent-day${qs ? `?${qs}` : ""}`} replace />;
}

function AuthLayout() {
  const { user, loading } = useAuth();
  if (loading) {
    return <PageLoader fullscreen label="Checking your session…" />;
  }
  if (!user) return <Navigate to="/login" replace />;
  return (
    <Shell>
      <Outlet />
    </Shell>
  );
}

function Permit({ any, children }: { any: string[]; children: ReactNode }) {
  const { can } = useAuth();
  if (!can(...any)) return <Navigate to="/" replace />;
  return children;
}

function AdminOnly({ children }: { children: ReactNode }) {
  const { user, readOnly } = useAuth();
  if (readOnly || user?.roleKey !== "admin") return <Navigate to="/" replace />;
  return children;
}

function Writes({ children }: { children: ReactNode }) {
  const { readOnly } = useAuth();
  if (readOnly) return <Navigate to="/" replace />;
  return children;
}

function DailyDsatRoute() {
  const { effective } = useAuth();
  if (!canAccessDailyDsat(effective?.roleKey)) return <Navigate to="/" replace />;
  return <NrDailyDsatPage />;
}

function QaNewRoute() {
  const { can } = useAuth();
  const [params] = useSearchParams();
  const senior = params.get("qaMode") === "senior_agent_qa";
  if (senior && !can("qa.senior_agent_qa")) return <Navigate to="/qa" replace />;
  if (!senior && !can("qa.create")) return <Navigate to="/qa" replace />;
  return <QaFormPage />;
}

function QaEditRoute() {
  const { can } = useAuth();
  return can("qa.edit") || can("qa.senior_agent_qa") ? <QaFormPage /> : <Navigate to="/qa" replace />;
}

function QaIndexRoute() {
  const [params] = useSearchParams();
  const { effective } = useAuth();
  if (params.get("qaMode") === "senior_agent_qa") {
    if (effective?.roleKey === "senior_agent") return <Navigate to="/qa/my-cases-qa" replace />;
    return <Navigate to="/qa/sr-agent-qa" replace />;
  }
  return <QaListPage variant="agent_qa" />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/accept-invite" element={<AcceptInvitePage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/privacy" element={<PrivacyPolicyPage />} />
      <Route element={<AuthLayout />}>
        <Route path="/" element={<DashboardPage />} />
        <Route
          path="/handbook/*"
          element={
            <Suspense fallback={<PageLoader label="Loading handbook…" />}>
              <HandbookRoutes />
            </Suspense>
          }
        />
        <Route path="/account" element={<ProfilePage />} />
        <Route path="/account/password" element={<PasswordPage />} />
        <Route path="/view-as" element={<Permit any={["view_as"]}><ViewAsPage /></Permit>} />
        <Route
          path="/kpi"
          element={
            <Permit any={["kpi.view_team", "kpi.view_own"]}>
              <Suspense fallback={<PageLoader label="Loading KPI…" />}>
                <KpiPage />
              </Suspense>
            </Permit>
          }
        />
        <Route path="/management" element={<Permit any={["management.view"]}><ManagementOverviewPage /></Permit>} />
        <Route
          path="/support-analytics"
          element={
            <Permit any={["support_analytics.view_team", "support_analytics.view_own"]}>
              <SupportAnalyticsPage />
            </Permit>
          }
        />
        <Route
          path="/call-analytics"
          element={
            <Permit any={["call_analytics.view_team", "call_analytics.view_own"]}>
              <CallAnalyticsPage />
            </Permit>
          }
        />
        <Route path="/daily-dsat" element={<DailyDsatRoute />} />
        <Route
          path="/senior-agent-scorecard"
          element={
            <Permit any={["senior_agent_scorecard.view_own", "senior_agent_scorecard.view_team"]}>
              <SeniorAgentScorecardPage />
            </Permit>
          }
        />
        <Route
          path="/senior-agent-scorecard/settings"
          element={<Navigate to="/qa/sr-agent-scorecard/settings" replace />}
        />
        <Route path="/qa" element={<Permit any={["qa.view_team", "qa.view_own", "qa.create", "senior_agent_scorecard.view_own"]}><QaIndexRoute /></Permit>} />
        <Route
          path="/qa/my-scorecard"
          element={
            <Permit any={["senior_agent_scorecard.view_own"]}>
              <QaMyScorecardPage />
            </Permit>
          }
        />
        <Route
          path="/qa/my-cases-qa"
          element={
            <Permit any={["qa.view_own"]}>
              <QaMyCasesQaPage />
            </Permit>
          }
        />
        <Route
          path="/qa/sr-agent-qa"
          element={
            <Permit any={["qa.senior_agent_qa", "qa.view_team"]}>
              <QaSrAgentQaPage />
            </Permit>
          }
        />
        <Route
          path="/qa/sr-agent-scorecard"
          element={
            <Permit any={["senior_agent_scorecard.view_team"]}>
              <QaSrAgentScorecardPage />
            </Permit>
          }
        />
        <Route
          path="/qa/sr-agent-scorecard/settings"
          element={
            <Permit any={["senior_agent_scorecard.configure"]}>
              <Writes>
                <SeniorAgentScorecardSettingsPage />
              </Writes>
            </Permit>
          }
        />
        <Route path="/qa/random-audits" element={<Permit any={["qa.random_audit.view_team"]}><QaRandomAuditsPage /></Permit>} />
        <Route path="/qa/checklist-weights" element={<Permit any={["qa.rubric.configure"]}><Writes><QaChecklistWeightsPage /></Writes></Permit>} />
        <Route
          path="/qa/scoring-checklist"
          element={
            <Permit any={["qa.view_team", "qa.view_own", "qa.create", "qa.rubric.configure"]}>
              <QaChecklistReferencePage />
            </Permit>
          }
        />
        <Route path="/qa/appeals" element={<Permit any={["qa.view_team", "qa.view_own"]}><QaAppealsPage /></Permit>} />
        <Route path="/qa/appeals/:appealId" element={<Permit any={["qa.view_team", "qa.view_own"]}><QaAppealDetailPage /></Permit>} />
        <Route path="/qa/new" element={<Writes><QaNewRoute /></Writes>} />
        <Route path="/qa/:id/edit" element={<Writes><QaEditRoute /></Writes>} />
        <Route path="/qa/:id" element={<Permit any={["qa.view_team", "qa.view_own"]}><QaDetailPage /></Permit>} />
        <Route path="/coaching" element={<Permit any={["coaching.view_team", "coaching.view_own"]}><CoachingPage /></Permit>} />
        <Route path="/knowledge/*" element={<Navigate to="/integration-steps/tracker" replace />} />
        <Route
          path="/product-guides/*"
          element={
            <Permit any={["guides.view"]}>
              <ProductGuidesRoutes />
            </Permit>
          }
        />
        <Route path="/feature-impacts" element={<Permit any={["feature_impact.view", "guides.manage"]}><FeatureImpactsPage /></Permit>} />
        <Route path="/feature-impacts/new" element={<Writes><Permit any={["feature_impact.manage"]}><FeatureImpactFormPage /></Permit></Writes>} />
        <Route path="/feature-impacts/:id/edit" element={<Writes><Permit any={["feature_impact.manage"]}><FeatureImpactFormPage /></Permit></Writes>} />
        <Route path="/feature-impacts/:id" element={<Permit any={["feature_impact.view", "guides.manage"]}><FeatureImpactDetailPage /></Permit>} />
        <Route
          path="/integration-steps/*"
          element={
            <Permit any={["integration.dashboard", "integration.tracker", "integration.library", "integration.tech", "integration.view", "integration.manage", "integration.review"]}>
              <IntegrationStepsRoutes />
            </Permit>
          }
        />
        <Route
          path="/product-feedback/*"
          element={
            <Permit any={["feedback.submit", "feedback.view"]}>
              <ProductFeedbackRoutes />
            </Permit>
          }
        />
        <Route
          path="/supported-files/*"
          element={
            <Permit any={["supported_files.dashboard", "supported_files.tracker"]}>
              <SupportedFilesRoutes />
            </Permit>
          }
        />
        <Route
          path="/negative-reviews/*"
          element={
            <Permit any={["negative_reviews.dashboard", "negative_reviews.tracker"]}>
              <NegativeReviewsRoutes />
            </Permit>
          }
        />
        <Route
          path="/token-migration/*"
          element={
            <Permit any={["token_migration.dashboard", "token_migration.tracker"]}>
              <TokenMigrationRoutes />
            </Permit>
          }
        />
        <Route
          path="/knowledge-base/*"
          element={
            <Permit any={["knowledge_base.view"]}>
              <KnowledgeBaseRoutes />
            </Permit>
          }
        />
        <Route
          path="/training/*"
          element={
            <Permit any={["training.view"]}>
              <TrainingRoutes />
            </Permit>
          }
        />
        <Route path="/escalations" element={<Navigate to="/" replace />} />
        <Route path="/tasks" element={<Navigate to="/reported-issues" replace />} />
        <Route path="/support-actions" element={<Navigate to="/reported-issues" replace />} />
        <Route path="/support-actions/*" element={<Navigate to="/reported-issues" replace />} />
        <Route path="/support-updates" element={<Permit any={["support_updates.view"]}><SupportUpdatesPage /></Permit>} />
        <Route path="/reported-issues" element={<Permit any={["reported_issues.view_all", "reported_issues.view_own"]}><ReportedIssuesPage /></Permit>} />
        <Route path="/reported-issues/deleted" element={<Permit any={["reported_issues.view_all"]}><DeletedReportedIssuesPage /></Permit>} />
        <Route path="/reported-issues/:id" element={<Permit any={["reported_issues.view_all", "reported_issues.view_own"]}><ReportedIssueDetailPage /></Permit>} />
        <Route
          path="/performance-center"
          element={
            <Permit
              any={[
                "agent_activity.view_own",
                "agent_activity.view_team",
                "team_performance.view_team",
                "weekly_reviews.view_own",
                "weekly_reviews.view_team",
                "weekly_reviews.manage",
              ]}
            >
              <PerformanceCenterPage />
            </Permit>
          }
        />
        <Route
          path="/agent-activity"
          element={
            <Permit any={["agent_activity.view_own", "agent_activity.view_team"]}>
              <LegacyPerformanceRedirect mode="agent" />
            </Permit>
          }
        />
        <Route
          path="/agent-calendar"
          element={
            <Permit any={["agent_calendar.view_own", "agent_calendar.view_team"]}>
              <AgentCalendarPage />
            </Permit>
          }
        />
        <Route
          path="/live-ops/agent-day"
          element={
            <Permit any={["agent_day.view_own", "agent_day.view_team"]}>
              <AgentDayTeamPage />
            </Permit>
          }
        />
        <Route
          path="/live-ops/agent-day/me"
          element={
            <Permit any={["agent_day.view_own"]}>
              <AgentDayMeRedirect />
            </Permit>
          }
        />
        <Route
          path="/live-ops/agent-day/:agentId"
          element={
            <Permit any={["agent_day.view_own", "agent_day.view_team"]}>
              <AgentDayDetailPage />
            </Permit>
          }
        />
        <Route path="/team/agent-day" element={<Navigate to="/live-ops/agent-day" replace />} />
        <Route path="/team/agent-day/me" element={<Navigate to="/live-ops/agent-day/me" replace />} />
        <Route
          path="/team/agent-day/:agentId"
          element={
            <Permit any={["agent_day.view_own", "agent_day.view_team"]}>
              <AgentDayLegacyRedirect />
            </Permit>
          }
        />
        <Route
          path="/notifications"
          element={
            <Permit any={["notification_center.view_own", "notification_center.view_team"]}>
              <NotificationsPage />
            </Permit>
          }
        />
        <Route
          path="/team-attention"
          element={
            <Permit any={["notification_center.view_team"]}>
              <LegacyPerformanceRedirect mode="attention" />
            </Permit>
          }
        />
        <Route
          path="/team-performance"
          element={
            <Permit any={["team_performance.view_team"]}>
              <LegacyPerformanceRedirect mode="team" />
            </Permit>
          }
        />
        <Route
          path="/weekly-agent-reviews"
          element={
            <Permit any={["weekly_reviews.view_own", "weekly_reviews.view_team", "weekly_reviews.manage"]}>
              <LegacyPerformanceRedirect mode="weekly" />
            </Permit>
          }
        />
        <Route path="/weekly" element={<Navigate to="/" replace />} />
        <Route path="/admin/people" element={<Permit any={["users.manage"]}><PeoplePage /></Permit>} />
        <Route
          path="/admin/notification-settings"
          element={
            <Permit any={["notification_center.manage"]}>
              <NotificationSettingsPage />
            </Permit>
          }
        />
        <Route
          path="/admin/slack-settings"
          element={
            <Permit any={["notification_center.manage"]}>
              <SlackSettingsPage />
            </Permit>
          }
        />
        <Route
          path="/admin/responsibility-settings"
          element={
            <AdminOnly>
              <ResponsibilitySettingsPage />
            </AdminOnly>
          }
        />
        <Route
          path="/admin/reporting/page-usage"
          element={
            <AdminOnly>
              <PageUsageReportPage />
            </AdminOnly>
          }
        />
        <Route path="/admin/freshdesk" element={<Navigate to="/" replace />} />
        <Route path="/admin/audit" element={<Navigate to="/" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
