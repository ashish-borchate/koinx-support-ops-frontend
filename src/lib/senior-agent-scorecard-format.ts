export type ScorecardSection = {
  key: string;
  label: string;
  score: number;
  max: number;
  metricValue: number | null;
  target: number | null;
  detail?: Record<string, unknown>;
};

export function sectionPlainSummary(section: ScorecardSection): string {
  const d = section.detail ?? {};
  switch (section.key) {
    case "team_kpi":
      return section.metricValue != null && section.target != null
        ? `Team KPI ${section.metricValue}% · target ${section.target}%`
        : "Team KPI composite not available yet";
    case "calls": {
      const inbound = d.inboundAnswerRate as number | null | undefined;
      const callback = d.teamCallbackRate as number | null | undefined;
      const parts: string[] = [];
      if (inbound != null) parts.push(`Inbound pickup ${inbound}%`);
      if (callback != null) parts.push(`Callback ${callback}%`);
      return parts.length ? `${parts.join(" · ")}` : "Call rates not available yet";
    }
    case "qa_coverage": {
      const total = d.totalReviews as number | undefined;
      const targetTotal = d.reviewsTargetTotal as number | null | undefined;
      const agents = d.activeAgentCount as number | undefined;
      const below = d.agentsBelowSpreadMin as number | undefined;
      const guide = d.guideOnTimePercent as number | null | undefined;
      const bits: string[] = [];
      if (total != null && targetTotal != null) bits.push(`Reviews ${total} of ${targetTotal}`);
      if (agents != null) bits.push(`${agents} agents`);
      if (below != null && below > 0) bits.push(`${below} below spread min`);
      if (guide != null) bits.push(`Guide audits on time ${guide}%`);
      return bits.length ? bits.join(" · ") : "QA coverage metrics loading…";
    }
    case "random_audit_appeals":
      if (d.noReviewsToAudit) return "No reviews to audit";
      return "Starts at max; deductions for audit issues, overturned appeals, and missed catches";
    case "dsat_coaching": {
      const dsatOn = d.dsatOnTimeCount as number | undefined;
      const dsatEl = d.dsatEligibleCount as number | undefined;
      const fuPct = d.dsatFollowUpOnTimePct as number | null | undefined;
      const fuDone = d.dsatFollowUpCompletedCount as number | undefined;
      if (fuPct != null && fuDone != null && fuDone > 0) {
        return `Customer follow-up on time ${fuPct}% (${fuDone} completed)`;
      }
      if (dsatEl != null && dsatEl > 0 && dsatOn != null) {
        return `DSATs on time ${dsatOn} of ${dsatEl}`;
      }
      if (section.metricValue != null && section.target != null) {
        return `On-time clocks average ${section.metricValue}% · target ${section.target}%`;
      }
      return "DSAT & coaching clocks";
    }
    default:
      return section.metricValue != null && section.target != null
        ? `${section.metricValue} · target ${section.target}`
        : "";
  }
}

export const SECTION_DISPLAY_LABELS: Record<string, string> = {
  team_kpi: "Team KPI",
  calls: "Calls",
  qa_coverage: "QA Coverage",
  random_audit_appeals: "Random Audit & Appeals",
  dsat_coaching: "DSAT & Coaching",
};