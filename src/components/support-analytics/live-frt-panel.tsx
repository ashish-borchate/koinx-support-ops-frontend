import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import { ErrorBlock, LoadingBlock } from "@/components/bits";
import { api } from "@/lib/api";
import { STALE } from "@/lib/query-client";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";

type LiveFrtTicketRow = {
  freshdeskId: number;
  displayId: number | null;
  subject: string | null;
  url: string;
  agentName: string;
  groupName: string;
  frDueBy: string;
  msToFrDue: number;
};

type DailyFrtStats = {
  dateIst: string;
  firstResponses: number;
  onTimePercent: number | null;
  medianFrtMs: number | null;
  note: string;
};

type LiveFrtPanelPayload = {
  breachingSoon: LiveFrtTicketRow[];
  overdue: LiveFrtTicketRow[];
  frtStats: { today: DailyFrtStats; yesterday: DailyFrtStats };
};

function formatDurationShort(ms: number): string {
  const abs = Math.abs(ms);
  const mins = Math.round(abs / 60_000);
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

function formatPercent(n: number | null): string {
  if (n == null) return "—";
  return `${n.toFixed(0)}%`;
}

function CountdownChip({ msToFrDue, overdue }: { msToFrDue: number; overdue?: boolean }) {
  if (overdue) {
    return (
      <Badge variant="destructive" className="shrink-0 tabular-nums">
        Overdue by {formatDurationShort(-msToFrDue)}
      </Badge>
    );
  }
  return (
    <Badge className="shrink-0 border-amber-500/40 bg-amber-500/10 text-amber-900 tabular-nums dark:text-amber-100">
      {formatDurationShort(msToFrDue)} left
    </Badge>
  );
}

function FrtTicketList({ rows, overdue }: { rows: LiveFrtTicketRow[]; overdue?: boolean }) {
  if (!rows.length) return null;
  return (
    <ul className="divide-y divide-border/60">
      {rows.map((t) => (
        <li key={t.freshdeskId} className="flex flex-col gap-2 py-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 space-y-0.5">
            <p className="text-sm font-medium tabular-nums">
              #{t.displayId ?? t.freshdeskId}
              {t.subject ? <span className="ml-2 font-normal text-foreground">{t.subject}</span> : null}
            </p>
            <p className="text-xs text-muted-foreground">
              {t.agentName} · {t.groupName}
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <CountdownChip msToFrDue={t.msToFrDue} overdue={overdue} />
            <a
              href={t.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
            >
              Open in Freshdesk
              <ExternalLink className="size-3" />
            </a>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function SupportAnalyticsLiveFrtPanel() {
  const [, setTick] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setTick((n) => n + 1), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const panel = useQuery({
    queryKey: ["support-analytics", "live-frt"],
    queryFn: () => api<LiveFrtPanelPayload>("/api/support-analytics/live/frt"),
    staleTime: STALE.operational,
    refetchInterval: 30_000,
  });

  const data = panel.data;
  const today = data?.frtStats.today;
  const yesterday = data?.frtStats.yesterday;
  const empty =
    data && data.breachingSoon.length === 0 && data.overdue.length === 0;

  return (
    <section className="rounded-xl border bg-card p-4 shadow-[var(--shadow-card)]">
      <h3 className="text-sm font-semibold tracking-tight">First response</h3>

      {panel.isLoading ? <LoadingBlock label="Loading FRT panel…" /> : null}
      {panel.isError ? <ErrorBlock message="Could not load first response panel." /> : null}

      {data ? (
        <div className="mt-3 space-y-4">
          {empty ? (
            <p className="rounded-lg border border-dashed bg-muted/20 px-3 py-6 text-center text-sm text-muted-foreground">
              All first responses on time
            </p>
          ) : (
            <>
              {data.breachingSoon.length > 0 ? (
                <div>
                  <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-amber-800 dark:text-amber-200">
                    Breaching soon
                  </p>
                  <FrtTicketList rows={data.breachingSoon} />
                </div>
              ) : null}
              {data.overdue.length > 0 ? (
                <div>
                  <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-destructive">Overdue</p>
                  <FrtTicketList rows={data.overdue} overdue />
                </div>
              ) : null}
            </>
          )}

          <div className="flex flex-wrap gap-4 border-t border-border/50 pt-3 text-xs">
            <div>
              <p className="font-medium text-muted-foreground">Today FRT on-time</p>
              <p className={cn("mt-0.5 text-sm font-semibold tabular-nums")}>{formatPercent(today?.onTimePercent ?? null)}</p>
              <p className="text-[10px] text-muted-foreground">
                vs yesterday {formatPercent(yesterday?.onTimePercent ?? null)}
              </p>
            </div>
            <div>
              <p className="font-medium text-muted-foreground">Median FRT today</p>
              <p className="mt-0.5 text-sm font-semibold tabular-nums">
                {today?.medianFrtMs != null ? formatDurationShort(today.medianFrtMs) : "—"}
              </p>
              <p className="text-[10px] text-muted-foreground">
                vs yesterday{" "}
                {yesterday?.medianFrtMs != null ? formatDurationShort(yesterday.medianFrtMs) : "—"}
              </p>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}