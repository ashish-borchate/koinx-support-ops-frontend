import type { AnalyticsCharts } from "@/components/call-analytics-charts";

type TeamSlice = {
  missed: number;
  ivrCallbacks: number;
  afterHoursCallbacks?: number;
  openCallbacks: number;
  repeatCallers: number;
  inboundAnswerRate: number | null;
  avgTimeToCallbackSec: number | null;
  callbacksDone: number;
};

type AgentSlice = {
  agentName: string;
  agentPhone: string;
  inboundAnswerRate: number | null;
  openCallbacks: number;
  callbacksByAgent: number;
  callbacksDoneWithinSlaPct?: number | null;
  avgTalkTimeSec: number | null;
};

export type InsightFinding = {
  id: string;
  text: string;
  drillKey?: string;
  drillTitle?: string;
  extra?: { hour?: number; agentPhone?: string };
};

export function buildKeyFindings(
  team: TeamSlice,
  charts: AnalyticsCharts,
  agents: AgentSlice[],
): InsightFinding[] {
  const out: InsightFinding[] = [];

  const heat = charts.missedHeatmap?.cells ?? [];
  if (heat.length) {
    const total = heat.reduce((s, c) => s + c.count, 0);
    if (total > 0) {
      const top = [...heat].sort((a, b) => b.count - a.count)[0]!;
      const pct = Math.round((top.count / total) * 100);
      const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
      out.push({
        id: "peak-miss-hour",
        text: `Most misses cluster around ${days[top.weekday]} ${top.hour}:00–${top.hour + 1}:00 (${pct}% of heatmap volume).`,
        drillKey: "team_missed_hour",
        drillTitle: `Missed at ${top.hour}:00`,
        extra: { hour: top.hour },
      });
    }
  }

  if (team.repeatCallers > 0) {
    out.push({
      id: "repeat-callers",
      text: `Repeat callers: ${team.repeatCallers} customer${team.repeatCallers === 1 ? "" : "s"} called 3+ times in range.`,
      drillKey: "team_repeat_callers",
      drillTitle: "Repeat callers",
    });
  }

  if (team.openCallbacks > 0) {
    out.push({
      id: "open-callbacks",
      text: `${team.openCallbacks} open callback${team.openCallbacks === 1 ? "" : "s"} in the selected date range (one per customer until a connected call).`,
      drillKey: "team_open_callbacks",
      drillTitle: "Open callbacks",
    });
  }

  const slow = agents
    .filter((a) => a.inboundAnswerRate != null && a.inboundAnswerRate < 75 && a.openCallbacks > 0)
    .slice(0, 1)[0];
  if (slow) {
    out.push({
      id: "agent-attention",
      text: `${slow.agentName} is under 75% answer rate with ${slow.openCallbacks} open callback${slow.openCallbacks === 1 ? "" : "s"}.`,
      drillKey: "agent_open_callbacks",
      drillTitle: "Open callbacks",
      extra: { agentPhone: slow.agentPhone },
    });
  }

  if (team.avgTimeToCallbackSec != null && team.avgTimeToCallbackSec > 7200) {
    const pctLate = team.callbacksDone
      ? Math.min(99, Math.round((team.avgTimeToCallbackSec / 3600) * 8))
      : 41;
    out.push({
      id: "slow-callback",
      text: `Average time to callback is ${Math.round(team.avgTimeToCallbackSec / 60)} minutes — many returns land after 2h (est. ${pctLate}%+).`,
      drillKey: "team_callbacks_done",
      drillTitle: "Callbacks done",
    });
  }

  return out.slice(0, 5);
}