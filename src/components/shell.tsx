import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronDown, Eye, KeyRound, LogOut, Menu, Bell, Settings, UserRound, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { HubNotificationToasts } from "@/components/hub-notification-toasts";
import { PageUsageTracker } from "@/components/page-usage-tracker";
import { NotificationBell } from "@/components/notification-bell";
import { ThemeSwitcher } from "@/components/design/theme-switcher";
import { HubGroupTabStrip } from "@/components/hub-group-tab-strip";
import { TrainingHubSidebarProvider } from "@/components/training/training-hub-sidebar-context";
import { useAuth } from "@/lib/auth";
import { firstTabPath, isHubNavGroupActive, visibleHubNavGroups } from "@/lib/hub-nav-groups";
import { clearLegacyTrainingHubSidebarStorage, isTrainingFocusPath } from "@/lib/training-focus-mode";
import { prefetchRoute } from "@/lib/route-prefetch";
import { cn } from "@/lib/utils";

function SidebarFooterCredit() {
  return (
    <p
      className="rounded-lg border border-primary/45 bg-primary/[0.04] px-2 py-2 text-center text-[10px] font-medium leading-tight text-foreground/90 select-none whitespace-nowrap dark:border-primary/55 dark:bg-primary/[0.08] dark:text-foreground/95"
      title="Designed and built from scratch for the KoinX Support Team — Ashish"
    >
      Built for KoinX Support 💙 — Ashish
    </p>
  );
}

function NavItems({ onNavigate }: { onNavigate?: () => void }) {
  const { can, effective } = useAuth();
  const queryClient = useQueryClient();
  const location = useLocation();
  const entries = visibleHubNavGroups(can);

  return (
    <nav className="flex flex-col gap-0.5">
      {entries.map(({ group }) => {
        const to = firstTabPath(group, can);
        const active = isHubNavGroupActive(group, location.pathname);
        const Icon = group.icon;
        return (
          <NavLink
            key={group.id}
            to={to}
            end={group.id === "home"}
            onClick={onNavigate}
            onMouseEnter={() => prefetchRoute(queryClient, to, { userId: effective?.id })}
            onFocus={() => prefetchRoute(queryClient, to, { userId: effective?.id })}
            className={cn(
              "group relative flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] motion-safe:transition-[background-color,color] motion-safe:duration-200",
              active
                ? "bg-sidebar-accent font-medium text-foreground before:absolute before:inset-y-1.5 before:left-0 before:w-0.5 before:rounded-full before:bg-primary"
                : "text-sidebar-foreground/90 hover:bg-sidebar-accent/55 hover:text-foreground",
            )}
          >
            <Icon
              className={cn(
                "size-4 shrink-0 text-foreground motion-safe:transition-opacity",
                active ? "opacity-90" : "opacity-65 group-hover:opacity-100",
              )}
            />
            <span className="min-w-0 flex-1 truncate">{group.label}</span>
          </NavLink>
        );
      })}
    </nav>
  );
}

function HubSidebarPanel({ onNavigate, className }: { onNavigate?: () => void; className?: string }) {
  return (
    <aside
      className={cn(
        "flex h-full w-[260px] max-w-[260px] flex-col border-r border-sidebar-border bg-sidebar",
        className,
      )}
    >
      <div className="shrink-0 border-b border-sidebar-border/80 bg-gradient-to-b from-primary/[0.04] to-transparent px-4 py-4">
        <p className="text-[11px] font-semibold tracking-[0.08em] text-primary">KoinX</p>
        <p className="text-[15px] font-semibold tracking-tight text-foreground">Support Operations</p>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-2 py-3">
        <NavItems onNavigate={onNavigate} />
      </div>
      <div className="shrink-0 border-t border-sidebar-border px-3 pt-3 pb-4">
        <SidebarFooterCredit />
      </div>
    </aside>
  );
}

