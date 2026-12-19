import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api } from "@/lib/api";
import { STALE } from "@/lib/query-client";
import { ErrorBlock } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { DashboardGreetingHero } from "@/components/dashboard-greeting-hero";
import { DashboardMyDayCard } from "@/components/dashboard-my-day-card";
import { cn } from "@/lib/utils";
import { HomeDrillDialog, type HomeDrillPayload } from "./home-drill-dialog";
import { formatIstLongDate, formatIstTime } from "@/lib/format-ist-display";

export type HomePeriod = "today" | "week" | "month";

export type RoleHomePayload = {
  layout: "admin" | "supervisor" | "senior_agent";
  period: HomePeriod;
  periodLabel: string;
  dateFrom: string;
  dateTo: string;
  todayStrip: {
    id: string;
    label: string;
    value: number | string;
    drill: { title: string; items: { title: string; subtitle?: string; href?: string; overdue?: boolean }[]; emptyMessage?: string };
  }[];
  roleCards: { roleKey: string; title: string; metrics: { label: string; value: number | string; href?: string }[]; href?: string; readOnly?: boolean }[];
  guideChanges: { guideId: string; guideName: string; changeSummary: string; actorName: string; at: string; status: string; href: string }[];
  trainingChanges: { title: string; at: string; href: string }[];
  needsAction: { title: string; detail?: string; href: string; overdue?: boolean }[];
  thisWeek: { title: string; metrics: { label: string; value: number | string; href?: string }[] };
  activity: { items: { id: string; actorName: string; title: string; href: string; at: string; actionType: string }[]; nextCursor: string | null };
  myQueue?: { title: string; href: string }[];
  myDone?: { title: string; metrics: { label: string; value: number | string; href?: string }[] };
  seniorAgentCard?: { title: string; metrics: { label: string; value: number | string; href?: string }[]; readOnly?: boolean };
  agentDayRows?: { hubAgentId: string; agentName: string; tickets: number; replies: number; estimateLabel: string; pending: number; href: string }[];
  myTasks?: { title: string; href: string; overdue?: boolean }[];
  scorecard?: { weekLabel: string; progressPercent: number; sections: { label: string; value: number | string }[]; href: string };
  sectionErrors?: Record<string, string>;
};

