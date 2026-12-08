import { Link, useParams, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { FilterStat, toggleStringFilter } from "@/components/filter-stat";
import { Empty, ErrorBlock, LoadingBlock, PageHeader } from "@/components/bits";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatCalendarDate, formatWhen } from "@/lib/format";
import { STALE } from "@/lib/query-client";
import { ProductGuideTabLink } from "@/components/product-guide-tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { pgReviewOutdatedScreenshotPath } from "@/lib/pg-review-screenshot";
import { cn } from "@/lib/utils";

type FeedbackFilter = "all" | "issues" | "guides" | "today";

type FeedbackSummary = {
  stats: { totalReviews: number; reviewsWithIssues: number; guidesWithFeedback: number; reviewsToday: number };
  view: "guides" | "reviews";
  guides: {
    guideId: string;
    guideTitle: string;
    productArea: string;
    reviewCount: number;
    issuesCount: number;
    latestReviewedAt: string;
    latestReviewerName: string;
  }[];
  reviews?: {
    id: string;
    agentName: string;
    guideId: string;
    guideTitle: string;
    reviewedAt: string;
    hasIssues: boolean;
    comment: string;
  }[];
};

const FILTER_LABELS: Record<FeedbackFilter, string> = {
  all: "All reviews",
  issues: "Reviews with issues",
  guides: "Guides with feedback",
  today: "Reviews today",
};

function parseFilter(raw: string | null): FeedbackFilter {
  if (raw === "issues" || raw === "guides" || raw === "today") return raw;
  return "all";
}

function canViewFeedback(roleKey?: string) {
  return roleKey === "admin" || roleKey === "supervisor";
}

