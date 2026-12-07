export type NotificationSectionId =
  | "callback"
  | "product_guides"
  | "quality_assurance"
  | "reported_issues"
  | "coaching"
  | "agent_calendar"
  | "weekly_reviews"
  | "other";

/** Display order in the bell dropdown and section filter. */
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

export function notificationSectionFromType(notificationType: string): NotificationSectionId {
  if (notificationType.startsWith("call_analytics.")) return "callback";
  if (notificationType.startsWith("product_guide.")) return "product_guides";
  if (notificationType.startsWith("qa.")) return "quality_assurance";
  if (notificationType.startsWith("reported_issues.")) return "reported_issues";
  if (notificationType.startsWith("coaching.")) return "coaching";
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