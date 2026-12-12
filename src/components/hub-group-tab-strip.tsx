import { NavLink, useLocation } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/lib/auth";
import { hubNavGroupForPath, visibleTabsForGroup, type HubNavTabDef } from "@/lib/hub-nav-groups";
import { HUB_NAV_BADGE_POLL_MS, type HubNavBadges } from "@/lib/hub-nav-polling";
import { prefetchRoute } from "@/lib/route-prefetch";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useQueryClient } from "@tanstack/react-query";

function TabCountBadge({ count, variant }: { count: number; variant: "critical" | "warning" }) {
  if (count <= 0) return null;
  return (
    <span
      className={cn(
        "ml-1.5 inline-flex min-w-[1.125rem] justify-center rounded-full px-1.5 py-px text-[10px] font-semibold tabular-nums",
        variant === "critical"
          ? "bg-red-500/15 text-red-700 dark:text-red-300"
          : "bg-amber-500/15 text-amber-900 dark:text-amber-100",
      )}
    >
      {count}
    </span>
  );
}

function tabBadge(
  tab: HubNavTabDef,
  badges: HubNavBadges | undefined,
): { count: number; variant: "critical" | "warning" } | null {
  if (!tab.badge || !badges) return null;
  if (tab.badge === "dsat" && badges.dsatTracker) {
    const { pending, pendingOverdue } = badges.dsatTracker;
    if (pending <= 0) return null;
    return { count: pending, variant: pendingOverdue > 0 ? "critical" : "warning" };
  }
  if (tab.badge === "reportedIssues" && badges.reportedIssues) {
    const open = badges.reportedIssues.open;
    if (open <= 0) return null;
    return { count: open, variant: "warning" };
  }
  return null;
}

export function HubGroupTabStrip() {
  const { pathname } = useLocation();
  const { can, effective } = useAuth();
  const queryClient = useQueryClient();
  const group = hubNavGroupForPath(pathname);
  const tabs = group ? visibleTabsForGroup(group, can) : [];

  const needsBadges = tabs.some((t) => t.badge);
  const badges = useQuery({
    queryKey: ["hub-nav-badges", effective?.id],
    queryFn: () => api<HubNavBadges>("/api/hub/nav-badges"),
    enabled: Boolean(effective?.id) && needsBadges,
    refetchInterval: HUB_NAV_BADGE_POLL_MS,
    staleTime: HUB_NAV_BADGE_POLL_MS,
  });

  if (!group || tabs.length <= 1) return null;

  return (
    <nav
      aria-label={`${group.label} sections`}
      className="sticky top-[var(--hub-header-offset,3.25rem)] z-10 border-b border-border/70 bg-card/90 backdrop-blur-md supports-[backdrop-filter]:bg-card/80"
    >
      <div className="mx-auto flex w-full max-w-[1440px] gap-1 overflow-x-auto px-4 md:px-8">
        {tabs.map((tab) => {
          const badge = tabBadge(tab, badges.data);
          return (
            <NavLink
              key={tab.id}
              to={tab.to}
              end={false}
              onMouseEnter={() => prefetchRoute(queryClient, tab.to, { userId: effective?.id })}
              onFocus={() => prefetchRoute(queryClient, tab.to, { userId: effective?.id })}
              className={({ isActive }) => {
                const active = isActive || tab.matchesPath(pathname);
                return cn(
                  "relative shrink-0 border-b-2 px-3 py-2.5 text-[13px] font-medium motion-safe:transition-colors",
                  active
                    ? "border-primary text-foreground"
                    : "border-transparent text-muted-foreground hover:border-primary/30 hover:text-foreground",
                );
              }}
            >
              <span className="whitespace-nowrap">{tab.label}</span>
              {badge ? <TabCountBadge count={badge.count} variant={badge.variant} /> : null}
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
}