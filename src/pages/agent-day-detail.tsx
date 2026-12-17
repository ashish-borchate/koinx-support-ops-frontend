import { Navigate, useParams, useSearchParams } from "react-router-dom";
import { AGENT_DAY_TEAM_PATH } from "@/lib/agent-day-paths";

/** Deep links to `/live-ops/agent-day/:id` open the team view with the agent side panel. */
export function AgentDayDetailPage() {
  const { agentId } = useParams<{ agentId: string }>();
  const [search] = useSearchParams();
  const q = new URLSearchParams();
  if (agentId) q.set("agent", agentId);
  const date = search.get("date");
  if (date) q.set("date", date);
  const qs = q.toString();
  return <Navigate to={`${AGENT_DAY_TEAM_PATH}${qs ? `?${qs}` : ""}`} replace />;
}