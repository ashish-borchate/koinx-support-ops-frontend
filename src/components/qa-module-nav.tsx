import { Link, useLocation } from "react-router-dom";
import { useAuth } from "@/lib/auth";
import { qaScorecardTabVisibility } from "@/lib/qa-module-nav-visibility";
import { cn } from "@/lib/utils";

export function useQaModuleNav() {
  const { can, effective } = useAuth();
  const roleKey = effective?.roleKey ?? "";
  const isSeniorAgent = roleKey === "senior_agent";
  const isSupervisor = roleKey === "supervisor";
  const isAdmin = roleKey === "admin";

  const scorecardTabs = qaScorecardTabVisibility({
    roleKey,
    canViewOwnScorecard: can("senior_agent_scorecard.view_own"),
    canViewTeamScorecard: can("senior_agent_scorecard.view_team"),
  });

  const showRandomAudits = (isSupervisor || isAdmin) && can("qa.random_audit.view_team");
  const showSrAgentQaTab = (isSupervisor || isAdmin) && can("qa.senior_agent_qa");
  const showMyCasesQaTab = isSeniorAgent && can("qa.view_own");
  const showAgentQaTab =
    can("qa.view_team") || can("qa.view_own") || can("qa.create") || isSeniorAgent;
  const showAppealsTab = roleKey !== "tech_agent" && (can("qa.view_own") || can("qa.view_team"));
  const showNav =
    showAgentQaTab ||
    showSrAgentQaTab ||
    showMyCasesQaTab ||
    scorecardTabs.showMyScorecardTab ||
    scorecardTabs.showSrAgentScorecardTab ||
    showRandomAudits ||
    showAppealsTab;

  return {
    showRandomAudits,
    showSrAgentQaTab,
    showMyCasesQaTab,
    showAgentQaTab,
    showNav,
    roleKey,
    showAppealsTab,
    isSeniorAgent,
    showMyScorecardTab: scorecardTabs.showMyScorecardTab,
    showSrAgentScorecardTab: scorecardTabs.showSrAgentScorecardTab,
  };
}

export function QaModuleNav() {
  const location = useLocation();
  const {
    showRandomAudits,
    showSrAgentQaTab,
    showMyCasesQaTab,
    showAgentQaTab,
    showAppealsTab,
    showNav,
    showMyScorecardTab,
    showSrAgentScorecardTab,
  } = useQaModuleNav();

  const path = location.pathname;
  const onAgentQa = path === "/qa" || path === "/qa/";
  const onAppeals = path.startsWith("/qa/appeals");
  const onSrAgentQa = path.startsWith("/qa/sr-agent-qa");
  const onMyCasesQa = path.startsWith("/qa/my-cases-qa");
  const onMyScorecard = path.startsWith("/qa/my-scorecard");
  const onSrAgentScorecard = path.startsWith("/qa/sr-agent-scorecard");
  const onRandomAudits = path.startsWith("/qa/random-audits");

  const tabClass = (active: boolean) =>
    cn(
      "inline-flex items-center rounded-md border px-2.5 py-1.5 text-xs font-medium shadow-sm transition-colors sm:px-3 sm:text-sm",
      active
        ? "border-border bg-card text-foreground"
        : "border-transparent bg-transparent text-muted-foreground hover:border-border/60 hover:bg-muted/40 hover:text-foreground",
    );

  if (!showNav) return null;

  return (
    <nav className="flex flex-wrap items-center gap-1 border-b border-border/60 pb-2" aria-label="QA sections">
      {showMyScorecardTab ? (
        <Link to="/qa/my-scorecard" className={tabClass(onMyScorecard)}>
          My Scorecard
        </Link>
      ) : null}
      {showMyCasesQaTab ? (
        <Link to="/qa/my-cases-qa" className={tabClass(onMyCasesQa)}>
          My cases QA
        </Link>
      ) : null}
      {showAgentQaTab ? (
        <Link to="/qa" className={tabClass(onAgentQa)}>
          Agent QA
        </Link>
      ) : null}
      {showAppealsTab ? (
        <Link to="/qa/appeals" className={tabClass(onAppeals)}>
          Appeals
        </Link>
      ) : null}
      {showSrAgentQaTab || showSrAgentScorecardTab || showRandomAudits ? (
        <span className="mx-1 hidden h-5 w-px bg-border sm:inline-block" aria-hidden />
      ) : null}
      {showSrAgentQaTab ? (
        <Link to="/qa/sr-agent-qa" className={tabClass(onSrAgentQa)}>
          Sr Agent QA
        </Link>
      ) : null}
      {showSrAgentScorecardTab ? (
        <Link to="/qa/sr-agent-scorecard" className={tabClass(onSrAgentScorecard)}>
          Sr Agent Scorecard
        </Link>
      ) : null}
      {showRandomAudits ? (
        <Link to="/qa/random-audits" className={tabClass(onRandomAudits)}>
          Random Audits
        </Link>
      ) : null}
    </nav>
  );
}