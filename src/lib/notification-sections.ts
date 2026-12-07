export type NotificationSectionId = "callback" | "product_guides" | "quality_assurance" | "other";

export const NOTIFICATION_BELL_SECTIONS: { id: NotificationSectionId; label: string }[] = [
  { id: "callback", label: "Callback" },
  { id: "product_guides", label: "Product Guides" },
  { id: "quality_assurance", label: "Quality Assurance" },
  { id: "other", label: "Other" },
];

export function notificationSectionFromType(notificationType: string): NotificationSectionId {
  if (notificationType.startsWith("call_analytics.")) return "callback";
  if (notificationType.startsWith("product_guide.")) return "product_guides";
  if (notificationType.startsWith("qa.")) return "quality_assurance";
  return "other";
}

export function groupNotificationsBySection<T extends { notificationType: string }>(
  items: T[],
): Record<NotificationSectionId, T[]> {
  const buckets: Record<NotificationSectionId, T[]> = {
    callback: [],
    product_guides: [],
    quality_assurance: [],
    other: [],
  };
  for (const item of items) {
    buckets[notificationSectionFromType(item.notificationType)].push(item);
  }
  return buckets;
}