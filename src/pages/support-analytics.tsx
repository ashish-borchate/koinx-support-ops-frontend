import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useIsFetching, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { hubUnderlineNavClass, hubUnderlineTabClass } from "@/components/design/hub-tab-styles";
import { ErrorBlock, LoadingBlock, PageHeader } from "@/components/bits";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { STALE } from "@/lib/query-client";
import {
  isSupportAnalyticsLivePollQuery,
  useSupportAnalyticsLivePolling,
} from "@/lib/support-analytics-live-polling";
import { useAuth } from "@/lib/auth";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { SupportAnalyticsLiveAgentWorkload } from "@/components/support-analytics/live-agent-workload";
import { PresencePolicyHeaderButton } from "@/components/support-analytics/presence-settings-panel";
import { SupportAnalyticsLiveGroupWorkload } from "@/components/support-analytics/live-group-workload";
import { LIVE_WORKLOAD_EXPLORER_NOTES } from "@/components/support-analytics/live-workload-shared";
import {
  SupportAnalyticsSchedulerStatusPanel,
  type PresenceHealth,
} from "@/components/support-analytics/scheduler-status-panel";
import { SupportAnalyticsCsatPanel } from "@/components/support-analytics/support-analytics-csat-panel";
import { SupportAnalyticsAgentActivityPanel } from "@/components/support-analytics/support-analytics-agent-activity-panel";
import { SupportAnalyticsHistoricalDataAdmin } from "@/components/support-analytics/support-analytics-historical-data-admin";
import type { LiveMetricDefinition } from "@/components/support-analytics/live-metric-info";
import { LiveBacklogHeroTiles } from "@/components/support-analytics/live-backlog-hero-tiles";
import { SupportAnalyticsLiveFrtPanel } from "@/components/support-analytics/live-frt-panel";
import { SupportAnalyticsControlPanel } from "@/components/support-analytics/support-analytics-control-panel";
import { SupportSyncChip } from "@/components/support-analytics/support-sync-chip";
import {
  SupportAnalyticsTicketExplorerModal,
  type SupportAnalyticsTicketExplorerRequest,
} from "@/components/support-analytics/ticket-explorer-modal";

type DurationMetric = {
  available: boolean;
  count: number;
  averageMs: number | null;
  medianMs: number | null;
  note: string;
};

type OverviewPayload = {
  range: { from: string; to: string; timezone: string; source?: string };
  compare: unknown;
  freshness: {
    lastSuccessfulTicketSyncAt: string | null;
    ticketsStored: number;
    coverageNote: string;
    lastError: string;
    partialBackfill: boolean;
    lastSyncStatus: string | null;
    lastSyncMessage: string | null;
    lastScheduledAttempt?: {
      status?: string;
      message?: string;
      labelIst?: string | null;
    } | null;
    schedule?: {
      nextScheduledLabelIst?: string;
      inQuietHours?: boolean;
    };
    ticketIncrementalPhase?: string;
    lastSyncTicketIncrementalPhase?: string;
    display?: {
      status?: string;
      lastSuccessfulSyncLabelIst?: string | null;
      lastSuccessfulSyncTrigger?: string | null;
      lastSyncType?: string | null;
      nextScheduledLabelIst?: string | null;
      latestScheduledStatus?: string | null;
      latestScheduledLabelIst?: string | null;
      latestScheduledFinishedLabelIst?: string | null;
      latestScheduledMessage?: string | null;
      latestScheduledSkipReason?: string | null;
      schedulerFreshnessWarning?: string | null;
      schedulerSecretConfiguredOnServer?: boolean;
    };
    scheduler?: {
      secretConfiguredOnServer?: boolean;
      freshnessWarning?: string | null;
    };
  };
  periodActivity: {
    ticketsCreated: number;
    ticketsResolved: number;
    firstResponseTime: DurationMetric;
    resolutionTime: DurationMetric & { resolutionTimestampPolicy?: string };
  };
  snapshot: {
    label: string;
    metrics: {
      backlogOpen: number;
      statusOpen: number;
      waitingOnCustomer: number;
      pending: number;
      assignedToAi?: number;
      unassigned: number;
      overdueResolution: number;
      highUrgent: number;
      overdueFirstResponse: number;
      frBreachingSoon: number;
      backlogOther: number;
      backlogOtherStatuses: { id: number; label: string; count: number }[];
      unassignedOpen: number;
    };
    breakdown: {
      byStatus: { id: number; label: string; count: number }[];
      byPriority: { id: number; label: string; count: number }[];
    };
  };
  definitions: { id: string; label: string; description: string; kind: string; notes?: string }[];
};

