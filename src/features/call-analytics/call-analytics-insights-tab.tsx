import { useMemo, useState, type ReactNode } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { CallAnalyticsCharts, type AnalyticsCharts } from "@/components/call-analytics-charts";
import { DataRefreshShell, LoadingBlock } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { MissedCallsHeatmap } from "@/features/call-analytics/missed-heatmap";
import { CI } from "@/lib/call-intelligence-colors";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { buildKeyFindings } from "./call-intelligence-insights";

type Props = {
  team: {
    missed: number;
    ivrCallbacks: number;
    afterHoursCallbacks?: number;
    openCallbacks: number;
    repeatCallers: number;
    inboundAnswerRate: number | null;
    avgTimeToCallbackSec: number | null;
    callbacksDone: number;
    inboundConnected: number;
    missedByHour?: Array<{ hour: number; missed: number }>;
  };
  charts: AnalyticsCharts;
  agents: Array<{
    agentName: string;
    agentPhone: string;
    inboundAnswerRate: number | null;
    openCallbacks: number;
    callbacksByAgent: number;
    callbacksDoneWithinSlaPct?: number | null;
    avgTalkTimeSec: number | null;
    missed: number;
  }>;
  metricsLoading: boolean;
  metricsRefreshing: boolean;
  agentFilter: string[];
  setAgentFilter: (v: string[]) => void;
  directionFilter: string;
  setDirectionFilter: (v: string) => void;
  openDrill: (key: string, title: string, extra?: { agentPhone?: string; hour?: number }) => void;
  onOpenTimeline: (phone: string) => void;
};

function LegendStrip() {
  const items = [
    ["Answered", CI.answered],
    ["Missed", CI.missed],
    ["IVR drop", CI.ivr],
    ["Outside shift", CI.outsideShift],
    ["Callback done", CI.callbackDone],
    ["Customer resolved", CI.customerResolved],
    ["Open / overdue", CI.openOverdue],
  ] as const;
  return (
    <div className="flex flex-wrap gap-2 rounded-lg border bg-muted/20 px-3 py-2 text-[11px]">
      <span className="font-medium text-muted-foreground">Legend:</span>
      {items.map(([label, tone]) => (
        <span key={label} className={cn("rounded-full border px-2 py-0.5", tone.bg, tone.border, tone.text)}>
          {label}
        </span>
      ))}
    </div>
  );
}

