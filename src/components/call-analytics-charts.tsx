import { useState, type ReactNode } from "react";
import { Maximize2 } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from "recharts";
import { SectionHeader } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

export type CallsOverTimePoint = {
  label: string;
  dateIst?: string;
  hour?: number;
  inboundAnswered: number;
  inboundMissed: number;
  ivrDrop: number;
  outbound: number;
  inboundAnswerRate: number | null;
};

export type MissedWhenPoint = {
  hour: number;
  inboundReceived: number;
  missed: number;
  ivrDrop: number;
};

export type MissedHeatmapCell = { weekday: number; hour: number; count: number };

export type AnalyticsCharts = {
  callsOverTime: {
    granularity: "day" | "hour";
    singleDateIst?: string;
    includeIvr: boolean;
    points: CallsOverTimePoint[];
  };
  missedWhen: {
    avgPerDay: boolean;
    dayCount: number;
    includeIvr: boolean;
    points: MissedWhenPoint[];
  };
  missedHeatmap?: {
    cells: MissedHeatmapCell[];
    maxCount: number;
    shiftStartHour: number;
    shiftEndHour: number;
  };
};

const CHART_ANSWERED = "#16a34a";
const CHART_MISSED = "#dc2626";
const CHART_IVR = "#7c3aed";
const CHART_ANSWER_RATE = "#0284c7";
const CHART_INBOUND = "#2563eb";
const CHART_OUTBOUND = "#ea580c";
const WORKING_HOURS_SHADE = "rgba(14, 165, 233, 0.12)";

export type ChartDrillExtra = { hour?: number; chartDate?: string; agentPhone?: string };
export type ChartDrillFn = (key: string, title: string, extra?: ChartDrillExtra) => void;

function chartDrillFromBar(
  dataKey: string | undefined,
  pt: CallsOverTimePoint | MissedWhenPoint,
  onDrill: ChartDrillFn,
  agentPhone?: string,
) {
  const extra: ChartDrillExtra = { agentPhone };
  const hour = "hour" in pt && pt.hour !== undefined ? pt.hour : undefined;
  if (hour !== undefined) extra.hour = hour;
  const dateIst = "dateIst" in pt ? pt.dateIst : undefined;
  if (dateIst) extra.chartDate = dateIst;

  const titles: Record<string, string> = {
    inboundAnswered: "Inbound answered",
    inboundMissed: "Inbound missed",
    missed: "Inbound missed",
    ivrDrop: "IVR drop",
    outbound: "Outbound",
    inboundReceived: "Inbound received",
  };
  const keys: Record<string, string> = {
    inboundAnswered: "chart_inbound_answered",
    inboundMissed: "chart_inbound_missed",
    missed: "chart_inbound_missed",
    ivrDrop: "chart_ivr_drop",
    outbound: "chart_outbound",
    inboundReceived: "chart_inbound_received",
  };
  if (!dataKey || !keys[dataKey]) return;
  const when =
    hour !== undefined ? ` at ${hour}:00 IST` : dateIst ? ` on ${dateIst}` : "";
  onDrill(keys[dataKey]!, `${titles[dataKey]}${when}`, extra);
}

function WorkingHoursShade({ yAxisId = "0" }: { yAxisId?: string | number }) {
  return <ReferenceArea x1={9} x2={21} yAxisId={yAxisId} fill={WORKING_HOURS_SHADE} strokeOpacity={0} />;
}

function ChartShell({
  title,
  description,
  compactHeight,
  onExpand,
  children,
}: {
  title: string;
  description: string;
  compactHeight: string;
  onExpand: () => void;
  children: (heightClass: string) => ReactNode;
}) {
  return (
    <section className="flex min-w-0 flex-col space-y-2 rounded-lg border bg-card p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <SectionHeader title={title} className="mb-0 text-sm" />
          <p className="mt-1 text-[11px] leading-snug text-muted-foreground">{description}</p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-8 shrink-0"
          title="Full screen"
          aria-label="Full screen"
          onClick={onExpand}
        >
          <Maximize2 className="size-4" />
        </Button>
      </div>
      <div className={cn(compactHeight, "min-h-[14rem]")}>{children(compactHeight)}</div>
    </section>
  );
}

