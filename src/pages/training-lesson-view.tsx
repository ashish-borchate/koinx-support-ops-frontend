import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, Check, Flag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { TrainingEditor } from "@/training/training-editor";
import { useAuth } from "@/lib/auth";
import { TrainingPlayerShell } from "@/components/training/training-player-shell";
import { TrainingKeyIdeaCard, TrainingLessonSections } from "@/training/training-lesson-sections";
import { prepareLearnerContent } from "@/training/prepare-learner-content";
import { useMemo } from "react";
import { ReportIssueDialog, type ReportIssueSource } from "@/components/report-issue-dialog";

type LessonPayload = {
  lesson: {
    id: string;
    courseId: string;
    title: string;
    summary60s: string;
    estMinutes: number;
    page: { id: string; title: string; content: unknown } | null;
    completed: boolean;
  };
  context: {
    moduleTitle: string;
    moduleOrder: number;
    sectionTitle: string;
    lessonIndexInSection: number;
    lessonCountInSection: number;
    prevLessonId: string | null;
    nextLessonId: string | null;
  } | null;
  quickCheckQuizId: string | null;
};

function isLastInSectionPayload(payload: LessonPayload) {
  const ctx = payload.context;
  return ctx ? ctx.lessonIndexInSection >= ctx.lessonCountInSection : false;
}

export function TrainingLessonViewPage() {
  const { courseId, lessonId } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { can } = useAuth();
  const [draftContent, setDraftContent] = useState<unknown | null>(null);
  const [reportOpen, setReportOpen] = useState(false);

  const lesson = useQuery({
    queryKey: ["training", "lesson", lessonId],
    queryFn: () => api<LessonPayload>(`/api/training/lessons/${lessonId}`),
    enabled: Boolean(lessonId),
  });

  const complete = useMutation({
    mutationFn: () => api(`/api/training/lessons/${lessonId}/complete`, { method: "POST", body: JSON.stringify({}) }),
    onSuccess: () => {
      toast.success("Lesson complete");
      void qc.invalidateQueries({ queryKey: ["training"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const savePage = useMutation({
    mutationFn: (content: unknown) =>
      api(`/api/training/lessons/${lessonId}/page`, {
        method: "PUT",
        body: JSON.stringify({ content }),
      }),
    onSuccess: () => toast.success("Lesson saved"),
  });

  const onEditorChange = useCallback((json: unknown) => setDraftContent(json), []);

  const goPrev = useCallback(() => {
    const prev = lesson.data?.context?.prevLessonId;
    if (prev && courseId) navigate(`/training/courses/${courseId}/lessons/${prev}`);
  }, [lesson.data?.context?.prevLessonId, courseId, navigate]);

  const goNext = useCallback(() => {
    const payload = lesson.data;
    const ctx = payload?.context;
    if (!courseId) return;
    if (!ctx?.nextLessonId && payload?.quickCheckQuizId && payload && isLastInSectionPayload(payload)) {
      navigate(`/training/quizzes/${payload.quickCheckQuizId}?course=${courseId}`);
      return;
    }
    if (ctx?.nextLessonId) navigate(`/training/courses/${courseId}/lessons/${ctx.nextLessonId}`);
  }, [lesson.data, courseId, navigate]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === "ArrowLeft") goPrev();
      if (e.key === "ArrowRight") goNext();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [goPrev, goNext]);

  const L = lesson.data?.lesson;
  const learnerContent = useMemo(
    () => (L?.page?.content ? prepareLearnerContent(L.page.content, L.summary60s || "", false) : []),
    [L?.page?.content, L?.summary60s],
  );

  if (!courseId || !lessonId) return null;

  if (lesson.isLoading || !lesson.data || !L) {
    return (
      <TrainingPlayerShell courseId={courseId} topBar={<span />} footer={<span />}>
        <div className="h-48 animate-pulse rounded-2xl bg-muted" />
      </TrainingPlayerShell>
    );
  }

  const ctx = lesson.data.context;
  const reportSource: ReportIssueSource = {
    sourceType: "training",
    sourceId: L.page?.id || L.id,
    sourceTypeLabel: "Training",
    sourceLabel: L.title,
    sourceHref: `/training/courses/${courseId}/lessons/${lessonId}`,
  };

  const breadcrumb = ctx
    ? `Module ${ctx.moduleOrder} › ${ctx.sectionTitle} › Lesson ${ctx.lessonIndexInSection} of ${ctx.lessonCountInSection}`
    : L.title;

  const isLastInSection = ctx ? ctx.lessonIndexInSection >= ctx.lessonCountInSection : false;
  const nextLabel =
    isLastInSection && lesson.data.quickCheckQuizId ? "Take quick check" : "Next";

  return (
    <TrainingPlayerShell
      courseId={courseId}
      topBar={
        <div className="flex items-center justify-between gap-3">
          <p className="truncate text-[13px] text-muted-foreground">{breadcrumb}</p>
          <div className="flex shrink-0 items-center gap-2">
            <span className="hidden rounded-full border border-border px-2.5 py-1 text-[13px] text-muted-foreground sm:inline">
              ~{L.estMinutes} min
            </span>
            {can("reported_issues.create") ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-9 w-9 px-0"
                title="Report issue"
                aria-label="Report issue"
                onClick={() => setReportOpen(true)}
              >
                <Flag className="size-4" />
              </Button>
            ) : null}
          </div>
        </div>
      }
      footer={
        <>
          <Button type="button" variant="outline" className="h-11 rounded-[10px]" disabled={!ctx?.prevLessonId} onClick={goPrev}>
            <ArrowLeft className="mr-2 size-4" />
            Previous
          </Button>
          <Button
            type="button"
            className="h-11 rounded-[10px]"
            disabled={L.completed || complete.isPending}
            onClick={() => complete.mutate()}
          >
            <Check className="mr-2 size-4" />
            {L.completed ? "Completed" : "Mark complete"}
          </Button>
          <Button
            type="button"
            variant="secondary"
            className="h-11 rounded-[10px]"
            onClick={goNext}
            disabled={!ctx?.nextLessonId && !(isLastInSection && lesson.data.quickCheckQuizId)}
          >
            {nextLabel}
            <ArrowRight className="ml-2 size-4" />
          </Button>
        </>
      }
    >
      <h1 className="text-[28px] font-semibold leading-9 tracking-tight">{L.title}</h1>
      <TrainingKeyIdeaCard summary={L.summary60s} />
      {can("training.edit") && L.page ? (
        <div className="mt-8 space-y-4">
          <TrainingEditor initialContent={L.page.content} onChange={onEditorChange} />
          <Button
            variant="secondary"
            className="h-11 rounded-[10px]"
            disabled={savePage.isPending || draftContent == null}
            onClick={() => draftContent && savePage.mutate(draftContent)}
          >
            Save lesson content
          </Button>
        </div>
      ) : L.page ? (
        <div key={lessonId} className="mt-8 text-[17px] leading-7">
          <TrainingLessonSections content={learnerContent} />
        </div>
      ) : null}
      <ReportIssueDialog open={reportOpen} onOpenChange={setReportOpen} source={reportSource} />
    </TrainingPlayerShell>
  );
}