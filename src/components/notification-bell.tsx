import { Link } from "react-router-dom";
import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatWhen } from "@/lib/format";
import {
  groupNotificationsByTab,
  NOTIFICATION_BELL_TABS,
  notificationListSectionForTab,
  type NotificationTabId,
} from "@/lib/notification-sections";
import { cn } from "@/lib/utils";

type NotificationRow = {
  id: string;
  notificationType: string;
  title: string;
  message: string;
  priority: string;
  status: string;
  readAt: string | null;
  actionRequired: boolean;
  destinationUrl: string;
  createdAt: string;
};

const PER_TAB = 8;

function priorityClass(priority: string) {
  if (priority === "critical") return "text-destructive";
  if (priority === "important") return "text-amber-600 dark:text-amber-400";
  return "text-muted-foreground";
}

function tabViewAllHref(tab: NotificationTabId) {
  const section = notificationListSectionForTab(tab);
  return section === "all" ? "/notifications" : `/notifications?section=${section}`;
}

export function NotificationBell() {
  const { can, viewAs } = useAuth();
  const queryClient = useQueryClient();
  const enabled = can("notification_center.view_own") || can("notification_center.view_team");
  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<NotificationTabId>("product_guides");

  const unreadQ = useQuery({
    queryKey: ["notifications-unread-count"],
    queryFn: () => api<{ count: number }>("/api/notifications/unread-count"),
    enabled,
    refetchInterval: 60_000,
  });

  const recentQ = useQuery({
    queryKey: ["notifications-recent"],
    queryFn: () =>
      api<{ items: NotificationRow[]; unread: number }>("/api/notifications?limit=60&status=open"),
    enabled,
    refetchInterval: 60_000,
  });

  const groupedByTab = useMemo(
    () => groupNotificationsByTab(recentQ.data?.items ?? []),
    [recentQ.data?.items],
  );

  useEffect(() => {
    if (!open) return;
    const firstWithItems = NOTIFICATION_BELL_TABS.find((tab) => groupedByTab[tab.id].length > 0);
    setActiveTab(firstWithItems?.id ?? "product_guides");
  }, [open, groupedByTab]);

  if (!enabled) return null;

  const count = unreadQ.data?.count ?? 0;
  const readOnly = Boolean(viewAs);
  const tabRows = groupedByTab[activeTab];
  const visible = tabRows.slice(0, PER_TAB);
  const overflow = tabRows.length - visible.length;
  const hasAny = NOTIFICATION_BELL_TABS.some((tab) => groupedByTab[tab.id].length > 0);

  async function markRead(id: string) {
    if (readOnly) return;
    await api(`/api/notifications/${id}/read`, { method: "POST" });
    await queryClient.invalidateQueries({ queryKey: ["notifications-unread-count"] });
    await queryClient.invalidateQueries({ queryKey: ["notifications-recent"] });
    await queryClient.invalidateQueries({ queryKey: ["notifications-list"] });
  }

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="icon" className="relative" aria-label="Notifications" title="Notifications">
          <Bell className="size-4" />
          {count > 0 ? (
            <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground">
              {count > 99 ? "99+" : count}
            </span>
          ) : null}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="max-h-[min(70vh,520px)] w-[min(100vw-2rem,400px)] overflow-hidden p-0">
        <div className="sticky top-0 z-10 border-b bg-popover">
          <div className="flex items-center justify-between gap-2 px-3 py-2">
            <span className="text-sm font-semibold">Notifications</span>
            <Link to="/notifications" className="text-xs font-normal text-primary hover:underline">
              View all
            </Link>
          </div>
          <div
            className="flex gap-0 overflow-x-auto border-t border-border/60 px-1"
            role="tablist"
            aria-label="Notification categories"
          >
            {NOTIFICATION_BELL_TABS.map((tab) => {
              const tabCount = groupedByTab[tab.id].length;
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  className={cn(
                    "shrink-0 border-b-2 px-2.5 py-2 text-[11px] font-medium whitespace-nowrap transition-colors -mb-px",
                    selected
                      ? "border-primary text-foreground"
                      : "border-transparent text-muted-foreground hover:text-foreground",
                  )}
                  onPointerDown={(event) => event.preventDefault()}
                  onClick={() => setActiveTab(tab.id)}
                >
                  {tab.label}
                  {tabCount > 0 ? (
                    <span className="ml-1 font-normal tabular-nums text-muted-foreground">({tabCount})</span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>

        <div className="max-h-[min(52vh,420px)] overflow-y-auto">
          {!hasAny ? (
            <p className="px-3 py-6 text-center text-sm text-muted-foreground">No open notifications.</p>
          ) : tabRows.length === 0 ? (
            <p className="px-3 py-6 text-center text-sm text-muted-foreground">
              No open notifications in this category.
            </p>
          ) : (
            <div className="py-1">
              {overflow > 0 ? (
                <div className="flex justify-end px-3 py-1">
                  <Link
                    to={tabViewAllHref(activeTab)}
                    className="text-[10px] text-primary hover:underline"
                    onClick={(event) => event.stopPropagation()}
                  >
                    +{overflow} more
                  </Link>
                </div>
              ) : null}
              {visible.map((row) => (
                <DropdownMenuItem key={row.id} className="flex flex-col items-start gap-1 rounded-none py-2" asChild>
                  <Link
                    to={row.destinationUrl || "/notifications"}
                    onClick={() => void markRead(row.id)}
                    className="w-full cursor-pointer"
                  >
                    <span className={cn("text-xs font-medium uppercase", priorityClass(row.priority))}>
                      {row.priority}
                    </span>
                    <span className="font-medium leading-snug">{row.title}</span>
                    {row.message ? (
                      <span className="line-clamp-2 text-xs text-muted-foreground">{row.message}</span>
                    ) : null}
                    <span className="text-[11px] text-muted-foreground">{formatWhen(row.createdAt)}</span>
                  </Link>
                </DropdownMenuItem>
              ))}
              {tabRows.length > 0 ? (
                <div className="px-3 py-2">
                  <Link
                    to={tabViewAllHref(activeTab)}
                    className="text-xs text-primary hover:underline"
                    onClick={(event) => event.stopPropagation()}
                  >
                    View all in {NOTIFICATION_BELL_TABS.find((t) => t.id === activeTab)?.label}
                  </Link>
                </div>
              ) : null}
            </div>
          )}
        </div>

        {can("notification_center.view_team") ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link to="/performance-center?focus=attention">Needs attention</Link>
            </DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}