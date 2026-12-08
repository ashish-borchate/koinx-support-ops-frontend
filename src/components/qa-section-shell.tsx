import type { ReactNode } from "react";
import { PageHeader } from "@/components/bits";
import { QaModuleNav } from "@/components/qa-module-nav";
import { QaPageContainer, QaPerformanceHeaderRow } from "@/components/qa-performance-header-row";

export function useQaPerformanceDescription() {
  return "Quality evaluations of Agent-handled customer cases.";
}

export function QaPerformanceHeader({ className }: { className?: string }) {
  return (
    <PageHeader title="QA Performance" description={useQaPerformanceDescription()} className={className ?? "mb-2"} />
  );
}

export function QaSectionShell({
  sectionTitle,
  children,
  controls,
}: {
  sectionTitle?: string;
  children: ReactNode;
  controls?: ReactNode;
}) {
  return (
    <QaPageContainer>
      <QaPerformanceHeaderRow controls={controls} />
      <QaModuleNav />
      {sectionTitle ? <h2 className="text-lg font-semibold tracking-tight">{sectionTitle}</h2> : null}
      {children}
    </QaPageContainer>
  );
}