import { QaModuleNav } from "@/components/qa-module-nav";
import { QaPerformanceHeader } from "@/components/qa-section-shell";
import { SeniorAgentScorecardPanel } from "@/components/senior-agent-scorecard-panel";

export function QaSrAgentScorecardPage() {
  return (
    <div className="space-y-5">
      <QaModuleNav />
      <QaPerformanceHeader />
      <SeniorAgentScorecardPanel mode="team" />
    </div>
  );
}