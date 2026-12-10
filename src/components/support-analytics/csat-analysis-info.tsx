import { Info } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

type AnalysisMeta = {
  source: string;
  limitation?: string;
  exportCoverageNote?: string;
  ratingDatePolicy?: string;
  liveSegment?: { from: string; to: string } | null;
  exportSegment?: { from: string; to: string } | null;
};

export function CsatAnalysisInfoButton({
  classificationNote,
  meta,
}: {
  classificationNote?: string;
  meta?: AnalysisMeta | null;
}) {
  const sourceLabel =
    meta?.source === "sa_csat_live_store"
      ? "Data source: live CSAT sync"
      : meta?.source === "account_export_tickets"
        ? "Data source: account export (ticket satisfaction)"
        : meta
          ? "Data source: live CSAT sync (full selected range) + export ratings where present"
          : null;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="inline-flex shrink-0 rounded-sm p-1 text-muted-foreground transition hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label="CSAT methodology and data sources"
        >
          <Info className="h-4 w-4" aria-hidden />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="z-[400] max-w-md space-y-2.5 text-xs leading-relaxed">
        <p className="font-medium text-foreground">CSAT overview</p>
        <p className="text-muted-foreground">
          Company and agent CSAT for the selected reporting period. Survey responses refresh with each Support
          Analytics sync (separate Freshdesk API budget).
        </p>
        {classificationNote ? <p className="text-muted-foreground">{classificationNote}</p> : null}
        {sourceLabel ? <p className="font-medium text-foreground">{sourceLabel}</p> : null}
        {meta?.liveSegment ? (
          <p className="text-muted-foreground">
            Live survey responses:{" "}
            <span className="font-medium text-foreground">
              {meta.liveSegment.from} → {meta.liveSegment.to} (IST)
            </span>
            . Export-backed ratings are merged for the same range only when imported tickets include satisfaction
            scores.
          </p>
        ) : null}
        {meta?.source === "account_export_tickets" ? (
          <p className="text-muted-foreground">
            Export uses each ticket&apos;s <span className="font-medium">resolution/closed day (IST)</span>.
          </p>
        ) : meta?.source === "composite_live_and_export" ? (
          <p className="text-muted-foreground">
            Live rows use <span className="font-medium">survey response created time (IST)</span>; export rows use{" "}
            <span className="font-medium">resolution/closed day (IST)</span> when available.
          </p>
        ) : meta?.source === "sa_csat_live_store" ? (
          <p className="text-muted-foreground">
            Rating dates use <span className="font-medium">Freshdesk survey response created time (IST)</span>.
          </p>
        ) : null}
        {meta?.exportCoverageNote ? <p className="text-muted-foreground">{meta.exportCoverageNote}</p> : null}
        {meta?.limitation ? <p className="text-muted-foreground">{meta.limitation}</p> : null}
        {meta?.ratingDatePolicy ? <p className="text-muted-foreground">{meta.ratingDatePolicy}</p> : null}
        <p className="border-t border-border pt-2 text-muted-foreground">
          CSAT % = positive ÷ all classified ratings. DSAT % = (negative + neutral) ÷ same denominator — neutral counts as
          dissatisfied and flows into the DSAT tracker with the same 24h review SLA as negative ratings. Company tiles,
          trend, and sentiment mix count every synced rating (Freshdesk parity). The agent table, KPI, and Performance
          Center use performance-eligible ratings only; excluded ratings appear in the “+N excluded” note per agent.
        </p>
      </PopoverContent>
    </Popover>
  );
}