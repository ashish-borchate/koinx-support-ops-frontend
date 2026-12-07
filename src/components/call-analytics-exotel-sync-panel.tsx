import { cn } from "@/lib/utils";

export type ExotelSyncRun = {
  id: string;
  mode: "live" | "nightly";
  trigger: "scheduled" | "manual" | "bundled";
  status: "success" | "failed" | "skipped";
  startedAt: string;
  finishedAt: string;
  fetched: number;
  upserted: number;
  durationMs: number;
  error?: string;
  skipped?: boolean;
};

export type ExotelSyncStatus = {
  lastSuccessAt: string | null;
  lastAttemptAt: string | null;
  lastError: string | null;
  consecutiveFailures: number;
  lastUpserted: number;
  enabled: boolean;
  externalScheduler: boolean;
  runs: ExotelSyncRun[];
  nightlyRuns?: ExotelSyncRun[];
  lastNightlyReconciliation?: ExotelSyncRun | null;
};

function labelIst(iso: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "short", timeStyle: "short" });
}

function statusLabel(run: ExotelSyncRun) {
  if (run.skipped || run.status === "skipped") {
    if (run.error?.startsWith("auth_failed")) return "Skipped (auth)";
    if (run.error?.startsWith("scheduler_not_configured")) return "Skipped (no secret)";
    if (run.error === "lock_held") return "Skipped (busy)";
    return "Skipped";
  }
  if (run.status === "success") return "Success";
  if (run.status === "failed") return "Failed";
  return run.status;
}

export function CallAnalyticsExotelSyncPanel({ status }: { status: ExotelSyncStatus | null | undefined }) {
  if (!status) return null;

  const latest = status.runs[0];
  const lastNightly = status.lastNightlyReconciliation ?? status.nightlyRuns?.[0] ?? null;

  return (
    <div className="space-y-3 border-t border-border pt-3">
      {lastNightly ? (
        <p className="text-xs font-medium leading-snug">
          Last nightly reconciliation: {labelIst(lastNightly.startedAt)} · {statusLabel(lastNightly)} ·{" "}
          {lastNightly.fetched} calls
        </p>
      ) : (
        <p className="text-xs text-muted-foreground">Last nightly reconciliation: not recorded yet</p>
      )}
      <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Exotel call sync</p>
      <dl className="grid gap-x-4 gap-y-2 text-xs sm:grid-cols-2">
        <div>
          <dt className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">Last success</dt>
          <dd className="mt-0.5 font-medium">{labelIst(status.lastSuccessAt)}</dd>
        </div>
        <div>
          <dt className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">Last attempt</dt>
          <dd className="mt-0.5 font-medium">{labelIst(status.lastAttemptAt)}</dd>
        </div>
        <div>
          <dt className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">Scheduler</dt>
          <dd className="mt-0.5 font-medium">{status.externalScheduler ? "Cloudflare Worker" : "In-process (dev)"}</dd>
        </div>
        {status.lastError ? (
          <div className="sm:col-span-2">
            <dt className="text-[10px] font-medium uppercase tracking-wide text-destructive">Last error</dt>
            <dd className="mt-0.5 text-destructive">{status.lastError}</dd>
          </div>
        ) : null}
      </dl>
      {status.runs.length ? (
        <div className="overflow-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b text-left text-muted-foreground">
                <th className="py-1 pr-2">When (IST)</th>
                <th className="py-1 pr-2">Mode</th>
                <th className="py-1 pr-2">Trigger</th>
                <th className="py-1 pr-2">Status</th>
                <th className="py-1 pr-2">Upserted</th>
              </tr>
            </thead>
            <tbody>
              {status.runs.slice(0, 8).map((run) => (
                <tr key={run.id} className="border-b border-border/40">
                  <td className="py-1 pr-2 whitespace-nowrap tabular-nums">{labelIst(run.startedAt)}</td>
                  <td className="py-1 pr-2 capitalize">{run.mode}</td>
                  <td className="py-1 pr-2 capitalize">{run.trigger}</td>
                  <td
                    className={cn(
                      "py-1 pr-2",
                      run.status === "failed" && "text-destructive",
                      (run.skipped || run.status === "skipped") && "text-muted-foreground",
                    )}
                  >
                    {statusLabel(run)}
                    {run.error && (run.skipped || run.status === "skipped") ? (
                      <span className="block text-[10px] font-normal text-muted-foreground">{run.error}</span>
                    ) : null}
                  </td>
                  <td className="py-1 pr-2 tabular-nums">{run.upserted}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">No Exotel sync runs recorded yet.</p>
      )}
      {latest?.error && latest.status === "failed" ? (
        <p className="text-xs text-destructive">Latest run: {latest.error}</p>
      ) : null}
    </div>
  );
}