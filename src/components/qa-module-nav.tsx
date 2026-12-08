import { Link, useLocation, useSearchParams } from "react-router-dom";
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
  const showSrAgentQaTab = isSupervisor || isAdmin;
  const showMyCasesQaTab = isSeniorAgent;
  const showAgentQaTab =
    can("qa.view_team") || can("qa.view_own") || can("qa.create") || isSeniorAgent;
  const showAppealsTab = roleKey !== "tech_agent" && (can("qa.view_own") || can("qa.view_team"));
  const showChecklistReference =
    can("qa.view_own") || can("qa.view_team") || can("qa.create") || can("qa.rubric.configure");
  const showNav =
    showAgentQaTab ||
    showSrAgentQaTab ||
    showMyCasesQaTab ||
    scorecardTabs.showMyScorecardTab ||
    scorecardTabs.showSrAgentScorecardTab ||
    showRandomAudits ||
    showAppealsTab ||
    showChecklistReference;

  return {
    showRandomAudits,
    showSrAgentQaTab,
    showMyCasesQaTab,
    showAgentQaTab,
    showNav,
    roleKey,
    showAppealsTab,
    showChecklistReference,
    isSeniorAgent,
    showMyScorecardTab: scorecardTabs.showMyScorecardTab,
    showSrAgentScorecardTab: scorecardTabs.showSrAgentScorecardTab,
    defaultSeniorAgentLanding: scorecardTabs.defaultSeniorAgentLanding,
  };
}

export function QaModuleNav() {
  const location = useLocation();
  const [params] = useSearchParams();
  const {
    showRandomAudits,
    showSrAgentQaTab,
    showMyCasesQaTab,
    showAgentQaTab,
    showAppealsTab,
    showChecklistReference,
    showNav,
    isSeniorAgent,
    showMyScorecardTab,
    showSrAgentScorecardTab,
  } = useQaModuleNav();
  const mode = params.get("qaMode") === "senior_agent_qa" ? "senior_agent_qa" : "agent_qa";

  const onRandomAudits = location.pathname.startsWith("/qa/random-audits");
  const onChecklistReference = location.pathname.startsWith("/qa/scoring-checklist");
  const onAppeals = location.pathname.startsWith("/qa/appeals");
  const onMyScorecard = location.pathname.startsWith("/qa/my-scorecard");
  const onSrAgentScorecard = location.pathname.startsWith("/qa/sr-agent-scorecard");
  const onMyCasesQa =
    !onRandomAudits &&
    !onChecklistReference &&
    !onAppeals &&
    !onMyScorecard &&
    !onSrAgentScorecard &&
    location.pathname.startsWith("/qa") &&
    mode === "senior_agent_qa" &&
    isSeniorAgent;
  const onSrAgentQa =
    !onRandomAudits &&
    !onChecklistReference &&
    !onAppeals &&
    !onMyScorecard &&
    !onSrAgentScorecard &&
    location.pathname.startsWith("/qa") &&
    mode === "senior_agent_qa" &&
    !isSeniorAgent;
  const onAgentQa =
    !onRandomAudits &&
    !onChecklistReference &&
    !onAppeals &&
    !onMyScorecard &&
    !onSrAgentScorecard &&
    location.pathname === "/qa" &&
    mode === "agent_qa";

  const tabClass = (active: boolean) =>
    cn(
      "inline-flex items-center rounded-md border px-3 py-1.5 text-sm font-medium shadow-sm transition-colors",
      active
        ? "border-border bg-card text-foreground"
        : "border-border/50 bg-muted/30 text-muted-foreground hover:border-border hover:bg-muted/50 hover:text-foreground",
    );

  if (!showNav) return null;

  return (
    <nav className="flex flex-wrap items-center gap-1 border-b border-border/60 pb-3" aria-label="QA sections">
      {showMyScorecardTab ? (
        <Link to="/qa/my-scorecard" className={tabClass(onMyScorecard)}>
          My Scorecard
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
      {showChecklistReference ? (
        <Link to="/qa/scoring-checklist" className={tabClass(onChecklistReference)}>
          Scoring checklist
        </Link>
      ) : null}
      {showSrAgentQaTab || showSrAgentScorecardTab || showRandomAudits || showMyCasesQaTab ? (
        <span className="mx-1 hidden h-6 w-px bg-border sm:inline-block" aria-hidden />
      ) : null}
      {showMyCasesQaTab ? (
        <Link to="/qa?qaMode=senior_agent_qa" className={tabClass(onMyCasesQa)}>
          My cases QA
        </Link>
      ) : null}
      {showSrAgentQaTab ? (
        <Link to="/qa?qaMode=senior_agent_qa" className={tabClass(onSrAgentQa)}>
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