export type BandedMetricConfig = {
  max: number;
  target: number;
  lowerBand: number;
};

export type SeniorAgentScorecardConfig = {
  sections: {
    teamKpi: BandedMetricConfig;
    calls: {
      max: number;
      inbound: BandedMetricConfig;
      callback: BandedMetricConfig;
    };
    qaCoverage: {
      max: number;
      reviewsPerAgent: { max: number; target: number };
      spread: { max: number; minPerAgent: number; deductPerAgentBelow: number };
      guideOnTime: BandedMetricConfig;
    };
    randomAuditAppeals: {
      max: number;
      randomAuditMinor: number;
      randomAuditMajor: number;
      appealOverturn: number;
      missedCatchMinor: number;
      missedCatchMajor: number;
    };
    dsatCoaching: BandedMetricConfig;
  };
};

export function configMarksTotal(config: SeniorAgentScorecardConfig): number {
  const s = config.sections;
  return s.teamKpi.max + s.calls.max + s.qaCoverage.max + s.randomAuditAppeals.max + s.dsatCoaching.max;
}

function bandOk(b: BandedMetricConfig): boolean {
  return b.lowerBand < b.target;
}

export function validateScorecardConfig(config: SeniorAgentScorecardConfig): string | null {
  if (configMarksTotal(config) !== 100) {
    return `Section max marks must total 100 (currently ${configMarksTotal(config)}).`;
  }
  const s = config.sections;
  if (s.calls.inbound.max + s.calls.callback.max !== s.calls.max) {
    return "Calls inbound + callback max must equal calls section max.";
  }
  const qaSub =
    s.qaCoverage.reviewsPerAgent.max + s.qaCoverage.spread.max + s.qaCoverage.guideOnTime.max;
  if (qaSub !== s.qaCoverage.max) {
    return "QA coverage sub-max marks must equal QA coverage section max.";
  }
  const bands = [
    s.teamKpi,
    s.calls.inbound,
    s.calls.callback,
    s.qaCoverage.guideOnTime,
    s.dsatCoaching,
  ];
  for (const b of bands) {
    if (!bandOk(b)) return "Every lower band must be below target.";
  }
  return null;
}