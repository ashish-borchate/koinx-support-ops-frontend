import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatCard } from "@/components/filter-stat";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Empty, ErrorBlock, LoadingBlock, PageHeader } from "@/components/bits";
import { GuideContentViewer } from "@/components/guide-content-viewer";
import { DocumentationDetailCard } from "@/components/documentation-detail-card";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { normalizeDocumentationSource } from "@/lib/documentation-links";
import { formatWhen } from "@/lib/format";
import { toKoinxPublishedDocumentationUrl } from "@/lib/koinx-published-url";
import {
  PG_REVIEW_SCREENSHOT_ACCEPT,
  fileToUploadPayload,
  formatFileSize,
} from "@/lib/pg-review-screenshot";
import { STALE } from "@/lib/query-client";
import { Badge } from "@/components/ui/badge";

type DailyDashboard = {
  todayIst: string;
  todayReview: "pending" | "completed" | "not_required";
  todayIsWorkingDay: boolean;
  noPublishedGuides: boolean;
  guidesPerDay: number;
  todayAudits: { target: number; pending: number; completed: number; voluntaryExtra: number; label: string };
  allDoneMessage: string | null;
  assignments: {
    assignmentId: string;
    id: string;
    title: string;
    productArea: string;
    status: "pending" | "completed";
  }[];
  stats: { guidesReviewedInRotation: number; rotationProgress: string };
};

type ReviewGuidePayload = {
  guide: {
    id: string;
    title: string;
    productArea: string;
    summary: string;
    content: string;
    documentationSource?: string;
    workingDocUrl?: string;
    mintlifyUrl?: string;
    publishedContentVersionAt: string;
  };
  assignmentId: string | null;
  rotationId: string;
  todayIst: string;
  voluntaryExtra?: boolean;
};

function YesNoNa({
  value,
  onChange,
  allowNa,
}: {
  value: string;
  onChange: (v: string) => void;
  allowNa?: boolean;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {(["yes", "no", ...(allowNa ? ["na"] : [])] as const).map((opt) => (
        <Button
          key={opt}
          type="button"
          size="sm"
          variant={value === opt ? "default" : "outline"}
          onClick={() => onChange(opt)}
        >
          {opt === "na" ? "Not Applicable" : opt === "yes" ? "Yes" : "No"}
        </Button>
      ))}
    </div>
  );
}

