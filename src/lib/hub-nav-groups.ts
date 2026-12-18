import type { LucideIcon } from "lucide-react";
import {
  BarChart3,
  BookMarked,
  BookOpen,
  ClipboardCheck,
  GraduationCap,
  LayoutDashboard,
  Target,
  Users,
} from "lucide-react";
import { moduleHomePath } from "@/lib/module-nav";

export type HubNavBadge = "dsat" | "reportedIssues";

export type HubNavTabDef = {
  id: string;
  label: string;
  any: string[];
  badge?: HubNavBadge;
  resolveTo: (can: (...keys: string[]) => boolean) => string;
  matchesPath: (pathname: string) => boolean;
  /** When true, React Router NavLink only matches the exact tab path (not child routes). */
  navLinkEnd?: boolean;
};

export type HubNavGroupDef = {
  id: string;
  label: string;
  icon: LucideIcon;
  tabs: HubNavTabDef[];
};

function pathUnder(pathname: string, prefix: string) {
  if (prefix === "/") return pathname === "/";
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

export const HUB_NAV_GROUPS: HubNavGroupDef[] = [
  {
    id: "home",
    label: "Home",
    icon: LayoutDashboard,
    tabs: [
      {
        id: "dashboard",
        label: "Support Dashboard",
        any: [],
        resolveTo: () => "/",
        matchesPath: (pathname) => pathname === "/",
      },
    ],
  },
  {
    id: "live-ops",
    label: "Live Ops",
    icon: BarChart3,
    tabs: [
      {
        id: "support-analytics",
        label: "Support Analytics",
        any: ["support_analytics.view_team", "support_analytics.view_own"],
        resolveTo: () => "/support-analytics",
        matchesPath: (pathname) => pathUnder(pathname, "/support-analytics"),
      },
      {
        id: "agent-day",
        label: "Agent Day",
        any: ["agent_day.view_own", "agent_day.view_team"],
        resolveTo: (can) =>
          can("agent_day.view_team") ? "/live-ops/agent-day" : "/live-ops/agent-day/me",
        matchesPath: (pathname) =>
          pathUnder(pathname, "/live-ops/agent-day") || pathUnder(pathname, "/team/agent-day"),
      },
      {
        id: "call-analytics",
        label: "Voice Call Intelligence",
        any: ["call_analytics.view_team", "call_analytics.view_own"],
        resolveTo: () => "/call-analytics",
        matchesPath: (pathname) => pathUnder(pathname, "/call-analytics"),
      },
    ],
  },
  {
    id: "performance",
    label: "Performance",
    icon: Target,
    tabs: [
      {
        id: "kpi",
        label: "KPI Performance",
        any: ["kpi.view_team", "kpi.view_own"],
        resolveTo: () => "/kpi",
        matchesPath: (pathname) => pathUnder(pathname, "/kpi"),
      },
      {
        id: "management",
        label: "Management Overview",
        any: ["management.view"],
        resolveTo: () => "/management",
        matchesPath: (pathname) => pathUnder(pathname, "/management"),
      },
      {
        id: "performance-center",
        label: "Performance Center",
        any: [
          "agent_activity.view_own",
          "agent_activity.view_team",
          "team_performance.view_team",
          "weekly_reviews.view_own",
          "weekly_reviews.view_team",
          "weekly_reviews.manage",
        ],
        resolveTo: () => "/performance-center",
        matchesPath: (pathname) =>
          pathUnder(pathname, "/performance-center") ||
          pathname === "/agent-activity" ||
          pathname === "/team-performance" ||
          pathname === "/team-attention" ||
          pathname === "/weekly-agent-reviews",
      },
    ],
  },
  {
    id: "quality",
    label: "Quality",
    icon: ClipboardCheck,
    tabs: [
      {
        id: "qa",
        label: "Quality Assurance",
        any: ["qa.view_team", "qa.view_own", "qa.create"],
        resolveTo: () => "/qa",
        matchesPath: (pathname) => pathUnder(pathname, "/qa") || pathUnder(pathname, "/senior-agent-scorecard"),
      },
      {
        id: "dsat",
        label: "DSAT Tracker",
        any: ["negative_reviews.dashboard", "negative_reviews.tracker"],
        badge: "dsat",
        resolveTo: (can) =>
          moduleHomePath(can, "/negative-reviews", "negative_reviews.dashboard", "negative_reviews.tracker"),
        matchesPath: (pathname) => pathUnder(pathname, "/negative-reviews") || pathname === "/daily-dsat",
      },
      {
        id: "coaching",
        label: "Coaching Center",
        any: ["coaching.view_team", "coaching.view_own"],
        resolveTo: () => "/coaching",
        matchesPath: (pathname) => pathUnder(pathname, "/coaching"),
      },
    ],
  },
  {
    id: "knowledge",
    label: "Knowledge",
    icon: BookOpen,
    tabs: [
      {
        id: "product-guides",
        label: "Product Guides",
        any: ["guides.view"],
        resolveTo: () => "/product-guides",
        matchesPath: (pathname) => pathUnder(pathname, "/product-guides"),
      },
      {
        id: "integration-steps",
        label: "Integration Steps",
        any: [
          "integration.dashboard",
          "integration.tracker",
          "integration.library",
          "integration.tech",
          "integration.view",
          "integration.manage",
          "integration.review",
        ],
        resolveTo: (can) =>
          moduleHomePath(can, "/integration-steps", "integration.dashboard", "integration.tracker"),
        matchesPath: (pathname) => pathUnder(pathname, "/integration-steps"),
      },
      {
        id: "supported-files",
        label: "Supported Files",
        any: ["supported_files.dashboard", "supported_files.tracker"],
        resolveTo: (can) =>
          moduleHomePath(can, "/supported-files", "supported_files.dashboard", "supported_files.tracker"),
        matchesPath: (pathname) => pathUnder(pathname, "/supported-files"),
      },
      {
        id: "token-migration",
        label: "Token Migration",
        any: ["token_migration.dashboard", "token_migration.tracker"],
        resolveTo: (can) =>
          moduleHomePath(can, "/token-migration", "token_migration.dashboard", "token_migration.tracker"),
        matchesPath: (pathname) => pathUnder(pathname, "/token-migration"),
      },
      {
        id: "knowledge-base",
        label: "Knowledge Base",
        any: ["knowledge_base.view"],
        resolveTo: () => "/knowledge-base",
        matchesPath: (pathname) => pathUnder(pathname, "/knowledge-base"),
      },
      {
        id: "feature-impacts",
        label: "Feature Impact",
        any: ["feature_impact.view", "guides.manage"],
        resolveTo: () => "/feature-impacts",
        matchesPath: (pathname) => pathUnder(pathname, "/feature-impacts"),
      },
    ],
  },
  {
    id: "training",
    label: "Training",
    icon: GraduationCap,
    tabs: [
      {
        id: "training-courses",
        label: "Courses",
        any: ["training.view"],
        resolveTo: () => "/training",
        matchesPath: (pathname) =>
          pathname === "/training" ||
          (pathname.startsWith("/training/") && !pathname.startsWith("/training/dashboard")),
        navLinkEnd: true,
      },
      {
        id: "training-dashboard",
        label: "Training dashboard",
        any: ["training.dashboard"],
        resolveTo: () => "/training/dashboard",
        matchesPath: (pathname) => pathname.startsWith("/training/dashboard"),
      },
      {
        id: "training-assessment-marking",
        label: "Assessment marking",
        any: ["training.edit"],
        resolveTo: () => "/training/assessment-marking",
        matchesPath: (pathname) => pathname.startsWith("/training/assessment-marking"),
      },
    ],
  },
  {
    id: "team",
    label: "Team",
    icon: Users,
    tabs: [
      {
        id: "agent-calendar",
        label: "Shift Calendar",
        any: ["agent_calendar.view_own", "agent_calendar.view_team"],
        resolveTo: () => "/agent-calendar",
        matchesPath: (pathname) => pathUnder(pathname, "/agent-calendar"),
      },
      {
        id: "support-updates",
        label: "Support Updates",
        any: ["support_updates.view"],
        resolveTo: () => "/support-updates",
        matchesPath: (pathname) => pathUnder(pathname, "/support-updates"),
      },
      {
        id: "reported-issues",
        label: "Reported Issues",
        any: ["reported_issues.view_all", "reported_issues.view_own"],
        badge: "reportedIssues",
        resolveTo: () => "/reported-issues",
        matchesPath: (pathname) => pathUnder(pathname, "/reported-issues"),
      },
      {
        id: "product-feedback",
        label: "Product Feedback",
        any: ["feedback.submit", "feedback.view"],
        resolveTo: () => "/product-feedback",
        matchesPath: (pathname) => pathUnder(pathname, "/product-feedback"),
      },
    ],
  },
  {
    id: "handbook",
    label: "Hub Handbook",
    icon: BookMarked,
    tabs: [
      {
        id: "handbook",
        label: "Hub Handbook",
        any: [],
        resolveTo: () => "/handbook",
        matchesPath: (pathname) => pathUnder(pathname, "/handbook"),
      },
    ],
  },
];

export type ResolvedHubNavTab = HubNavTabDef & { to: string };

export function visibleTabsForGroup(group: HubNavGroupDef, can: (...keys: string[]) => boolean): ResolvedHubNavTab[] {
  return group.tabs
    .filter((tab) => tab.any.length === 0 || can(...tab.any))
    .map((tab) => ({ ...tab, to: tab.resolveTo(can) }));
}

export function visibleHubNavGroups(can: (...keys: string[]) => boolean) {
  return HUB_NAV_GROUPS.map((group) => ({
    group,
    tabs: visibleTabsForGroup(group, can),
  })).filter((entry) => entry.tabs.length > 0);
}

export function hubNavGroupForPath(pathname: string): HubNavGroupDef | null {
  for (const group of HUB_NAV_GROUPS) {
    if (group.tabs.some((tab) => tab.matchesPath(pathname))) return group;
  }
  return null;
}

export function isHubNavGroupActive(group: HubNavGroupDef, pathname: string) {
  return group.tabs.some((tab) => tab.matchesPath(pathname));
}

export function firstTabPath(group: HubNavGroupDef, can: (...keys: string[]) => boolean) {
  const tabs = visibleTabsForGroup(group, can);
  return tabs[0]?.to ?? "/";
}