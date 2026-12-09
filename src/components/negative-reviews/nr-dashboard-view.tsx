import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Empty, ErrorBlock, LoadingBlock } from "@/components/bits";
import { StatTile } from "@/components/design/stat-tile";
import { api } from "@/lib/api";
import { formatCalendarDate } from "@/lib/format";
import { NR_COLORS } from "./constants";
import { nrDateQuery, useNrLayout } from "./nr-context";
import type { NrDashboardResponse } from "./types";

export function NrDashboardView() {
  const navigate = useNavigate();
  const { dateFrom, dateTo, dateField } = useNrLayout();
  const qs = nrDateQuery(dateFrom, dateTo, dateField).toString();
  const dash = useQuery({
    queryKey: ["nr-dashboard", qs],
    queryFn: () => api<NrDashboardResponse>(`/api/negative-reviews/dashboard?${qs}`),
  });

  if (dash.isLoading) return <LoadingBlock page />;
  if (dash.isError) return <ErrorBlock message={dash.error.message} />;
  const data = dash.data!;
  const { flow, rootCauseSplit, trends, hints } = data;

  const goTracker = (extra: Record<string, string> = {}) => {
    const p = nrDateQuery(dateFrom, dateTo, dateField);
    for (const [k, v] of Object.entries(extra)) {
      if (v) p.set(k, v);
    }
    navigate(`/negative-reviews/tracker?${p.toString()}`);
  };

  const splitTotal =
    rootCauseSplit.agentIssue + rootCauseSplit.productIssue + rootCauseSplit.softSkills + rootCauseSplit.other || 1;
  const splitSegments = [
    { key: "agent", label: "Agent", count: rootCauseSplit.agentIssue, color: NR_COLORS.agentIssue },
    { key: "product", label: "Product", count: rootCauseSplit.productIssue, color: NR_COLORS.productIssue },
    { key: "soft", label: "Soft skills", count: rootCauseSplit.softSkills, color: NR_COLORS.softSkills },
    { key: "other", label: "Other", count: rootCauseSplit.other, color: NR_COLORS.other },
  ];

  const weekChart = trends.overTimeByWeek.map((row) => ({
    week: formatCalendarDate(String(row.week)),
    ...row,
  }));

  const pieColors = [NR_COLORS.agentIssue, NR_COLORS.productIssue, NR_COLORS.softSkills, NR_COLORS.other, "#cbd5e1"];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-2 md:grid-cols-3 lg:grid-cols-6">
        <StatTile label="DSATs in" value={String(flow.dsatsIn)} onClick={() => goTracker()} />
        <StatTile
          label="Pending review"
          value={String(flow.pendingReview)}
          tone={flow.pendingReviewOverdue > 0 ? "critical" : flow.pendingReview > 0 ? "warning" : "success"}
          onClick={() => goTracker({ status: "pending" })}
        />
        <StatTile label="Reviewed" value={String(flow.reviewed)} onClick={() => goTracker({ status: "reviewed" })} />
        <StatTile
          label="Coaching required"
          value={String(flow.coachingRequired)}
          onClick={() => goTracker({ coachingNeeded: "yes" })}
        />
        <StatTile
          label="Coaching done"
          value={String(flow.coachingDone)}
          onClick={() => goTracker({ coachingStatus: "Done" })}
        />
        <StatTile
          label="Agent acknowledged"
          value={String(flow.agentAcknowledged)}
          onClick={() => goTracker({ ack: "yes" })}
        />
      </div>

      <div className="rounded-xl border bg-card p-4 shadow-[var(--shadow-card)]">
        <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">Root cause split (reviewed)</p>
        <div className="flex h-3 overflow-hidden rounded-full bg-muted">
          {splitSegments.map((seg) =>
            seg.count > 0 ? (
              <div
                key={seg.key}
                className="h-full"
                style={{ width: `${(seg.count / splitTotal) * 100}%`, backgroundColor: seg.color }}
                title={`${seg.label}: ${seg.count}`}
              />
            ) : null,
          )}
        </div>
        <div className="mt-2 flex flex-wrap gap-3 text-xs text-muted-foreground">
          {splitSegments.map((seg) => (
            <span key={seg.key} className="inline-flex items-center gap-1">
              <span className="inline-block size-2 rounded-full" style={{ backgroundColor: seg.color }} />
              {seg.label} {seg.count}
            </span>
          ))}
        </div>
      </div>

      {hints.refineOtherCategories ? (
        <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-950 dark:text-amber-100">
          Most root causes are Other — consider refining categories.
        </p>
      ) : null}

      {flow.dsatsIn === 0 ? (
        <Empty title="No DSATs in this range" body="Adjust the date range or wait for auto-fetched negatives to arrive." />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {weekChart.length ? (
            <ChartCard title="DSATs over time (by week)">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weekChart}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="week" tick={{ fontSize: 10 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="Agent Issue" stackId="a" fill={NR_COLORS.agentIssue} />
                  <Bar dataKey="Product Issue" stackId="a" fill={NR_COLORS.productIssue} />
                  <Bar dataKey="Other" stackId="a" fill={NR_COLORS.other} />
                  <Bar dataKey="Pending" stackId="a" fill={NR_COLORS.pending} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>
          ) : null}

          {trends.byRootCause.length ? (
            <ChartCard title="By root cause">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={trends.byRootCause} layout="vertical">
                  <CartesianGrid horizontal={false} strokeDasharray="3 3" />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 10 }} />
                  <YAxis type="category" dataKey="label" width={110} tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Bar dataKey="count" fill={NR_COLORS.other} radius={[0, 4, 4, 0]}>
                    {trends.byRootCause.map((entry, i) => (
                      <Cell
                        key={entry.label}
                        fill={
                          entry.label === "Agent Issue"
                            ? NR_COLORS.agentIssue
                            : entry.label === "Product Issue"
                              ? NR_COLORS.productIssue
                              : pieColors[i % pieColors.length]
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>
          ) : null}

          {trends.byAgent.length ? (
            <ChartCard title="By agent">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={trends.byAgent}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="agentIssue" name="Agent" stackId="b" fill={NR_COLORS.agentIssue} />
                  <Bar dataKey="productIssue" name="Product" stackId="b" fill={NR_COLORS.productIssue} />
                  <Bar dataKey="softSkills" name="Soft skills" stackId="b" fill={NR_COLORS.softSkills} />
                  <Bar dataKey="other" name="Other" stackId="b" fill={NR_COLORS.other} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>
          ) : null}

          <ChartCard title="Review turnaround">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={[
                    { name: "On time", value: trends.reviewTurnaround.onTime, fill: NR_COLORS.done },
                    { name: "Late", value: trends.reviewTurnaround.late, fill: NR_COLORS.overdue },
                  ]}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={50}
                  outerRadius={80}
                  paddingAngle={2}
                />
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>
      )}
    </div>
  );
}

function ChartCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border bg-card shadow-[var(--shadow-card)]">
      <div className="border-b px-4 py-3 text-sm font-medium">{title}</div>
      <div className="h-64 p-2">{children}</div>
    </div>
  );
}