function definitionFromApi(
  definitions: OverviewPayload["definitions"],
  id: string,
  fallback: LiveMetricDefinition,
): LiveMetricDefinition {
  const row = definitions.find((d) => d.id === id);
  if (!row) return fallback;
  const description = row.description?.trim() ? row.description : fallback.description;
  return {
    label: row.label?.trim() ? row.label : fallback.label,
    description,
    kind: row.kind?.trim() ? row.kind : fallback.kind,
    notes: fallback.notes ?? row.notes,
  };
}

const SNAPSHOT_FALLBACKS: Record<string, LiveMetricDefinition> = {
  status_open: {
    label: "Open",
    kind: "snapshot",
    description: "Tickets in Freshdesk status Open (2) among synced backlog at the latest snapshot.",
  },
  waiting: {
    label: "Waiting on customer",
    kind: "snapshot",
    description: "Tickets in Freshdesk status Waiting on Customer (6) among synced backlog.",
  },
  high_urgent: {
    label: "High / urgent priority",
    kind: "snapshot",
    description:
      "Backlog tickets with Freshdesk priority High (3) or Urgent (4). Overlaps status counts — not added into total backlog twice.",
  },
};

export function SupportAnalyticsPage() {
  const { can, canMutate, readOnly } = useAuth();
  const qc = useQueryClient();
  const [explorerRequest, setExplorerRequest] = useState<SupportAnalyticsTicketExplorerRequest | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const tabFromUrl = searchParams.get("tab");
  const mainTab: "live" | "workload" | "activity" | "csat" =
    tabFromUrl === "workload" || tabFromUrl === "activity" || tabFromUrl === "csat" || tabFromUrl === "live"
      ? tabFromUrl
      : "live";
  const setMainTab = (v: "live" | "workload" | "activity" | "csat") => {
    const next = new URLSearchParams(searchParams);
    if (v === "live") next.delete("tab");
    else next.set("tab", v);
    setSearchParams(next, { replace: true });
  };
  const [syncDetailsOpen, setSyncDetailsOpen] = useState(false);
  const [presencePolicyOpen, setPresencePolicyOpen] = useState(false);
  const [historicalManageOpen, setHistoricalManageOpen] = useState(false);

  const livePollingActive = mainTab === "live" || mainTab === "workload";
  const { refreshLiveQueries } = useSupportAnalyticsLivePolling(livePollingActive);
  const prevMainTab = useRef(mainTab);
  useEffect(() => {
    if ((mainTab === "live" || mainTab === "workload") && prevMainTab.current !== mainTab) {
      void refreshLiveQueries();
    }
    prevMainTab.current = mainTab;
  }, [mainTab, refreshLiveQueries]);
  const liveBackgroundFetching = useIsFetching({
    predicate: (query) => livePollingActive && isSupportAnalyticsLivePollQuery(query),
  });

  const overview = useQuery({
    queryKey: ["support-analytics", "overview"],
    queryFn: () => api<OverviewPayload>("/api/support-analytics/overview"),
    staleTime: STALE.operational,
  });

  const data = overview.data;

  const syncStatus = useQuery({
    queryKey: ["support-analytics", "sync-status"],
    queryFn: () => api<Record<string, unknown>>("/api/support-analytics/sync/status"),
    staleTime: 15_000,
  });

  const syncRun = useMutation({
    mutationFn: () =>
      api<{ run: { status: string; message: string } }>("/api/support-analytics/sync/run", { method: "POST" }),
    onSuccess: (payload) => {
      qc.invalidateQueries({ queryKey: ["support-analytics"] });
      qc.invalidateQueries({ queryKey: ["call-analytics-sync-status"] });
      void syncStatus.refetch();
      const run = payload?.run;
      if (run?.message) {
        toast.success(
          run.status === "success" || run.status === "partial" ? run.message : `Sync ${run.status}: ${run.message}`,
        );
      } else {
        toast.success("Freshdesk sync finished");
      }
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Freshdesk sync failed");
    },
  });

  function openLiveTickets(title: string, kind: string, extra: Record<string, string> = {}) {
    setExplorerRequest({
      source: "live",
      title,
      exportFileName: `live-${kind}.csv`,
      queryParams: { kind, limit: "500", ...extra },
    });
  }

  const canSync = canMutate("support_analytics.sync");
  const canViewExotelSync = can("call_analytics.view_team");
  const canPresencePolicy = can("support_analytics.presence.manage_settings");
  const canHistoricalImport = can("support_analytics.import") && !readOnly;
  const syncPreviewInViewAs = readOnly && can("support_analytics.sync") && mainTab === "live";
  const freshness = data?.freshness;
  const definitions = data?.definitions ?? [];
  const overviewErrorMessage =
    overview.error instanceof Error && overview.error.message
      ? overview.error.message
      : "Could not load Support Analytics.";
  const syncErrorMessage =
    syncRun.error instanceof Error && syncRun.error.message
      ? syncRun.error.message
      : "Freshdesk sync failed.";

  const showSyncHistory = mainTab === "live" && Boolean(freshness?.display);
  const exotelSyncStatus = useQuery({
    queryKey: ["call-analytics-sync-status"],
    queryFn: () => api<import("@/components/call-analytics-exotel-sync-panel").ExotelSyncStatus>("/api/call-analytics/sync/status"),
    enabled: showSyncHistory && canViewExotelSync,
    staleTime: STALE.operational,
  });
  const metricDefinitions = useMemo(() => {
    const map: Record<string, LiveMetricDefinition> = {};
    for (const d of definitions) {
      map[d.id] = { label: d.label, description: d.description, kind: d.kind, notes: d.notes };
    }
    return map;
  }, [definitions]);

  const showControlPanel =
    canSync || syncPreviewInViewAs || showSyncHistory || canPresencePolicy || canHistoricalImport;

  return (
    <div className="space-y-4 p-4 pb-10 sm:p-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 flex-1">
          <PageHeader
            eyebrow="Operations"
            title="Support Analytics"
            description="Freshdesk operations — separate from official KPI Performance."
            className="mb-0"
          />
        </div>
        <div className="flex shrink-0 items-center justify-end gap-2">
          <SupportSyncChip
            syncing={syncRun.isPending}
            incrementalPhase={freshness?.ticketIncrementalPhase}
            lastSuccessAt={freshness?.lastSuccessfulTicketSyncAt ?? null}
            className="inline-flex h-9 items-center px-3 text-xs leading-none"
          />
          {showControlPanel ? (
            <SupportAnalyticsControlPanel
              canSync={canSync && !syncPreviewInViewAs}
              syncPending={syncRun.isPending}
              onSync={() => syncRun.mutate()}
              canSyncHistory={showSyncHistory}
              onSyncHistory={() => setSyncDetailsOpen(true)}
              canPresencePolicy={canPresencePolicy}
              onPresencePolicy={() => setPresencePolicyOpen(true)}
              canHistorical={canHistoricalImport}
              onManageHistorical={() => setHistoricalManageOpen(true)}
            />
          ) : null}
        </div>
      </header>

      {showSyncHistory ? (
        <Dialog open={syncDetailsOpen} onOpenChange={setSyncDetailsOpen}>
          <DialogContent className="max-w-lg">
            {freshness?.display ? (
              <SupportAnalyticsSchedulerStatusPanel
                display={freshness.display}
                inOperationalWindow={freshness.schedule?.inQuietHours === false}
                ticketsStored={freshness.ticketsStored}
                lastSyncTicketIncrementalPhase={freshness.lastSyncTicketIncrementalPhase}
                exotelSync={exotelSyncStatus.data ?? null}
                presenceHealth={(freshness as { presenceHealth?: PresenceHealth } | undefined)?.presenceHealth ?? null}
              />
            ) : null}
          </DialogContent>
        </Dialog>
      ) : null}
      {canPresencePolicy ? (
        <PresencePolicyHeaderButton showTrigger={false} open={presencePolicyOpen} onOpenChange={setPresencePolicyOpen} />
      ) : null}
      {canHistoricalImport ? (
        <SupportAnalyticsHistoricalDataAdmin
          showHeaderButton={false}
          manageOpen={historicalManageOpen}
          onManageOpenChange={setHistoricalManageOpen}
        />
      ) : null}

      <Tabs
        value={mainTab}
        onValueChange={(v) => setMainTab(v as "live" | "workload" | "activity" | "csat")}
        className="gap-4"
      >
        <nav className={hubUnderlineNavClass} aria-label="Analytics mode">
          {(
            [
              { id: "live" as const, label: "Live Sync" },
              { id: "workload" as const, label: "Agent Workload" },
              { id: "activity" as const, label: "Agent activity" },
              { id: "csat" as const, label: "CSAT" },
            ] as const
          ).map((mode) => (
            <button
              key={mode.id}
              type="button"
              aria-pressed={mainTab === mode.id}
              onClick={() => setMainTab(mode.id)}
              className={hubUnderlineTabClass(mainTab === mode.id)}
            >
              {mode.label}
            </button>
          ))}
        </nav>
        <TabsContent value="workload" className="mt-4 space-y-4">
          {liveBackgroundFetching > 0 ? (
            <p className="text-xs text-muted-foreground" aria-live="polite">
              Refreshing workload data…
            </p>
          ) : null}
          <SupportAnalyticsLiveAgentWorkload onExplore={setExplorerRequest} showSectionTitle={false} />
          <SupportAnalyticsTicketExplorerModal request={explorerRequest} onClose={() => setExplorerRequest(null)} />
        </TabsContent>
        <TabsContent value="activity" className="mt-4">
          <SupportAnalyticsAgentActivityPanel />
        </TabsContent>
        <TabsContent value="csat" className="mt-4">
          <SupportAnalyticsCsatPanel />
        </TabsContent>
        <TabsContent value="live" className="mt-0 space-y-4">
          {liveBackgroundFetching > 0 && overview.data ? (
            <p className="text-xs text-muted-foreground" aria-live="polite">
              Refreshing live data…
            </p>
          ) : null}
          {syncRun.isError ? (
            <div className="rounded-lg border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm text-destructive">
              <p className="font-medium">Sync failed</p>
              <p className="mt-1">{syncErrorMessage}</p>
            </div>
          ) : null}

          {overview.isLoading ? <LoadingBlock label="Loading analytics…" /> : null}
          {overview.isError ? <ErrorBlock message={overviewErrorMessage} /> : null}

          {data ? (
            <>
              <LiveBacklogHeroTiles
                metrics={{
                  backlogOpen: data.snapshot.metrics.backlogOpen,
                  statusOpen: data.snapshot.metrics.statusOpen,
                  waitingOnCustomer: data.snapshot.metrics.waitingOnCustomer,
                  backlogOther: data.snapshot.metrics.backlogOther ?? 0,
                  backlogOtherStatuses: data.snapshot.metrics.backlogOtherStatuses ?? [],
                  unassignedOpen: data.snapshot.metrics.unassignedOpen ?? 0,
                  overdueFirstResponse: data.snapshot.metrics.overdueFirstResponse,
                  frBreachingSoon: data.snapshot.metrics.frBreachingSoon ?? 0,
                }}
                definitions={{
                  ...metricDefinitions,
                  backlog_open: definitionFromApi(definitions, "backlog_open", {
                    label: "Total backlog",
                    kind: "snapshot",
                    description: "Unresolved workload statuses in the Live store.",
                    notes: LIVE_WORKLOAD_EXPLORER_NOTES,
                  }),
                  status_open: definitionFromApi(definitions, "status_open", SNAPSHOT_FALLBACKS.status_open),
                  waiting: definitionFromApi(definitions, "waiting", SNAPSHOT_FALLBACKS.waiting),
                }}
                onDrill={(title, kind) => openLiveTickets(title, kind)}
              />
              <SupportAnalyticsLiveFrtPanel />
              {(data.snapshot.metrics.assignedToAi ?? 0) > 0 ? (
                <p className="text-xs text-muted-foreground">
                  Assigned to AI:{" "}
                  <button
                    type="button"
                    className="font-medium text-primary hover:underline"
                    onClick={() => openLiveTickets("Assigned to AI", "assigned_to_ai")}
                  >
                    {data.snapshot.metrics.assignedToAi}
                  </button>
                </p>
              ) : null}
              <SupportAnalyticsLiveGroupWorkload onExplore={setExplorerRequest} />
            </>
          ) : null}

          <SupportAnalyticsTicketExplorerModal request={explorerRequest} onClose={() => setExplorerRequest(null)} />

          {syncRun.data?.run ? (
            <p className="text-xs text-muted-foreground">
              Manual sync: {syncRun.data.run.status} — {syncRun.data.run.message}
            </p>
          ) : null}
        </TabsContent>
      </Tabs>
    </div>
  );
}
