export type NotificationSectionId =
  | "callback"
  | "product_guides"
  | "quality_assurance"
  | "reported_issues"
  | "coaching"
  | "agent_calendar"
  | "weekly_reviews"
  | "other";

/** Display order in the full Notification Center section filter. */
export const NOTIFICATION_BELL_SECTIONS: { id: NotificationSectionId; label: string }[] = [
  { id: "callback", label: "Callback" },
  { id: "product_guides", label: "Product Guides" },
  { id: "quality_assurance", label: "Quality Assurance" },
  { id: "reported_issues", label: "Reported Issues" },
  { id: "coaching", label: "Coaching" },
  { id: "agent_calendar", label: "Agent calendar" },
  { id: "weekly_reviews", label: "Weekly reviews" },
  { id: "other", label: "Other" },
];

/** Horizontal tabs in the header notification bell. */
export type NotificationTabId = "product_guides" | "quality_assurance" | "coaching" | "callback" | "other";

export const NOTIFICATION_BELL_TABS: { id: NotificationTabId; label: string }[] = [
  { id: "product_guides", label: "Product Guides" },
  { id: "quality_assurance", label: "QA" },
  { id: "coaching", label: "Coaching" },
  { id: "callback", label: "Callback" },
  { id: "other", label: "Other" },
];

export function notificationTabFromType(notificationType: string): NotificationTabId {
  const section = notificationSectionFromType(notificationType);
  if (section === "product_guides") return "product_guides";
  if (section === "quality_assurance") return "quality_assurance";
  if (section === "coaching") return "coaching";
  if (section === "callback") return "callback";
  return "other";
}

export function emptyTabBuckets<T>(): Record<NotificationTabId, T[]> {
  return {
    product_guides: [],
    quality_assurance: [],
    coaching: [],
    callback: [],
    other: [],
  };
}

export function groupNotificationsByTab<T extends { notificationType: string }>(
  items: T[],
): Record<NotificationTabId, T[]> {
  const buckets = emptyTabBuckets<T>();
  for (const item of items) {
    buckets[notificationTabFromType(item.notificationType)].push(item);
  }
  return buckets;
}

export function notificationListSectionForTab(tab: NotificationTabId): NotificationSectionId | "all" {
  if (tab === "other") return "all";
  return tab;
}

export function notificationSectionFromType(notificationType: string): NotificationSectionId {
  if (notificationType.startsWith("call_analytics.")) return "callback";
  if (notificationType.startsWith("product_guide.")) return "product_guides";
  if (notificationType.startsWith("qa.")) return "quality_assurance";
  if (notificationType.startsWith("reported_issues.")) return "reported_issues";
  if (notificationType.startsWith("coaching.")) return "coaching";
  if (notificationType.startsWith("training.")) return "other";
  if (notificationType.startsWith("agent_calendar.")) return "agent_calendar";
  if (notificationType.startsWith("weekly_review.")) return "weekly_reviews";
  return "other";
}

export function emptySectionBuckets<T>(): Record<NotificationSectionId, T[]> {
  return {
    callback: [],
    product_guides: [],
    quality_assurance: [],
    reported_issues: [],
    coaching: [],
    agent_calendar: [],
    weekly_reviews: [],
    other: [],
  };
}

export function groupNotificationsBySection<T extends { notificationType: string }>(
  items: T[],
): Record<NotificationSectionId, T[]> {
  const buckets = emptySectionBuckets<T>();
  for (const item of items) {
    buckets[notificationSectionFromType(item.notificationType)].push(item);
  }
  return buckets;
}