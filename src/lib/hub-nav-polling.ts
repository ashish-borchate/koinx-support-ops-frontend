/** Sidebar nav badge polling — aligned with operational live panels (30s). */
export const HUB_NAV_BADGE_POLL_MS = 30_000;

export type HubNavBadges = {
  dsatTracker?: { pending: number; pendingOverdue: number };
  reportedIssues?: { open: number };
};