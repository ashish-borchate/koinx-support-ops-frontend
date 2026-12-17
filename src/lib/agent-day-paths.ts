export const AGENT_DAY_TEAM_PATH = "/live-ops/agent-day";

export function agentDayDetailPath(agentId: string, dateIst?: string) {
  const q = new URLSearchParams({ agent: agentId });
  if (dateIst) q.set("date", dateIst);
  return `${AGENT_DAY_TEAM_PATH}?${q.toString()}`;
}