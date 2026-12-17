export const AGENT_DAY_TEAM_PATH = "/live-ops/agent-day";

export function agentDayDetailPath(agentId: string, dateIst?: string) {
  const base = `${AGENT_DAY_TEAM_PATH}/${agentId}`;
  if (!dateIst) return base;
  return `${base}?date=${encodeURIComponent(dateIst)}`;
}