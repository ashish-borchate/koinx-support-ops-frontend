import type { ReactNode } from "react";
import { EmptyState } from "@/components/design/empty-state";
import { PageHeader } from "@/components/design/page-header";
import { InlineLoader, PageLoader } from "@/components/ui/KoinXLoader";
import { sourceLabel, type Metric } from "@/lib/format";

export { PageHeader } from "@/components/design/page-header";
export { SectionHeader } from "@/components/design/page-header";
export { EmptyState } from "@/components/design/empty-state";
export { PriorityBadge, StatusBadge } from "@/components/design/status-badge";
export { MetricCard } from "@/components/design/metric-card";
export { AttentionList } from "@/components/design/attention-list";
export { FilterToolbar } from "@/components/design/filter-toolbar";
export { DataTableShell } from "@/components/design/data-table-shell";
export { ModuleSubnav } from "@/components/design/module-subnav";
export { DetailSection } from "@/components/design/detail-section";
export { ActivityTimeline } from "@/components/design/activity-timeline";
export { DataRefreshBanner, DataRefreshOverlay, DataRefreshShell } from "@/components/design/data-refresh-overlay";
export {
  DEFAULT_MOTION,
  InlineLoader,
  KoinXLoader,
  PageLoader,
} from "@/components/ui/KoinXLoader";

export function SourceBadge({ metric }: { metric?: Metric | null }) {
  const label = sourceLabel(metric);
  const tone =
    label === "Freshdesk"
      ? "bg-emerald-100 text-emerald-900"
      : label === "Freshdesk sample"
        ? "bg-sky-100 text-sky-900"
        : label === "Admin override"
          ? "bg-sky-100 text-sky-950"
          : label === "Calculated"
            ? "bg-stone-200 text-stone-800"
            : "bg-orange-100 text-orange-950";
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ${tone}`}>{label}</span>;
}

export function Delta({ value, good }: { value: number | null; good: "up" | "down" }) {
  if (value == null) return <span className="text-xs text-muted-foreground">—</span>;
  if (Math.abs(value) < 0.05) return <span className="text-xs text-muted-foreground">—</span>;
  const favorable = good === "up" ? value > 0 : value < 0;
  const arrow = value > 0 ? "↑" : "↓";
  return (
    <span className={`text-xs font-medium ${favorable ? "text-emerald-700" : "text-rose-700"}`}>
      {arrow} {Math.abs(value).toLocaleString("en-IN")} vs last week
    </span>
  );
}

/** @deprecated use PageHeader from design — kept for modules not yet migrated */
export function PageHeaderLegacy({ eyebrow, title, action }: { eyebrow?: string; title: string; action?: ReactNode }) {
  return <PageHeader eyebrow={eyebrow} title={title} action={action} />;
}

export function Empty({
  title,
  body,
  bodyClassName,
}: {
  title: string;
  body: string;
  bodyClassName?: string;
}) {
  return <EmptyState title={title} body={body} bodyClassName={bodyClassName} />;
}

/** @param page Use full-page KoinX logo (route / first paint). Default: centred inline loader for panels and tables. */
export function LoadingBlock({ label, page }: { label?: string; page?: boolean }) {
  if (page) return <PageLoader label={label ?? "Loading…"} />;
  return (
    <div className="flex min-h-[10rem] w-full items-center justify-center py-8">
      <InlineLoader label={label ?? "Loading…"} />
    </div>
  );
}

export function ErrorBlock({ message }: { message: string }) {
  return (
    <div className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive shadow-[var(--shadow-card)]">
      {message}
    </div>
  );
}
