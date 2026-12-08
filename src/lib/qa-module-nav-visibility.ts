export function qaScorecardTabVisibility(flags: {
  roleKey: string;
  canViewOwnScorecard: boolean;
  canViewTeamScorecard: boolean;
}) {
  const isSeniorAgent = flags.roleKey === "senior_agent";
  return {
    showMyScorecardTab: isSeniorAgent && flags.canViewOwnScorecard,
    showSrAgentScorecardTab: flags.canViewTeamScorecard,
    defaultSeniorAgentLanding: isSeniorAgent && flags.canViewOwnScorecard ? "/qa/my-scorecard" : "/qa",
  };
}