export function ProductGuideDailyReviewPage() {
  const { effective } = useAuth();
  const dash = useQuery({
    queryKey: ["pg-daily-review"],
    queryFn: () => api<DailyDashboard>("/api/product-guides/daily-review"),
    enabled: effective?.roleKey === "agent",
    staleTime: STALE.operational,
    refetchOnMount: "always",
  });

  if (effective?.roleKey !== "agent") {
    return <ErrorBlock message="Daily Review is available to Agents only." />;
  }
  if (dash.isLoading) return <LoadingBlock page />;
  if (dash.isError || !dash.data) return <ErrorBlock message={dash.error?.message || "Unable to load daily review"} />;

  const data = dash.data;
  const audits = data.todayAudits;

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Knowledge" title="Daily Review" />
      <p className="text-sm text-muted-foreground">
        Two guides are assigned each working day (IST). Finish those before optional extra audits from the Guides tab.
      </p>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">{audits.label}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-semibold">
              {audits.completed} / {audits.target}
            </div>
            {audits.voluntaryExtra > 0 ? (
              <p className="mt-1 text-xs text-muted-foreground">+{audits.voluntaryExtra} extra</p>
            ) : null}
          </CardContent>
        </Card>
        <StatCard label="Pending today" value={audits.pending} />
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Rotation progress</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">{data.stats.rotationProgress}</CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Status</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold capitalize">
            {data.todayReview === "not_required" && !data.assignments.length ? "Not required" : data.todayReview}
          </CardContent>
        </Card>
      </div>
      {data.noPublishedGuides ? (
        <Empty title="No published guides" body="There are no published guides to review yet." />
      ) : data.assignments.length === 0 ? (
        <Card>
          <CardContent className="p-4 text-sm text-muted-foreground">
            {data.allDoneMessage ||
              (data.todayReview === "completed"
                ? "You finished all assigned audits for today. Great work."
                : data.todayIsWorkingDay
                  ? "Your assignments are being prepared. Refresh shortly or check back after you go online."
                  : "No assigned audits for today.")}
          </CardContent>
        </Card>
      ) : (
        <>
          {data.allDoneMessage ? (
            <p className="text-sm font-medium text-emerald-800 dark:text-emerald-200">{data.allDoneMessage}</p>
          ) : null}
        <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-[var(--shadow-card)]">
          <table className="w-full min-w-[520px] text-sm">
            <thead className="text-left text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">Assigned guide</th>
                <th className="px-3 py-3 font-medium">Category</th>
                <th className="px-3 py-3 font-medium" />
              </tr>
            </thead>
            <tbody>
              {data.assignments.map((guide) => (
                <tr key={guide.assignmentId} className="border-t border-border/60 hover:bg-muted/40">
                  <td className="px-4 py-3 font-medium">
                    <span className="inline-flex flex-wrap items-center gap-2">
                      {guide.title}
                      {guide.status === "completed" ? (
                        <Badge variant="secondary" className="border border-emerald-500/40 bg-emerald-500/10 text-[10px] text-emerald-800 dark:text-emerald-200">
                          Done
                        </Badge>
                      ) : null}
                    </span>
                  </td>
                  <td className="px-3 py-3 text-muted-foreground">{guide.productArea}</td>
                  <td className="px-3 py-3 text-right">
                    {guide.status === "completed" ? (
                      <span className="text-xs text-muted-foreground">Completed</span>
                    ) : (
                      <Button type="button" size="sm" asChild>
                        <Link to={`/product-guides/daily-review/${guide.id}`}>Review</Link>
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </>
      )}
    </div>
  );
}

export function ProductGuideDailyReviewFormPage() {
  const { guideId } = useParams();
  const [searchParams] = useSearchParams();
  const voluntaryExtra = searchParams.get("voluntary") === "true";
  const navigate = useNavigate();
  const client = useQueryClient();
  const { effective } = useAuth();

  const [q1, setQ1] = useState("");
  const [q1d, setQ1d] = useState("");
  const [q2, setQ2] = useState("");
  const [q2d, setQ2d] = useState("");
  const [q3, setQ3] = useState("");
  const [q3d, setQ3d] = useState("");
  const [q4, setQ4] = useState("");
  const [q4d, setQ4d] = useState("");
  const [q5, setQ5] = useState("");
  const [screenshotFile, setScreenshotFile] = useState<File | null>(null);

  const payload = useQuery({
    queryKey: ["pg-daily-review-guide", guideId],
    queryFn: () =>
      api<ReviewGuidePayload>(
        `/api/product-guides/daily-review/${guideId}${voluntaryExtra ? "?voluntary=true" : ""}`,
      ),
    enabled: Boolean(guideId) && effective?.roleKey === "agent",
    refetchOnMount: "always",
  });

  const submit = useMutation({
    mutationFn: async (): Promise<{ message?: string }> => {
      let outdatedScreenshot: Awaited<ReturnType<typeof fileToUploadPayload>> | undefined;
      if (q2 === "no" && screenshotFile) {
        outdatedScreenshot = await fileToUploadPayload(screenshotFile);
      }
      return api<{ message?: string }>(`/api/product-guides/daily-review/${guideId}/submit`, {
        method: "POST",
        body: JSON.stringify({
          publishedContentVersionAt: payload.data!.guide.publishedContentVersionAt,
          answers: {
            informationCorrect: { answer: q1, details: q1 === "no" ? q1d : undefined },
            screenshotsAccurate: { answer: q2, details: q2 === "no" ? q2d : undefined },
            missingInformation: { answer: q3, details: q3 === "yes" ? q3d : undefined },
            linksWorking: { answer: q4, details: q4 === "no" ? q4d : undefined },
            suggestions: q5 || undefined,
          },
          outdatedScreenshot,
          voluntaryExtra: voluntaryExtra || undefined,
        }),
      });
    },
    onSuccess: (res) => {
      toast.success(res.message || "Review submitted");
      void client.invalidateQueries({ queryKey: ["pg-daily-review"] });
      navigate("/product-guides/daily-review");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (effective?.roleKey !== "agent") {
    return <ErrorBlock message="Daily Review is available to Agents only." />;
  }
  if (payload.isLoading) return <LoadingBlock page />;
  if (payload.isError || !payload.data) {
    return <ErrorBlock message={payload.error?.message || "Unable to load guide"} />;
  }

  const guide = payload.data.guide;
  const source = normalizeDocumentationSource(guide.documentationSource);

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Assigned audit" title={guide.title} />
      {payload.data.voluntaryExtra ? (
        <p className="text-sm text-muted-foreground">Voluntary extra audit — does not change today&apos;s required quota.</p>
      ) : null}
      <DocumentationDetailCard
        kind="productGuides"
        recordId={guide.id}
        workflowSnapshot="Published"
        source={source}
        workingDocUrl={guide.workingDocUrl || ""}
        confirmedPublishedUrl={toKoinxPublishedDocumentationUrl(guide.mintlifyUrl || "")}
        publicationPhase="published"
        layout="compact"
      />
      <GuideContentViewer content={guide.content || guide.summary} title={guide.title} />
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Review checklist</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="space-y-2">
            <Label>Is the information correct and up to date?</Label>
            <YesNoNa value={q1} onChange={setQ1} />
            {q1 === "no" ? <Textarea value={q1d} onChange={(e) => setQ1d(e.target.value)} placeholder="What is wrong?" /> : null}
          </div>
          <div className="space-y-2">
            <Label>Are screenshots and UI steps accurate?</Label>
            <YesNoNa value={q2} onChange={setQ2} allowNa />
            {q2 === "no" ? (
              <>
                <Textarea value={q2d} onChange={(e) => setQ2d(e.target.value)} placeholder="What is outdated?" />
                <div>
                  <Label>Attach screenshot (optional)</Label>
                  <input
                    type="file"
                    accept={PG_REVIEW_SCREENSHOT_ACCEPT}
                    onChange={(e) => setScreenshotFile(e.target.files?.[0] ?? null)}
                  />
                  {screenshotFile ? (
                    <p className="text-xs text-muted-foreground mt-1">
                      {screenshotFile.name} · {formatFileSize(screenshotFile.size)}
                    </p>
                  ) : null}
                </div>
              </>
            ) : null}
          </div>
          <div className="space-y-2">
            <Label>Is important information missing?</Label>
            <YesNoNa value={q3} onChange={setQ3} />
            {q3 === "yes" ? <Textarea value={q3d} onChange={(e) => setQ3d(e.target.value)} placeholder="What should be added?" /> : null}
          </div>
          <div className="space-y-2">
            <Label>Are links working?</Label>
            <YesNoNa value={q4} onChange={setQ4} allowNa />
            {q4 === "no" ? <Textarea value={q4d} onChange={(e) => setQ4d(e.target.value)} placeholder="Which links?" /> : null}
          </div>
          <div className="space-y-2">
            <Label>Suggestions (optional)</Label>
            <Textarea value={q5} onChange={(e) => setQ5(e.target.value)} />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              disabled={submit.isPending || !q1 || !q2 || !q3 || !q4}
              onClick={() => submit.mutate()}
            >
              Submit review
            </Button>
            <Button type="button" variant="outline" onClick={() => navigate("/product-guides/daily-review")}>
              Cancel
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">Last loaded {formatWhen(new Date().toISOString())}</p>
        </CardContent>
      </Card>
    </div>
  );
}