function PeriodPills({ period, onChange }: { period: HomePeriod; onChange: (p: HomePeriod) => void }) {
  const opts: { id: HomePeriod; label: string }[] = [
    { id: "today", label: "Today" },
    { id: "week", label: "This week" },
    { id: "month", label: "This month" },
  ];
  return (
    <div className="flex flex-wrap gap-1 rounded-lg border bg-muted/30 p-1" role="tablist" aria-label="Period">
      {opts.map((o) => (
        <button
          key={o.id}
          type="button"
          role="tab"
          aria-selected={period === o.id}
          className={cn(
            "rounded-md px-3 py-1.5 text-xs font-medium",
            period === o.id ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
          )}
          onClick={() => onChange(o.id)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function StatStrip({
  cells,
  onDrill,
}: {
  cells: RoleHomePayload["todayStrip"];
  onDrill: (d: HomeDrillPayload) => void;
}) {
  if (!cells.length) return null;
  return (
    <section className="rounded-xl border bg-card p-3">
      <p className="mb-2 text-xs font-semibold text-muted-foreground">Team today</p>
      <div className="flex flex-wrap gap-2">
        {cells.map((c) => (
          <button
            key={c.id}
            type="button"
            className="min-w-[5.5rem] flex-1 rounded-lg border px-2 py-2 text-center hover:bg-muted/40"
            onClick={() => onDrill(c.drill)}
          >
            <p className="text-lg font-semibold tabular-nums leading-none">{c.value}</p>
            <p className="mt-1 text-[10px] leading-tight text-muted-foreground">{c.label}</p>
          </button>
        ))}
      </div>
    </section>
  );
}

function RoleCardBlock({
  card,
  onMetricDrill,
}: {
  card: RoleHomePayload["roleCards"][0];
  onMetricDrill: (title: string, items: HomeDrillPayload["items"]) => void;
}) {
  return (
    <div className="rounded-xl border bg-card p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">{card.title}</h3>
        {card.href ?
          <Link to={card.href} className="text-xs text-primary hover:underline">
            Agent Day
          </Link>
        : null}
      </div>
      <ul className="space-y-1 text-sm">
        {card.metrics.map((m) => (
          <li key={m.label} className="flex justify-between gap-2">
            {m.href ?
              <Link to={m.href} className="text-primary hover:underline">
                {m.label}
              </Link>
            : <span className="text-muted-foreground">{m.label}</span>}
            <button
              type="button"
              className="font-medium tabular-nums hover:underline"
              onClick={() => onMetricDrill(m.label, [{ title: `${m.label}: ${m.value}`, href: m.href }])}
            >
              {m.value}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function NeedsList({ title, items }: { title: string; items: RoleHomePayload["needsAction"] }) {
  if (!items.length) return null;
  return (
    <section className="rounded-xl border bg-card p-4">
      <h2 className="mb-2 text-sm font-semibold">{title}</h2>
      <ul className="space-y-2 text-sm">
        {items.map((item, i) => (
          <li key={i}>
            <Link
              to={item.href}
              className={cn("hover:underline", item.overdue && "font-medium text-red-700")}
            >
              {item.title}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ActivityFeed({
  items,
  actionFilter,
  onActionFilter,
  actorFilter,
  onActorFilter,
  actorOptions,
  showActorFilter,
  onLoadMore,
  loadingMore,
}: {
  items: RoleHomePayload["activity"]["items"];
  actionFilter: string;
  onActionFilter: (v: string) => void;
  actorFilter: string;
  onActorFilter: (v: string) => void;
  actorOptions: { id: string; name: string }[];
  showActorFilter: boolean;
  onLoadMore?: () => void;
  loadingMore?: boolean;
}) {
  const types = Array.from(new Set(items.map((a) => a.actionType))).sort();
  return (
    <section className="rounded-xl border bg-card p-4">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">Activity feed</h2>
        <div className="flex flex-wrap gap-2">
          {showActorFilter ?
            <select
              className="h-8 max-w-[11rem] rounded-md border bg-background px-2 text-xs"
              value={actorFilter}
              onChange={(e) => onActorFilter(e.target.value)}
              aria-label="Filter by person"
            >
              <option value="">All people</option>
              {actorOptions.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          : null}
          <select
            className="h-8 rounded-md border bg-background px-2 text-xs"
            value={actionFilter}
            onChange={(e) => onActionFilter(e.target.value)}
            aria-label="Filter by type"
          >
            <option value="">All types</option>
            {types.map((t) => (
              <option key={t} value={t}>
                {t.replace(/_/g, " ")}
              </option>
            ))}
          </select>
        </div>
      </div>
      <ul className="space-y-2 text-sm">
        {items.map((a) => (
          <li key={a.id} className="flex flex-wrap justify-between gap-2 border-b border-border/50 pb-2 last:border-0">
            {a.href ?
              <Link to={a.href} className="hover:underline">
                {a.title}
              </Link>
            : <span>{a.title}</span>}
            <span className="text-xs text-muted-foreground">{formatIstTime(a.at)}</span>
          </li>
        ))}
      </ul>
      {onLoadMore ?
        <button type="button" className="mt-3 text-xs text-primary hover:underline" disabled={loadingMore} onClick={onLoadMore}>
          {loadingMore ? "Loading…" : "Load more"}
        </button>
      : null}
    </section>
  );
}

function activityQueryParams(actionType: string, actorId: string, cursor?: string) {
  const p = new URLSearchParams();
  p.set("limit", "50");
  if (actionType) p.set("actionType", actionType);
  if (actorId) p.set("actorId", actorId);
  if (cursor) p.set("cursor", cursor);
  return p.toString();
}

const PERIOD_LABEL: Record<HomePeriod, string> = {
  today: "Today",
  week: "This week",
  month: "This month",
};

function SectionSkeleton({ lines = 3 }: { lines?: number }) {
  return (
    <div className="animate-pulse space-y-2 rounded-xl border bg-card p-4">
      {Array.from({ length: lines }).map((_, i) => (
        <div key={i} className="h-3 rounded bg-muted" />
      ))}
    </div>
  );
}

export function RoleHomeDashboard({
  displayName,
  layout,
}: {
  displayName: string;
  layout: RoleHomePayload["layout"];
}) {
  const [period, setPeriod] = useState<HomePeriod>("today");
  const [weekExpanded, setWeekExpanded] = useState(false);
  const [drill, setDrill] = useState<HomeDrillPayload | null>(null);
  const [activityCursor, setActivityCursor] = useState<string | null>(null);
  const [extraActivity, setExtraActivity] = useState<RoleHomePayload["activity"]["items"]>([]);
  const [activityTypeFilter, setActivityTypeFilter] = useState("");
  const [activityActorFilter, setActivityActorFilter] = useState("");
  const [loadingMore, setLoadingMore] = useState(false);

  const q = useQuery({
    queryKey: ["home-dashboard", period, layout],
    queryFn: () => api<RoleHomePayload & { dataAsOfLabel?: string }>(`/api/home-dashboard?period=${period}`),
    staleTime: STALE.operational,
  });
  const data = q.data;

  const weekQ = useQuery({
    queryKey: ["home-section", "this-week"],
    queryFn: () =>
      api<{ data: RoleHomePayload["thisWeek"]; dataAsOfLabel?: string }>("/api/home-dashboard/sections/this-week"),
    enabled: weekExpanded,
    staleTime: STALE.operational,
  });

  const usersQ = useQuery({
    queryKey: ["users-directory"],
    queryFn: () => api<{ users: { id: string; name: string; active?: boolean }[] }>("/api/users"),
    enabled: layout === "admin",
    staleTime: STALE.catalog,
  });

  const filteredActivityQ = useQuery({
    queryKey: ["home-activity", activityTypeFilter, activityActorFilter],
    queryFn: () =>
      api<RoleHomePayload["activity"]>(
        `/api/home-dashboard/activity?${activityQueryParams(activityTypeFilter, activityActorFilter)}`,
      ),
    enabled: Boolean(data && (activityTypeFilter || activityActorFilter)),
    staleTime: STALE.operational,
  });

  if (q.isError) {
    return (
      <div className="space-y-2">
        <ErrorBlock message={q.error instanceof Error ? q.error.message : "Could not load home dashboard."} />
        <Button type="button" size="sm" variant="outline" onClick={() => void q.refetch()}>
          Retry
        </Button>
      </div>
    );
  }
  const layoutTitle =
    layout === "admin" ? "Ops Command"
    : layout === "supervisor" ? "Supervisor Home"
    : "Senior Agent Home";

  const useFilteredFeed = Boolean(activityTypeFilter || activityActorFilter);
  const baseActivity = useFilteredFeed ? filteredActivityQ.data : data?.activity;
  const activityItems = [...(baseActivity?.items ?? []), ...extraActivity];
  const activityNextCursor = useFilteredFeed ? filteredActivityQ.data?.nextCursor : data?.activity?.nextCursor;

  const setActivityTypeFilterWrapped = (v: string) => {
    setActivityTypeFilter(v);
    setActivityCursor(null);
    setExtraActivity([]);
  };
  const setActivityActorFilterWrapped = (v: string) => {
    setActivityActorFilter(v);
    setActivityCursor(null);
    setExtraActivity([]);
  };

  const loadMoreActivity = async () => {
    const cursor = activityCursor ?? activityNextCursor;
    if (!cursor) return;
    setLoadingMore(true);
    try {
      const res = await api<RoleHomePayload["activity"]>(
        `/api/home-dashboard/activity?${activityQueryParams(activityTypeFilter, activityActorFilter, cursor)}`,
      );
      setExtraActivity((prev) => [...prev, ...res.items]);
      setActivityCursor(res.nextCursor);
    } finally {
      setLoadingMore(false);
    }
  };

  const actorOptions =
    usersQ.data?.users
      .filter((u) => u.active !== false)
      .map((u) => ({ id: u.id, name: u.name }))
      .sort((a, b) => a.name.localeCompare(b.name)) ?? [];

  return (
    <div className="space-y-5">
      <DashboardGreetingHero displayName={displayName} compact />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">{layoutTitle}</h1>
          <p className="text-xs text-muted-foreground">
            {(data?.periodLabel ?? PERIOD_LABEL[period])} · IST
            {data?.dataAsOfLabel ? ` · ${data.dataAsOfLabel}` : null}
          </p>
        </div>
        <PeriodPills period={period} onChange={setPeriod} />
      </div>

      {!data && !q.isError ?
        <SectionSkeleton lines={5} />
      : null}

      {data?.sectionErrors && Object.keys(data.sectionErrors).length > 0 ?
        <div className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-950 dark:text-amber-100">
          Some sections could not load:{" "}
          {Object.entries(data.sectionErrors)
            .map(([k, msg]) => `${k} (${msg})`)
            .join("; ")}
        </div>
      : null}

      {data ?
        <StatStrip cells={data.todayStrip} onDrill={setDrill} />
      : null}

      {data ? <NeedsList title="Needs action" items={data.needsAction} /> : null}

      {data && data.layout === "admin" ?
        <section className="space-y-3">
          <h2 className="text-sm font-semibold">What each role did</h2>
          <div className="grid gap-3 md:grid-cols-3">
            {data.roleCards.map((card) => (
              <RoleCardBlock key={card.roleKey} card={card} onMetricDrill={(t, items) => setDrill({ title: t, items })} />
            ))}
          </div>
        </section>
      : null}

      {data && data.layout === "supervisor" ?
        <>
          {data.myQueue?.length ?
            <NeedsList title="My queue" items={data.myQueue.map((i) => ({ title: i.title, href: i.href }))} />
          : null}
          {data.myDone ?
            <RoleCardBlock
              card={{ ...data.myDone, roleKey: "supervisor", title: "My done" }}
              onMetricDrill={(t, items) => setDrill({ title: t, items })}
            />
          : null}
          {data.seniorAgentCard ?
            <RoleCardBlock
              card={{ ...data.seniorAgentCard, roleKey: "senior_agent" }}
              onMetricDrill={(t, items) => setDrill({ title: t, items })}
            />
          : null}
          {data.agentDayRows?.length ?
            <section className="rounded-xl border bg-card p-4">
              <div className="mb-2 flex items-center justify-between">
                <h2 className="text-sm font-semibold">Agent Day</h2>
                <Link to="/live-ops/agent-day" className="text-xs text-primary hover:underline">
                  Open full table
                </Link>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b text-left text-muted-foreground">
                      <th className="py-1 pr-2">Agent</th>
                      <th className="py-1 pr-2 text-right">Tickets</th>
                      <th className="py-1 pr-2 text-right">Replies</th>
                      <th className="py-1 pr-2 text-right">Ticket time</th>
                      <th className="py-1 text-right">Pending</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.agentDayRows.map((r) => (
                      <tr key={r.hubAgentId} className="border-b border-border/40">
                        <td className="py-1 pr-2">
                          <Link to={r.href} className="font-medium text-primary hover:underline">
                            {r.agentName}
                          </Link>
                        </td>
                        <td className="py-1 pr-2 text-right tabular-nums">{r.tickets}</td>
                        <td className="py-1 pr-2 text-right tabular-nums">{r.replies}</td>
                        <td className="py-1 pr-2 text-right">{r.estimateLabel}</td>
                        <td className="py-1 text-right tabular-nums">{r.pending}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          : null}
        </>
      : null}

      {data && data.layout === "senior_agent" ?
        <>
          {data.myTasks?.length ? <NeedsList title="My tasks" items={data.myTasks} /> : null}
          {data.scorecard ?
            <section className="rounded-xl border bg-card p-4">
              <div className="mb-2 flex justify-between gap-2">
                <h2 className="text-sm font-semibold">Scorecard · {data.scorecard.weekLabel}</h2>
                <Link to={data.scorecard.href} className="text-xs text-primary hover:underline">
                  Open
                </Link>
              </div>
              <p className="mb-2 text-sm tabular-nums">{data.scorecard.progressPercent}% progress</p>
              <ul className="space-y-1 text-sm">
                {data.scorecard.sections.map((s) => (
                  <li key={s.label} className="flex justify-between gap-2">
                    <span className="text-muted-foreground">{s.label}</span>
                    <span className="font-medium">{s.value}</span>
                  </li>
                ))}
              </ul>
            </section>
          : null}
          <DashboardMyDayCard />
        </>
      : null}

      <section className="rounded-xl border bg-card p-4">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">This week · agents</h2>
          {!weekExpanded ?
            <Button type="button" size="sm" variant="outline" onClick={() => setWeekExpanded(true)}>
              Load
            </Button>
          : weekQ.data?.dataAsOfLabel ?
            <span className="text-[10px] text-muted-foreground">{weekQ.data.dataAsOfLabel}</span>
          : null}
        </div>
        {!weekExpanded ?
          <p className="text-xs text-muted-foreground">Heavy metrics load on demand to keep the page fast.</p>
        : weekQ.isPending ?
          <SectionSkeleton lines={3} />
        : weekQ.isError ?
          <p className="text-xs text-destructive">Could not load this week.</p>
        : (
          <ul className="space-y-1 text-sm">
            {(weekQ.data?.data.metrics ?? []).map((m) => (
              <li key={m.label} className="flex justify-between gap-2">
                <span className="text-muted-foreground">{m.label}</span>
                <button
                  type="button"
                  className="font-medium tabular-nums hover:underline"
                  onClick={() => setDrill({ title: m.label, items: [{ title: `${m.label}: ${m.value}`, href: m.href }] })}
                >
                  {m.value}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {data && (data.guideChanges.length > 0 || data.trainingChanges.length > 0) && data.layout === "admin" ?
        <section className="rounded-xl border bg-card p-4">
          <h2 className="mb-2 text-sm font-semibold">Product guide & training changes</h2>
          <ul className="space-y-2 text-sm">
            {data.guideChanges.map((g) => (
              <li key={g.guideId}>
                <Link to={g.href} className="font-medium text-primary hover:underline">
                  {g.guideName}
                </Link>
                <p className="text-xs text-muted-foreground">
                  {g.changeSummary} · {g.status} · {formatIstLongDate(g.at)}
                </p>
              </li>
            ))}
            {data.trainingChanges.map((t, i) => (
              <li key={i}>
                <Link to={t.href} className="text-primary hover:underline">
                  {t.title}
                </Link>
                <p className="text-xs text-muted-foreground">{formatIstLongDate(t.at)}</p>
              </li>
            ))}
          </ul>
        </section>
      : null}

      {data ?
        <ActivityFeed
          items={activityItems}
          actionFilter={activityTypeFilter}
          onActionFilter={setActivityTypeFilterWrapped}
          actorFilter={activityActorFilter}
          onActorFilter={setActivityActorFilterWrapped}
          actorOptions={actorOptions}
          showActorFilter={data.layout === "admin"}
          onLoadMore={activityNextCursor ? loadMoreActivity : undefined}
          loadingMore={loadingMore}
        />
      : null}

      <HomeDrillDialog drill={drill} onClose={() => setDrill(null)} />
    </div>
  );
}