export function CallAnalyticsInsightsTab({
  team,
  charts,
  agents,
  metricsLoading,
  metricsRefreshing,
  agentFilter,
  setAgentFilter,
  directionFilter,
  setDirectionFilter,
  openDrill,
}: Props) {
  const [sortMetric, setSortMetric] = useState<"answerRate" | "callbacks" | "sla" | "talk">("answerRate");
  const findings = useMemo(() => buildKeyFindings(team, charts, agents), [team, charts, agents]);

  const agentBars = useMemo(() => {
    const pool = agentFilter.length
      ? agents.filter((a) => agentFilter.includes(a.agentPhone))
      : agents;
    const rows = pool.map((a) => ({
      name: a.agentName.split(" ")[0],
      answerRate: a.inboundAnswerRate ?? 0,
      callbacks: a.callbacksByAgent,
      sla: a.callbacksDoneWithinSlaPct ?? 0,
      talkMin: a.avgTalkTimeSec != null ? Math.round(a.avgTalkTimeSec / 60) : 0,
      phone: a.agentPhone,
    }));
    rows.sort((a, b) => {
      const key =
        sortMetric === "answerRate"
          ? "answerRate"
          : sortMetric === "callbacks"
            ? "callbacks"
            : sortMetric === "sla"
              ? "sla"
              : "talkMin";
      return (b[key] as number) - (a[key] as number);
    });
    return rows.slice(0, 12);
  }, [agentFilter, agents, sortMetric]);

  const answerTrend = useMemo(
    () =>
      charts.callsOverTime.points.map((p) => ({
        label: p.label,
        rate: p.inboundAnswerRate ?? 0,
        target: 85,
      })),
    [charts.callsOverTime.points],
  );

  const funnel = useMemo(
    () => [
      { stage: "Missed", n: team.missed, fill: CI.missed.fill },
      { stage: "Open now", n: team.openCallbacks, fill: CI.openOverdue.fill },
      { stage: "Done", n: team.callbacksDone, fill: CI.callbackDone.fill },
    ],
    [team],
  );

  const peakVsOnline = useMemo(() => {
    const hourly = charts.callsOverTime.granularity === "hour" ? charts.callsOverTime.points : [];
    return hourly.map((p) => ({
      hour: p.label,
      missed: p.inboundMissed,
      answered: p.inboundAnswered,
    }));
  }, [charts.callsOverTime]);

  return (
    <DataRefreshShell refreshing={metricsRefreshing} label="Updating insights…">
      {metricsLoading ? <LoadingBlock page label="Loading insights…" /> : null}
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <Select
            value={agentFilter[0] ?? "all"}
            onValueChange={(v) => setAgentFilter(v === "all" ? [] : [v])}
          >
            <SelectTrigger className="h-9 w-[12rem] bg-card text-xs">
              <SelectValue placeholder="All agents" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All agents</SelectItem>
              {agents.map((a) => (
                <SelectItem key={a.agentPhone} value={a.agentPhone}>
                  {a.agentName}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={directionFilter} onValueChange={setDirectionFilter}>
            <SelectTrigger className="h-9 w-[9rem] bg-card text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All directions</SelectItem>
              <SelectItem value="inbound">Inbound</SelectItem>
              <SelectItem value="outbound">Outbound</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <LegendStrip />

        {findings.length ? (
          <FindingsPanel title="Key findings">
            <ul className="space-y-2 text-sm">
              {findings.map((f) => (
                <li key={f.id}>
                  <button
                    type="button"
                    className="text-left text-primary underline-offset-2 hover:underline"
                    onClick={() => f.drillKey && openDrill(f.drillKey, f.drillTitle ?? f.drillKey, f.extra)}
                  >
                    {f.text}
                  </button>
                </li>
              ))}
            </ul>
          </FindingsPanel>
        ) : null}

        <div className="grid gap-4 xl:grid-cols-2">
          <CallAnalyticsCharts charts={charts} onDrill={openDrill} />
          {charts.missedHeatmap ? (
            <MissedCallsHeatmap
              cells={charts.missedHeatmap.cells}
              maxCount={charts.missedHeatmap.maxCount}
              shiftStartHour={charts.missedHeatmap.shiftStartHour}
              shiftEndHour={charts.missedHeatmap.shiftEndHour}
              onCellClick={(_, hour) => openDrill("team_missed_hour", `Missed at ${hour}:00`, { hour })}
            />
          ) : null}
        </div>

        <div className="grid gap-4 xl:grid-cols-2">
          <ChartCard title="Answer rate trend" hint="Inbound answer % per bucket; target 85%.">
            <ResponsiveContainer width="100%" height={220}>
              <LineChart data={answerTrend}>
                <CartesianGrid strokeDasharray="3 3" className="stroke-border/50" />
                <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} />
                <Tooltip />
                <Line type="monotone" dataKey="target" stroke="#94a3b8" strokeDasharray="4 4" dot={false} name="Target" />
                <Line type="monotone" dataKey="rate" stroke={CI.answered.fill} strokeWidth={2} name="Answer rate" />
              </LineChart>
            </ResponsiveContainer>
          </ChartCard>

          <ChartCard title="Callback funnel" hint="Missed legs in range vs live open queue vs completed callbacks.">
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={funnel} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis type="number" />
                <YAxis type="category" dataKey="stage" width={90} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="n" fill={CI.callbackDone.fill} />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>

        <ChartCard
          title="Agent comparison"
          hint="Sortable bar view — answer rate, callbacks done, SLA %, or avg talk."
          action={
            <Select value={sortMetric} onValueChange={(v) => setSortMetric(v as typeof sortMetric)}>
              <SelectTrigger className="h-8 w-[9rem] text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="answerRate">Answer rate</SelectItem>
                <SelectItem value="callbacks">Callbacks done</SelectItem>
                <SelectItem value="sla">SLA %</SelectItem>
                <SelectItem value="talk">Avg talk (min)</SelectItem>
              </SelectContent>
            </Select>
          }
        >
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={agentBars}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="name" tick={{ fontSize: 10 }} />
              <YAxis tick={{ fontSize: 10 }} />
              <Tooltip />
              <Legend />
              {sortMetric === "answerRate" ? (
                <Bar dataKey="answerRate" name="Answer %" fill={CI.answered.fill} />
              ) : sortMetric === "callbacks" ? (
                <Bar dataKey="callbacks" name="Callbacks" fill={CI.callbackDone.fill} />
              ) : sortMetric === "sla" ? (
                <Bar dataKey="sla" name="SLA %" fill={CI.customerResolved.fill} />
              ) : (
                <Bar dataKey="talkMin" name="Talk min" fill={CI.ivr.fill} />
              )}
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        {peakVsOnline.length ? (
          <ChartCard title="Peak load (hourly)" hint="Inbound answered vs missed per hour in range.">
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={peakVsOnline}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="hour" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="answered" stackId="a" fill={CI.answered.fill} name="Answered" />
                <Bar dataKey="missed" stackId="a" fill={CI.missed.fill} name="Missed" />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>
        ) : null}

        <div className="flex justify-end">
          <Button type="button" variant="outline" size="sm" onClick={() => openDrill("team_repeat_callers", "Repeat callers")}>
            Top repeat callers ({formatNumber(team.repeatCallers, 0)})
          </Button>
        </div>
      </div>
    </DataRefreshShell>
  );
}

function ChartCard({
  title,
  hint,
  children,
  action,
}: {
  title: string;
  hint: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-xl border bg-card p-4 shadow-[var(--shadow-card)]">
      <div className="mb-2 flex items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold">{title}</h3>
          <p className="text-xs text-muted-foreground">{hint}</p>
        </div>
        {action}
      </div>
      {children}
    </div>
  );
}

function FindingsPanel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-primary/20 bg-primary/5 p-4">
      <h3 className="mb-2 text-sm font-semibold">{title}</h3>
      {children}
    </div>
  );
}