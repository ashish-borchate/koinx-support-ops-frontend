/** Name tokens for Support Analytics workload / CSAT grouping (substring match, case-insensitive). */
export const SUPPORT_TEAM_NAME_TOKENS = [
  "divya",
  "sayali",
  "monttu",
  "akshath",
  "aditya",
  "harsh",
] as const;

const OTHERS_NAME_TOKENS = ["ashish", "prabhat", "dhruba", "ishika"] as const;

function nameMatchesTokens(name: string, tokens: readonly string[]): boolean {
  const n = name.trim().toLowerCase();
  return tokens.some((t) => n.includes(t));
}

export function isSupportTeamAgentName(name: string | null | undefined): boolean {
  if (!name?.trim()) return false;
  return nameMatchesTokens(name, SUPPORT_TEAM_NAME_TOKENS);
}

export function isOthersRosterAgentName(name: string | null | undefined): boolean {
  if (!name?.trim()) return false;
  return nameMatchesTokens(name, OTHERS_NAME_TOKENS);
}