function CallsOverTimeChartBody({
  callsOverTime,
  hidden,
  toggleSeries,
  onDrill,
  agentPhone,
  heightClass,
}: {
  callsOverTime: AnalyticsCharts["callsOverTime"];
  hidden: Record<string, boolean>;
  toggleSeries: (dataKey: string) => void;
  onDrill: ChartDrillFn;
  agentPhone?: string;
  heightClass: string;
}) {
  return (
    <div className={cn("w-full", heightClass)}>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={callsOverTime.points} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          {callsOverTime.granularity === "hour" ? <WorkingHoursShade yAxisId="vol" /> : null}
          <XAxis
            dataKey={callsOverTime.granularity === "hour" ? "hour" : "label"}
            tickFormatter={(v) => (callsOverTime.granularity === "hour" ? `${v}:00` : String(v))}
            fontSize={11}
            interval={callsOverTime.granularity === "hour" ? 1 : "preserveStartEnd"}
            type={callsOverTime.granularity === "hour" ? "number" : "category"}
            domain={callsOverTime.granularity === "hour" ? [0, 23] : undefined}
          />
          <YAxis yAxisId="vol" fontSize={11} allowDecimals={false} width={36} />
          <YAxis yAxisId="rate" orientation="right" fontSize={11} domain={[0, 100]} tickFormatter={(v) => `${v}%`} width={40} />
          <RechartsTooltip
            formatter={(value, name) => {
              if (name === "Inbound answer rate") return [value != null ? `${value}%` : "—", name];
              return [value, name];
            }}
          />
          <Legend
            wrapperStyle={{ fontSize: 10 }}
            onClick={(e) => {
              const key = String(e.dataKey ?? "");
              if (key) toggleSeries(key);
            }}
          />
          <Bar
            yAxisId="vol"
            dataKey="inboundAnswered"
            name="Inbound answered"
            stackId="vol"
            fill={CHART_ANSWERED}
            hide={hidden.inboundAnswered}
            className="cursor-pointer"
            onClick={(d) =>
              chartDrillFromBar("inboundAnswered", (d as { payload: CallsOverTimePoint }).payload, onDrill, agentPhone)
            }
          />
          <Bar
            yAxisId="vol"
            dataKey="inboundMissed"
            name="Inbound missed"
            stackId="vol"
            fill={CHART_MISSED}
            hide={hidden.inboundMissed}
            className="cursor-pointer"
            onClick={(d) =>
              chartDrillFromBar("inboundMissed", (d as { payload: CallsOverTimePoint }).payload, onDrill, agentPhone)
            }
          />
          {callsOverTime.includeIvr ? (
            <Bar
              yAxisId="vol"
              dataKey="ivrDrop"
              name="IVR drop"
              stackId="vol"
              fill={CHART_IVR}
              hide={hidden.ivrDrop}
              className="cursor-pointer"
              onClick={(d) =>
                chartDrillFromBar("ivrDrop", (d as { payload: CallsOverTimePoint }).payload, onDrill, agentPhone)
              }
            />
          ) : null}
          <Bar
            yAxisId="vol"
            dataKey="outbound"
            name="Outbound"
            stackId="vol"
            fill={CHART_OUTBOUND}
            hide={hidden.outbound}
            className="cursor-pointer"
            onClick={(d) =>
              chartDrillFromBar("outbound", (d as { payload: CallsOverTimePoint }).payload, onDrill, agentPhone)
            }
          />
          <Line
            yAxisId="rate"
            type="monotone"
            dataKey="inboundAnswerRate"
            name="Inbound answer rate"
            stroke={CHART_ANSWER_RATE}
            strokeWidth={2}
            dot={{ r: 2 }}
            connectNulls
            hide={hidden.inboundAnswerRate}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

function MissedWhenChartBody({
  missedWhen,
  hidden,
  toggleSeries,
  onDrill,
  agentPhone,
  heightClass,
}: {
  missedWhen: AnalyticsCharts["missedWhen"];
  hidden: Record<string, boolean>;
  toggleSeries: (dataKey: string) => void;
  onDrill: ChartDrillFn;
  agentPhone?: string;
  heightClass: string;
}) {
  return (
    <div className={cn("w-full", heightClass)}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={missedWhen.points} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          <WorkingHoursShade />
              <XAxis dataKey="hour" tickFormatter={(h) => `${h}:00`} fontSize={11} interval={1} domain={[0, 23]} type="number" />
              <YAxis fontSize={11} allowDecimals={missedWhen.avgPerDay} width={36} />
          <RechartsTooltip />
          <Legend
            wrapperStyle={{ fontSize: 10 }}
            onClick={(e) => {
              const key = String(e.dataKey ?? "");
              if (key) toggleSeries(key);
            }}
          />
          <Bar
            dataKey="inboundReceived"
            name={missedWhen.avgPerDay ? "Inbound received (avg/day)" : "Inbound received"}
            fill={CHART_INBOUND}
            hide={hidden.inboundReceived}
            className="cursor-pointer"
            onClick={(d) =>
              chartDrillFromBar(
                "inboundReceived",
                (d as { payload: MissedWhenPoint }).payload,
                onDrill,
                agentPhone,
              )
            }
          />
          <Bar
            dataKey="missed"
            name={missedWhen.avgPerDay ? "Missed (avg/day)" : "Missed"}
            fill={CHART_MISSED}
            hide={hidden.missed}
            className="cursor-pointer"
            onClick={(d) =>
              chartDrillFromBar("missed", (d as { payload: MissedWhenPoint }).payload, onDrill, agentPhone)
            }
          />
          {missedWhen.includeIvr ? (
            <Bar
              dataKey="ivrDrop"
              name={missedWhen.avgPerDay ? "IVR drop (avg/day)" : "IVR drop"}
              fill={CHART_IVR}
              hide={hidden.ivrDrop}
              className="cursor-pointer"
              onClick={(d) =>
                chartDrillFromBar("ivrDrop", (d as { payload: MissedWhenPoint }).payload, onDrill, agentPhone)
              }
            />
          ) : null}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function CallAnalyticsCharts({
  charts,
  onDrill,
  agentPhone,
  agentName,
  compactMissedWhen,
}: {
  charts: AnalyticsCharts | undefined;
  onDrill: ChartDrillFn;
  agentPhone?: string;
  agentName?: string;
  /** Hide legacy hourly missed chart (e.g. when heatmap is shown on Overview). */
  compactMissedWhen?: boolean;
}) {
  const [hidden, setHidden] = useState<Record<string, boolean>>({});
  const [expand, setExpand] = useState<"calls" | "missed" | null>(null);

  const toggleSeries = (dataKey: string) => {
    setHidden((prev) => ({ ...prev, [dataKey]: !prev[dataKey] }));
  };

  if (!charts) return null;

  const { callsOverTime, missedWhen } = charts;
  const subtitle = agentName ? ` — ${agentName}` : "";
  const callsDesc =
    callsOverTime.granularity === "day"
      ? "Daily bars; line = inbound answer rate."
      : "Hourly (0–23 IST), shaded 9:00–21:00.";
  const missedDesc = missedWhen.avgPerDay
    ? `Hourly avg over ${missedWhen.dayCount} days, shaded 9:00–21:00.`
    : "Hourly totals for the day, shaded 9:00–21:00.";

  const shared = { hidden, toggleSeries, onDrill, agentPhone };

  return (
    <>
      <div className="flex flex-col gap-4">
        <ChartShell
          title={`Calls over time${subtitle}`}
          description={callsDesc}
          compactHeight="h-[360px]"
          onExpand={() => setExpand("calls")}
        >
          {(heightClass) => (
            <CallsOverTimeChartBody callsOverTime={callsOverTime} heightClass={heightClass} {...shared} />
          )}
        </ChartShell>
        {!compactMissedWhen ? (
          <ChartShell
            title={`When customers get missed${subtitle}`}
            description={missedDesc}
            compactHeight="h-[360px]"
            onExpand={() => setExpand("missed")}
          >
            {(heightClass) => (
              <MissedWhenChartBody missedWhen={missedWhen} heightClass={heightClass} {...shared} />
            )}
          </ChartShell>
        ) : null}
      </div>

      <Dialog open={expand !== null} onOpenChange={(o) => !o && setExpand(null)}>
        <DialogContent className="flex max-h-[min(92vh,48rem)] w-[min(96vw,72rem)] max-w-[72rem] flex-col">
          <DialogHeader>
            <DialogTitle>
              {expand === "calls" ? `Calls over time${subtitle}` : `When customers get missed${subtitle}`}
            </DialogTitle>
          </DialogHeader>
          <div className="min-h-0 flex-1 pt-2">
            {expand === "calls" ? (
              <CallsOverTimeChartBody callsOverTime={callsOverTime} heightClass="h-[min(70vh,32rem)]" {...shared} />
            ) : null}
            {expand === "missed" ? (
              <MissedWhenChartBody missedWhen={missedWhen} heightClass="h-[min(70vh,32rem)]" {...shared} />
            ) : null}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}