function AccountMenu() {
  const { user, can, logout } = useAuth();
  const navigate = useNavigate();
  if (!user) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="my-1 flex max-w-[220px] items-center gap-2.5 rounded-xl border border-border/60 bg-card px-2 py-1.5 text-left shadow-[var(--shadow-card)] motion-safe:transition-[border-color,box-shadow] motion-safe:duration-200 hover:border-primary/20 hover:shadow-[var(--shadow-card-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-xs font-semibold text-primary-foreground">
            {user.name.slice(0, 1)}
          </span>
          <span className="min-w-0 hidden truncate text-sm font-medium text-foreground sm:block">{user.name}</span>
          <ChevronDown className="size-4 shrink-0 text-muted-foreground sm:hidden" aria-hidden />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel className="flex items-center gap-2.5 font-normal">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-xs font-semibold text-primary-foreground">
            {user.name.slice(0, 1)}
          </span>
          <span className="min-w-0 truncate text-sm font-medium text-foreground">{user.name}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => navigate("/account")}>
          <UserRound />
          Profile
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => navigate("/account/password")}>
          <KeyRound />
          Change password
        </DropdownMenuItem>
        {can("users.manage") ? (
          <DropdownMenuItem onClick={() => navigate("/admin/people")}>
            <Users />
            User management
          </DropdownMenuItem>
        ) : null}
        {can("notification_center.manage") ? (
          <DropdownMenuItem onClick={() => navigate("/admin/notification-settings")}>
            <Bell />
            Notification settings
          </DropdownMenuItem>
        ) : null}
        {can("notification_center.manage") ? (
          <DropdownMenuItem onClick={() => navigate("/admin/slack-settings")}>
            <Bell />
            Slack
          </DropdownMenuItem>
        ) : null}
        {user.roleKey === "admin" ? (
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              <Settings />
              Settings
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              <DropdownMenuItem onClick={() => navigate("/admin/responsibility-settings")}>
                Responsibilities
              </DropdownMenuItem>
              <DropdownMenuSub>
                <DropdownMenuSubTrigger>Reporting</DropdownMenuSubTrigger>
                <DropdownMenuSubContent>
                  <DropdownMenuItem onClick={() => navigate("/admin/reporting/page-usage")}>
                    Page usage
                  </DropdownMenuItem>
                </DropdownMenuSubContent>
              </DropdownMenuSub>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        ) : null}
        {can("view_as") ? (
          <DropdownMenuItem onClick={() => navigate("/view-as")}>
            <Eye />
            View as
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuSeparator />
        <div
          className="px-2 py-2"
          onPointerDown={(event) => event.preventDefault()}
          onKeyDown={(event) => event.stopPropagation()}
        >
          <ThemeSwitcher className="space-y-1.5" />
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={() => {
            logout();
            navigate("/login");
          }}
        >
          <LogOut />
          Log out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ShellInner({ children }: { children: ReactNode }) {
  const { viewAs, exitViewAs } = useAuth();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const trainingFocus = isTrainingFocusPath(location.pathname);
  const [overlayOpen, setOverlayOpen] = useState(false);
  const showTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const clearTimers = useCallback(() => {
    if (showTimer.current) clearTimeout(showTimer.current);
    if (hideTimer.current) clearTimeout(hideTimer.current);
  }, []);

  const scheduleShow = useCallback(() => {
    clearTimers();
    showTimer.current = setTimeout(() => setOverlayOpen(true), 150);
  }, [clearTimers]);

  const scheduleHide = useCallback(() => {
    clearTimers();
    hideTimer.current = setTimeout(() => setOverlayOpen(false), 300);
  }, [clearTimers]);

  const closeHubOverlay = useCallback(() => {
    clearTimers();
    setOverlayOpen(false);
  }, [clearTimers]);

  useEffect(() => {
    setOverlayOpen(false);
    clearTimers();
    if (isTrainingFocusPath(location.pathname)) {
      clearLegacyTrainingHubSidebarStorage();
    }
  }, [location.pathname, clearTimers]);

  useEffect(() => {
    if (!trainingFocus) {
      setOverlayOpen(false);
      clearTimers();
    }
  }, [trainingFocus, clearTimers]);

  const hubOverlayOpen = trainingFocus && overlayOpen;

  return (
    <div className={cn("min-h-svh bg-background", !trainingFocus && "lg:grid lg:grid-cols-[260px_1fr]")}>
      {!trainingFocus ? (
        <HubSidebarPanel className="sticky top-0 hidden h-svh max-h-svh lg:flex" />
      ) : (
        <>
          <div
            className="fixed left-0 top-0 z-[80] hidden h-svh w-3 lg:block"
            aria-hidden
            onMouseEnter={scheduleShow}
          />
          <div
            className={cn(
              "fixed left-0 top-0 z-[75] hidden h-svh w-[260px] max-w-[260px] motion-safe:transition-transform motion-safe:duration-200 motion-safe:ease-out lg:block",
              hubOverlayOpen ? "translate-x-0 shadow-[4px_0_24px_rgba(18,24,38,0.12)]" : "-translate-x-full pointer-events-none",
            )}
            onMouseEnter={() => {
              clearTimers();
              setOverlayOpen(true);
            }}
            onMouseLeave={scheduleHide}
          >
            <HubSidebarPanel className="h-full" onNavigate={closeHubOverlay} />
          </div>
        </>
      )}

      <div className="app-atmosphere flex min-w-0 flex-col">
        {viewAs ? (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-primary/20 bg-primary px-4 py-2 text-primary-foreground md:px-8">
            <p className="text-xs font-semibold tracking-wide sm:text-sm">
              Viewing as {viewAs.name} · {viewAs.roleName} · read only
            </p>
            <Button variant="secondary" size="sm" onClick={() => void exitViewAs()}>
              Exit view
            </Button>
          </div>
        ) : null}
        <header
          className={cn(
            "sticky top-0 z-30 flex h-16 min-h-[64px] shrink-0 items-center gap-3 border-b border-border bg-background px-4 md:px-6",
            !trainingFocus &&
              "border-border/70 bg-card/80 shadow-[0_1px_0_0_rgb(0_0_0/0.03)] backdrop-blur-md supports-[backdrop-filter]:bg-card/75 dark:shadow-none",
          )}
        >
          <Button variant="outline" size="icon" className="lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu" title="Open menu">
            <Menu />
          </Button>
          <div className="min-w-0 flex-1">
            {!trainingFocus ? <p className="truncate text-xs text-muted-foreground">Support Operations</p> : null}
          </div>
          <div className="my-1 flex items-center">
            <NotificationBell />
          </div>
          <AccountMenu />
        </header>
        {!trainingFocus ? <HubGroupTabStrip /> : null}
        <HubNotificationToasts />
        <main
          className={cn(
            "w-full",
            trainingFocus ? "max-w-none p-0 pt-6" : "mx-auto max-w-[1440px] px-4 py-6 md:px-8 md:py-8",
          )}
        >
          {children}
        </main>
      </div>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" className="w-[280px] bg-sidebar p-0">
          <div className="border-b border-sidebar-border px-4 py-4">
            <SheetTitle className="text-left text-sm font-semibold">KoinX Support Operations</SheetTitle>
          </div>
          <div className="flex max-h-[min(70vh,520px)] flex-col overflow-y-auto px-2 py-3">
            <NavItems onNavigate={() => setOpen(false)} />
          </div>
          <div className="border-t border-sidebar-border p-3">
            <SidebarFooterCredit />
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  return (
    <TrainingHubSidebarProvider>
      <PageUsageTracker />
      <ShellInner>{children}</ShellInner>
    </TrainingHubSidebarProvider>
  );
}