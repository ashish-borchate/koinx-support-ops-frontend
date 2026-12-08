import { Navigate } from "react-router-dom";
import { useAuth } from "@/lib/auth";

/** Legacy deep links redirect into QA tabs. */
export function SeniorAgentScorecardPage() {
  const { can } = useAuth();
  if (can("senior_agent_scorecard.view_team")) {
    return <Navigate to="/qa/sr-agent-scorecard" replace />;
  }
  return <Navigate to="/qa/my-scorecard" replace />;
}