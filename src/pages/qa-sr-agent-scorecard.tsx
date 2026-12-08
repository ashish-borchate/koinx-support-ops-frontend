import { QaModuleNav } from "@/components/qa-module-nav";
import { QaPageContainer, QaPerformanceHeaderRow } from "@/components/qa-performance-header-row";
import { SeniorAgentScorecardPanel } from "@/components/senior-agent-scorecard-panel";

export function QaSrAgentScorecardPage() {
  return (
    <QaPageContainer>
      <QaPerformanceHeaderRow />
      <QaModuleNav />
      <SeniorAgentScorecardPanel mode="team" />
    </QaPageContainer>
  );
}