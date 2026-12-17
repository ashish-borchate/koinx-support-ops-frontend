import { cn } from "@/lib/utils";

export type KpiCsatEmptyReason = "no_ratings" | "no_surveys" | "missing";

const COPY: Record<KpiCsatEmptyReason, { line: string; tip: string }> = {
  no_ratings: {
    line: "No ratings this period",
    tip: "This agent had no CSAT survey responses in the selected KPI period.",
  },
  no_surveys: {
    line: "No surveys",
    tip: "Freshdesk recorded no CSAT surveys for this agent in this period.",
  },
  missing: {
    line: "CSAT not recorded",
    tip: "CSAT was not imported or calculated for this period yet.",
  },
};

export function kpiCsatEmptyReasonFromLabel(actualLabel: string | null | undefined): KpiCsatEmptyReason | null {
  if (!actualLabel) return "missing";
  if (actualLabel === "No data") return "no_ratings";
  if (actualLabel === "No surveys") return "no_surveys";
  return null;
}

export function KpiCsatValue({
  actualLabel,
  className,
  muted,
}: {
  actualLabel: string | null | undefined;
  className?: string;
  muted?: boolean;
}) {
  const empty = kpiCsatEmptyReasonFromLabel(actualLabel);
  if (!empty) {
    return <span className={className}>{actualLabel}</span>;
  }
  const { line, tip } = COPY[empty];
  return (
    <span
      className={cn(
        "cursor-help text-left text-xs leading-snug",
        muted ? "text-muted-foreground" : "text-foreground",
        className,
      )}
      title={tip}
      aria-label={`${line}. ${tip}`}
    >
      {line}
    </span>
  );
}