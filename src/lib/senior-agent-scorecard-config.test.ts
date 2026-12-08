import assert from "node:assert/strict";
import {
  configMarksTotal,
  validateScorecardConfig,
  type SeniorAgentScorecardConfig,
} from "./senior-agent-scorecard-config.js";

const base: SeniorAgentScorecardConfig = {
  sections: {
    teamKpi: { max: 20, target: 85, lowerBand: 70 },
    calls: {
      max: 20,
      inbound: { max: 10, target: 90, lowerBand: 80 },
      callback: { max: 10, target: 85, lowerBand: 70 },
    },
    qaCoverage: {
      max: 25,
      reviewsPerAgent: { max: 15, target: 8 },
      spread: { max: 5, minPerAgent: 5, deductPerAgentBelow: 2 },
      guideOnTime: { max: 5, target: 90, lowerBand: 70 },
    },
    randomAuditAppeals: {
      max: 25,
      randomAuditMinor: 2,
      randomAuditMajor: 5,
      appealOverturn: 3,
      missedCatchMinor: 2,
      missedCatchMajor: 5,
    },
    dsatCoaching: { max: 10, target: 95, lowerBand: 80 },
  },
};

assert.equal(configMarksTotal(base), 100);
assert.equal(validateScorecardConfig(base), null);

const badBand = {
  ...base,
  sections: { ...base.sections, teamKpi: { max: 20, target: 70, lowerBand: 70 } },
};
assert.ok(validateScorecardConfig(badBand)?.includes("lower band"));

console.log("senior-agent-scorecard-config.test.ts: ok");