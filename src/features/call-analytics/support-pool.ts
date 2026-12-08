/** Keep in sync with server `SUPPORT_POOL_NAME_TOKENS`. */
export const SUPPORT_POOL_NAME_TOKENS = ["divya", "sayali", "monttu", "akshath", "aditya"] as const;

export function isSupportPoolAgentName(name: string | null | undefined): boolean {
  if (!name?.trim()) return false;
  const n = name.trim().toLowerCase();
  return SUPPORT_POOL_NAME_TOKENS.some((t) => n.includes(t));
}

export function filterSupportPoolPresence<T extends { hubUserName: string }>(agents: T[]): T[] {
  return agents.filter((a) => isSupportPoolAgentName(a.hubUserName));
}