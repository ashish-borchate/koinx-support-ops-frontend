import { QaChecklistWeightageButton } from "@/components/qa-checklist-weightage-button";
import { QaModuleNav } from "@/components/qa-module-nav";
import { QaPerformanceHeader } from "@/components/qa-section-shell";
import { SeniorAgentScorecardPanel } from "@/components/senior-agent-scorecard-panel";

export function QaSrAgentScorecardPage() {
  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <QaPerformanceHeader className="mb-0" />
        <div className="flex flex-wrap justify-end gap-2">
          <QaChecklistWeightageButton />
        </div>
      </div>
      <QaModuleNav />
      <SeniorAgentScorecardPanel mode="team" />
    </div>
  );
}