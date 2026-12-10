import type { ReactNode } from "react";
import { CallAnalyticsExotelSyncPanel, type ExotelSyncStatus } from "@/components/call-analytics-exotel-sync-panel";
import { incrementalPhaseRunHistoryLabel } from "@/lib/support-analytics-incremental-phase";
import { buildSchedulerAttention } from "@/lib/support-analytics-scheduler-diagnostics";
import { cn } from "@/lib/utils";

type FreshnessDisplay = {
  lastSuccessfulSyncLabelIst?: string | null;
  lastSuccessfulSyncTrigger?: string | null;
  lastSyncType?: string | null;
  nextScheduledLabelIst?: string | null;
  latestScheduledLabelIst?: string | null;
  latestScheduledFinishedLabelIst?: string | null;
  latestScheduledStatus?: string | null;
  schedulerFreshnessWarning?: string | null;
  schedulerSecretConfiguredOnServer?: boolean;
};

function syncTriggerLabel(trigger?: string | null) {
  switch (trigger) {
    case "scheduled":
      return "Automatic";
    case "manual":
      return "Manual";
    case "external":
      return "External";
    default:
      return "—";
  }
}

function scheduledAttemptLabel(status?: string | null) {
  switch (status) {
    case "success":
      return "Succeeded";
    case "partial":
      return "Partial";
    case "failed":
      return "Failed";
    case "skipped":
      return "Skipped";
    case "running":
      return "Running";
    default:
      return status || "Not recorded";
  }
}

/** Sync history body (shown in header popover). */
type PresenceHealthAgent = {
  name: string;
  lastPresenceRefreshAt: string | null;
  currentLabel: string | null;
};

export type PresenceHealth = {
  presenceSkippedRuns: number;
  partialRuns: number;
  consecutiveScheduledPresenceSkip: number;
  scheduledRunCount: number;
  agents: PresenceHealthAgent[];
};

export function SupportAnalyticsSchedulerStatusPanel({
  display,
  inOperationalWindow,
  ticketsStored,
  lastSyncTicketIncrementalPhase,
  exotelSync,
  presenceHealth,
}: {
  display?: FreshnessDisplay | null;
  inOperationalWindow?: boolean;
  ticketsStored?: number;
  lastSyncTicketIncrementalPhase?: string | null;
  exotelSync?: ExotelSyncStatus | null;
  presenceHealth?: PresenceHealth | null;
}) {
  if (!display) return null;

  const inWindow = Boolean(inOperationalWindow);
  buildSchedulerAttention({
    secretConfigured: display.schedulerSecretConfiguredOnServer !== false,
    inOperationalWindow: inWindow,
    lastScheduledRecorded: Boolean(display.latestScheduledLabelIst),
    lastScheduledStatus: display.latestScheduledStatus,
    freshnessWarning: display.schedulerFreshnessWarning,
  });

  const lastSyncTrigger = syncTriggerLabel(
    display.lastSuccessfulSyncTrigger ?? display.lastSyncType,
  );
  const lastAuto =
    display.latestScheduledLabelIst != null
      ? `${display.latestScheduledLabelIst} · ${scheduledAttemptLabel(display.latestScheduledStatus)}`
      : "Not recorded";
  const lastRunPhaseLabel = incrementalPhaseRunHistoryLabel(lastSyncTicketIncrementalPhase);

  return (
    <div className="px-1 py-1">
      <dl className="grid gap-x-6 gap-y-2 text-xs sm:grid-cols-2 lg:grid-cols-4">
        <SyncDetailRow label="Last successful sync">
          {display.lastSuccessfulSyncLabelIst || "—"}
          {lastSyncTrigger !== "—" ? (
            <span className="font-normal text-muted-foreground"> ({lastSyncTrigger})</span>
          ) : null}
        </SyncDetailRow>
        <SyncDetailRow label="Last automatic attempt">
          {lastAuto}
        </SyncDetailRow>
        {lastRunPhaseLabel ? (
          <SyncDetailRow label="Last sync ticket pass">{lastRunPhaseLabel}</SyncDetailRow>
        ) : null}
        <SyncDetailRow label="Next expected slot">
          {display.nextScheduledLabelIst ? `${display.nextScheduledLabelIst} IST` : "—"}
        </SyncDetailRow>
        {typeof ticketsStored === "number" ? (
          <SyncDetailRow label="Tickets in Live store">
            <span className="tabular-nums">{ticketsStored.toLocaleString()}</span>
          </SyncDetailRow>
        ) : null}
      </dl>
      {presenceHealth ? (
        <div className="mt-3 space-y-2 border-t border-border pt-3">
          <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
            Agent presence sync (7d)
          </p>
          <dl className="grid gap-x-6 gap-y-2 text-xs sm:grid-cols-2 lg:grid-cols-4">
            <SyncDetailRow label="Scheduled runs skipped presence">
              <span className="tabular-nums">
                {presenceHealth.presenceSkippedRuns} / {presenceHealth.scheduledRunCount}
              </span>
            </SyncDetailRow>
            <SyncDetailRow label="Partial Freshdesk runs">
              <span className="tabular-nums">{presenceHealth.partialRuns}</span>
            </SyncDetailRow>
            <SyncDetailRow label="Consecutive presence skips">
              <span
                className={cn(
                  "tabular-nums",
                  presenceHealth.consecutiveScheduledPresenceSkip >= 2 && "text-destructive",
                )}
              >
                {presenceHealth.consecutiveScheduledPresenceSkip}
              </span>
            </SyncDetailRow>
          </dl>
          <details className="text-xs">
            <summary className="cursor-pointer text-muted-foreground hover:text-foreground">
              Per-agent last presence poll
            </summary>
            <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto text-[11px]">
              {presenceHealth.agents.map((a) => (
                <li key={a.name} className="flex justify-between gap-2">
                  <span className="truncate">{a.name}</span>
                  <span className="shrink-0 tabular-nums text-muted-foreground">
                    {a.lastPresenceRefreshAt
                      ? new Date(a.lastPresenceRefreshAt).toLocaleTimeString("en-IN", {
                          hour: "numeric",
                          minute: "2-digit",
                          timeZone: "Asia/Kolkata",
                        })
                      : "—"}
                  </span>
                </li>
              ))}
            </ul>
          </details>
        </div>
      ) : null}
      {exotelSync ? <CallAnalyticsExotelSyncPanel status={exotelSync} /> : null}
    </div>
  );
}

function SyncDetailRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className={cn("mt-0.5 font-medium text-foreground")}>{children}</dd>
    </div>
  );
}