export function ProductGuideAgentFeedbackPage() {
  const { effective } = useAuth();
  const [params, setParams] = useSearchParams();
  const filter = parseFilter(params.get("filter"));

  const summary = useQuery({
    queryKey: ["pg-agent-feedback", filter],
    queryFn: () => {
      const qs = new URLSearchParams();
      if (filter !== "all") qs.set("filter", filter);
      return api<FeedbackSummary>(`/api/product-guides/agent-feedback?${qs.toString()}`);
    },
    enabled: canViewFeedback(effective?.roleKey),
    staleTime: STALE.operational,
    refetchOnMount: "always",
  });

  const setFilter = (next: FeedbackFilter) => {
    const value = toggleStringFilter(filter, next, "all");
    if (value === "all") setParams({});
    else setParams({ filter: value });
  };

  if (!canViewFeedback(effective?.roleKey)) {
    return <ErrorBlock message="Agent Feedback is available to Supervisor and Admin only." />;
  }
  if (summary.isLoading) return <LoadingBlock page />;
  if (summary.isError || !summary.data) return <ErrorBlock message={summary.error?.message || "Unable to load feedback"} />;

  const data = summary.data;
  const showReviewsTable = data.view === "reviews" && filter === "today";
  const rowsEmpty = showReviewsTable ? (data.reviews ?? []).length === 0 : data.guides.length === 0;

  return (
    <div className="mx-auto max-w-[1400px] space-y-6 px-1">
      <PageHeader eyebrow="Knowledge" title="Agent Feedback" />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <FilterStat
          label="Total reviews"
          value={data.stats.totalReviews}
          active={filter === "all"}
          onClick={() => setFilter("all")}
        />
        <FilterStat
          label="Reviews with issues"
          value={data.stats.reviewsWithIssues}
          active={filter === "issues"}
          onClick={() => setFilter("issues")}
        />
        <FilterStat
          label="Guides with feedback"
          value={data.stats.guidesWithFeedback}
          active={filter === "guides"}
          onClick={() => setFilter("guides")}
        />
        <FilterStat
          label="Reviews today"
          value={data.stats.reviewsToday}
          active={filter === "today"}
          onClick={() => setFilter("today")}
        />
      </div>

      {filter !== "all" ? (
        <p className="text-sm text-muted-foreground">
          Showing: {FILTER_LABELS[filter]}{" "}
          <button type="button" className="font-medium text-primary hover:underline" onClick={() => setParams({})}>
            Clear
          </button>
        </p>
      ) : null}

      {rowsEmpty ? (
        <Empty title="No agent reviews yet" body="Submitted daily reviews will appear here grouped by guide." />
      ) : showReviewsTable ? (
        <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-[var(--shadow-card)]">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="text-left text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">Agent</th>
                <th className="px-3 py-3 font-medium">Guide</th>
                <th className="px-3 py-3 font-medium">Time</th>
                <th className="px-3 py-3 font-medium">Issue</th>
                <th className="px-3 py-3 font-medium">Comment</th>
              </tr>
            </thead>
            <tbody>
              {(data.reviews ?? []).map((row) => (
                <tr key={row.id} className="border-t border-border/60 hover:bg-muted/40">
                  <td className="px-4 py-3 font-medium">{row.agentName}</td>
                  <td className="px-3 py-3">
                    <Link to={`/product-guides/agent-feedback/${row.guideId}`} className="hover:text-primary">
                      {row.guideTitle}
                    </Link>
                  </td>
                  <td className="px-3 py-3 text-muted-foreground">{formatWhen(row.reviewedAt)}</td>
                  <td className="px-3 py-3">
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[11px] font-medium",
                        row.hasIssues ? "bg-amber-500/15 text-amber-900" : "bg-emerald-500/15 text-emerald-800",
                      )}
                    >
                      {row.hasIssues ? "Yes" : "No"}
                    </span>
                  </td>
                  <td className="max-w-md px-3 py-3 text-muted-foreground">{row.comment || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-[var(--shadow-card)]">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="text-left text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">Guide</th>
                <th className="px-3 py-3 font-medium">Category</th>
                <th className="px-3 py-3 font-medium">Reviews</th>
                <th className="px-3 py-3 font-medium">With issues</th>
                <th className="px-3 py-3 font-medium">Latest</th>
              </tr>
            </thead>
            <tbody>
              {data.guides.map((row) => (
                <tr key={row.guideId} className="border-t border-border/60 hover:bg-muted/40">
                  <td className="px-4 py-3">
                    <Link to={`/product-guides/agent-feedback/${row.guideId}`} className="font-medium hover:text-primary">
                      {row.guideTitle}
                    </Link>
                  </td>
                  <td className="px-3 py-3">{row.productArea}</td>
                  <td className="px-3 py-3">{row.reviewCount}</td>
                  <td className="px-3 py-3">{row.issuesCount}</td>
                  <td className="px-3 py-3 text-muted-foreground">
                    {row.latestReviewerName} · {formatWhen(row.latestReviewedAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function ProductGuideAgentFeedbackDetailPage() {
  const { guideId } = useParams();
  const { effective } = useAuth();
  const [searchParams] = useSearchParams();
  const hasIssues = searchParams.get("hasIssues");

  const detail = useQuery({
    queryKey: ["pg-agent-feedback", guideId, hasIssues],
    queryFn: () => {
      const qs = new URLSearchParams();
      if (hasIssues === "true") qs.set("hasIssues", "true");
      if (hasIssues === "false") qs.set("hasIssues", "false");
      return api<{
        guide: { id: string; title: string; productArea: string; status: string };
        reviews: {
          id: string;
          agentName: string;
          reviewedAt: string;
          reviewDateIst: string;
          rotationId: string;
          hasIssues: boolean;
          answers: Record<string, { answer?: string; details?: string; suggestions?: string }>;
          outdatedScreenshot?: { originalName: string; contentType: string; size: number } | null;
        }[];
      }>(`/api/product-guides/agent-feedback/${guideId}?${qs.toString()}`);
    },
    enabled: Boolean(guideId) && canViewFeedback(effective?.roleKey),
    refetchOnMount: "always",
  });

  if (!canViewFeedback(effective?.roleKey)) {
    return <ErrorBlock message="Agent Feedback is available to Supervisor and Admin only." />;
  }
  if (detail.isLoading) return <LoadingBlock />;
  if (detail.isError || !detail.data) return <ErrorBlock message={detail.error?.message || "Not found"} />;

  const { guide, reviews } = detail.data;

  return (
    <div className="space-y-6">
      <Link to="/product-guides/agent-feedback" className="text-sm text-muted-foreground hover:text-foreground">← Agent Feedback</Link>
      <PageHeader eyebrow={guide.productArea} title={guide.title} />
      <div className="flex flex-wrap gap-2">
        <ProductGuideTabLink id={guide.id} title={guide.title} className="text-sm text-primary hover:underline">
          Open product guide →
        </ProductGuideTabLink>
      </div>
      <div className="space-y-4">
        {reviews.map((rev) => (
          <Card key={rev.id} className={rev.hasIssues ? "border-amber-200/80" : undefined}>
            <CardHeader className="pb-2">
              <CardTitle className="text-base flex flex-wrap items-center gap-2">
                <span>{rev.agentName}</span>
                <span className="text-xs font-normal text-muted-foreground">
                  {formatCalendarDate(rev.reviewDateIst)} · {formatWhen(rev.reviewedAt)}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                    rev.hasIssues ? "bg-amber-100 text-amber-900" : "bg-emerald-50 text-emerald-800"
                  }`}
                >
                  {rev.hasIssues ? "Issues identified" : "No issues reported"}
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <p><strong>Information correct:</strong> {rev.answers.informationCorrect?.answer}
                {rev.answers.informationCorrect?.details ? ` — ${rev.answers.informationCorrect.details}` : ""}</p>
              <p><strong>Screenshots/UI:</strong> {rev.answers.screenshotsAccurate?.answer}
                {rev.answers.screenshotsAccurate?.details ? ` — ${rev.answers.screenshotsAccurate.details}` : ""}</p>
              {rev.outdatedScreenshot ? (
                <div className="rounded-lg border bg-muted/30 p-3">
                  <p className="text-xs font-medium text-muted-foreground">Outdated UI screenshot</p>
                  <p className="text-xs text-muted-foreground">{rev.outdatedScreenshot.originalName}</p>
                  {rev.outdatedScreenshot.contentType.startsWith("image/") ? (
                    <a
                      href={pgReviewOutdatedScreenshotPath(rev.id, true)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-2 block"
                    >
                      <img
                        src={pgReviewOutdatedScreenshotPath(rev.id, true)}
                        alt="Screenshot attached to review"
                        className="max-h-64 max-w-full rounded-md border object-contain"
                      />
                    </a>
                  ) : (
                    <a
                      href={pgReviewOutdatedScreenshotPath(rev.id, false)}
                      className="mt-2 inline-block text-sm font-medium text-primary hover:underline"
                    >
                      Download attachment
                    </a>
                  )}
                </div>
              ) : null}
              <p><strong>Missing information:</strong> {rev.answers.missingInformation?.answer}
                {rev.answers.missingInformation?.details ? ` — ${rev.answers.missingInformation.details}` : ""}</p>
              <p><strong>Links:</strong> {rev.answers.linksWorking?.answer}
                {rev.answers.linksWorking?.details ? ` — ${rev.answers.linksWorking.details}` : ""}</p>
              {(rev.answers as { suggestions?: string }).suggestions ? (
                <p><strong>Suggestions:</strong> {(rev.answers as { suggestions?: string }).suggestions}</p>
              ) : null}
              <p className="text-xs text-muted-foreground">Rotation · {rev.rotationId.slice(0, 8)}…</p>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}