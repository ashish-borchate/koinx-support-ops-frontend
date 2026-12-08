import assert from "node:assert/strict";
import { qaScorecardTabVisibility } from "./qa-module-nav-visibility.js";

const senior = qaScorecardTabVisibility({
  roleKey: "senior_agent",
  canViewOwnScorecard: true,
  canViewTeamScorecard: false,
});
assert.equal(senior.showMyScorecardTab, true);
assert.equal(senior.showSrAgentScorecardTab, false);
assert.equal(senior.defaultSeniorAgentLanding, "/qa/my-scorecard");

const agent = qaScorecardTabVisibility({
  roleKey: "agent",
  canViewOwnScorecard: false,
  canViewTeamScorecard: false,
});
assert.equal(agent.showMyScorecardTab, false);
assert.equal(agent.showSrAgentScorecardTab, false);

const sup = qaScorecardTabVisibility({
  roleKey: "supervisor",
  canViewOwnScorecard: false,
  canViewTeamScorecard: true,
});
assert.equal(sup.showSrAgentScorecardTab, true);
assert.equal(sup.showMyScorecardTab, false);

console.log("qa-module-nav-visibility.test.ts: ok");