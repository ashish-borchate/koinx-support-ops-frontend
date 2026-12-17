import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { ArrowRight, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { TrainingEditor } from "@/training/training-editor";
import { useAuth } from "@/lib/auth";
import { TrainingPlayerShell, useTrainingPlayer } from "@/components/training/training-player-shell";
import { TrainingKeyIdeaCard, TrainingLessonSections } from "@/training/training-lesson-sections";
import { prepareLearnerContent } from "@/training/prepare-learner-content";
import { ReportIssueDialog, type ReportIssueSource } from "@/components/report-issue-dialog";
import { NotionLessonNav } from "@/components/training/lesson-on-page-toc";
import {
  TrainingLessonCommentProvider,
  LessonCommentsBottomButton,
  LessonReportButton,
  useLessonCommentsUi,
} from "@/components/training/training-lesson-inline-comments";
import { LessonBreadcrumb } from "@/components/training/lesson-breadcrumb";
import { adjacentLessonTitles, lessonPositionInCourse, quizForRef } from "@/lib/training-course-utils";
import { TrainingCoursePlayerBar } from "@/components/training/training-course-player-bar";
import { normalizeTrainingInitialContent } from "@/training/normalize-content";
import { extractLessonSectionHeadings, keyIdeaDisplaySummary } from "@/lib/lesson-heading";

type LessonPayload = {
  lesson: {
    id: string;
    courseId: string;
    title: string;
    summary60s: string;
    estMinutes: number;
    page: { id: string; title: string; content: unknown; draftContent?: unknown | null } | null;
    completed: boolean;
  };
  context: {
    moduleId: string;
    moduleTitle: string;
    moduleOrder: number;
    sectionId: string;
    sectionTitle: string;
    lessonIndexInSection: number;
    lessonCountInSection: number;
    prevLessonId: string | null;
    nextLessonId: string | null;
  } | null;
  quickCheckQuizId: string | null;
};

export function TrainingLessonViewPage() {
  const { courseId, lessonId } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { can } = useAuth();
  const canEdit = can("training.edit");
  const [editMode, setEditMode] = useState(false);
  const [draftContent, setDraftContent] = useState<unknown | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const player = useTrainingPlayer(courseId);

  const lesson = useQuery({
    queryKey: ["training", "lesson", lessonId],
    queryFn: () => api<LessonPayload>(`/api/training/lessons/${lessonId}`),
    enabled: Boolean(lessonId),
  });

  const complete = useMutation({
    mutationFn: () => api(`/api/training/lessons/${lessonId}/complete`, { method: "POST", body: JSON.stringify({}) }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["training"] });
      void qc.invalidateQueries({ queryKey: ["training", "player", courseId] });
      void qc.invalidateQueries({ queryKey: ["training", "lesson", lessonId] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const savePage = useMutation({
    mutationFn: ({ content, publish }: { content: unknown; publish: boolean }) =>
      api(`/api/training/lessons/${lessonId}/page`, {
        method: "PUT",
        body: JSON.stringify({ content, publish }),
      }),
    onSuccess: (_data, vars) => {
      void qc.invalidateQueries({ queryKey: ["training", "lesson", lessonId] });
      if (vars.publish) {
        toast.success("Lesson published");
        setEditMode(false);
        setDraftContent(null);
      } else {
        toast.success("Draft saved");
      }
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const L = lesson.data?.lesson;
  const learnerContent = useMemo(
    () => (L?.page?.content ? prepareLearnerContent(L.page.content, L.summary60s || "", editMode) : []),
    [L?.page?.content, L?.summary60s, editMode],
  );
  const headings = useMemo(() => extractLessonSectionHeadings(learnerContent), [learnerContent]);
  const keyIdea = useMemo(
    () => keyIdeaDisplaySummary(L?.summary60s || "", L?.page?.content),
    [L?.summary60s, L?.page?.content],
  );

  const editorSeedContent = useMemo(() => {
    if (!L?.page) return null;
    const raw = L.page.draftContent ?? L.page.content;
    return normalizeTrainingInitialContent(raw);
  }, [L?.page]);

  const enterEditMode = useCallback(() => {
    if (editorSeedContent) setDraftContent(editorSeedContent);
    setEditMode(true);
  }, [editorSeedContent]);

  const cancelEdit = useCallback(() => {
    setEditMode(false);
    setDraftContent(null);
  }, []);

  const adjacent = player.data && lessonId ? adjacentLessonTitles(player.data, lessonId) : { prev: null, next: null };

  const goPrev = useCallback(() => {
    if (adjacent.prev && courseId) navigate(`/training/courses/${courseId}/lessons/${adjacent.prev.id}`);
  }, [adjacent.prev, courseId, navigate]);

  const goNext = useCallback(
    (opts?: { afterComplete?: boolean }) => {
      const payload = lesson.data;
      const ctx = payload?.context;
      if (!courseId || !ctx) return;
      const lastInSection = ctx.lessonIndexInSection >= ctx.lessonCountInSection;
      if (lastInSection && player.data) {
        const sectionQuiz = quizForRef(player.data, "section", ctx.sectionId);
        const secState = player.data.sectionStates[ctx.sectionId];
        if (sectionQuiz && !secState?.quizPassed) {
          navigate(`/training/quizzes/${sectionQuiz.id}?course=${courseId}`);
          return;
        }
      }
      if (payload?.quickCheckQuizId && lastInSection) {
        navigate(`/training/quizzes/${payload.quickCheckQuizId}?course=${courseId}`);
        return;
      }
      const unlockNext = opts?.afterComplete;
      if (ctx.nextLessonId) {
        const nextLocked = !unlockNext && player.data?.lessonStates[ctx.nextLessonId]?.locked;
        if (!nextLocked) {
          navigate(`/training/courses/${courseId}/lessons/${ctx.nextLessonId}`);
          return;
        }
      }
      if (adjacent.next) {
        const adjLocked = !unlockNext && player.data?.lessonStates[adjacent.next.id]?.locked;
        if (!adjLocked) {
          navigate(`/training/courses/${courseId}/lessons/${adjacent.next.id}`);
        }
      }
    },
    [lesson.data, courseId, navigate, adjacent.next, player.data],
  );

  const continueToNextChapter = useCallback(async () => {
    const payload = lesson.data;
    if (!payload || !courseId) return;
    if (!payload.lesson.completed) {
      await complete.mutateAsync();
      goNext({ afterComplete: true });
      return;
    }
    goNext();
  }, [lesson.data, courseId, complete, goNext]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (editMode) return;
      if (e.key === "ArrowLeft") goPrev();
      if (e.key === "ArrowRight") void continueToNextChapter();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [goPrev, continueToNextChapter, editMode]);

  if (!courseId || !lessonId) return null;

  if (lesson.isLoading || !lesson.data || !L) {
    return (
      <TrainingPlayerShell courseId={courseId}>
        <div className="h-40 animate-pulse rounded-xl bg-muted" />
      </TrainingPlayerShell>
    );
  }

  const ctx = lesson.data.context;
  const courseTitle = player.data?.course.title || "Course";
  const isLastInSection = ctx ? ctx.lessonIndexInSection >= ctx.lessonCountInSection : false;
  const sectionQuiz =
    player.data && ctx ? quizForRef(player.data, "section", ctx.sectionId) : null;
  const sectionQuizPending =
    isLastInSection && sectionQuiz && !player.data?.sectionStates[ctx!.sectionId]?.quizPassed;
  const nextDestLabel =
    adjacent.next?.title || (isLastInSection && (sectionQuiz || lesson.data.quickCheckQuizId) ? "Quick check" : null);
  const hasNext =
    Boolean(adjacent.next) || sectionQuizPending || (isLastInSection && lesson.data.quickCheckQuizId);
  const nextChapterCtaLabel = nextDestLabel
    ? L.completed
      ? `Continue to next chapter: ${nextDestLabel}`
      : `Mark complete and continue to next chapter: ${nextDestLabel}`
    : L.completed
      ? "Continue to next chapter"
      : "Mark complete and continue to next chapter";

  const reportSource: ReportIssueSource = {
    sourceType: "training",
    sourceId: L.page?.id || L.id,
    sourceTypeLabel: "Training",
    sourceLabel: L.title,
    sourceHref: `/training/courses/${courseId}/lessons/${lessonId}`,
  };

  const hasDraftOnServer = L.page?.draftContent != null && L.page.draftContent !== undefined;
  const canSave = draftContent != null;

  const lessonBottomBar = (
    <LessonBottomBar
      ctx={ctx}
      courseId={courseId}
      courseTitle={courseTitle}
      estMinutes={L.estMinutes}
      editMode={editMode}
      canEdit={canEdit}
      hasDraftOnServer={hasDraftOnServer}
      savePending={savePage.isPending}
      canSave={canSave}
      onEnterEdit={enterEditMode}
      onCancelEdit={cancelEdit}
      onSaveDraft={() => canSave && savePage.mutate({ content: draftContent, publish: false })}
      onPublish={() => canSave && savePage.mutate({ content: draftContent, publish: true })}
      pageId={L.page?.id}
      canReport={can("reported_issues.create")}
      onReport={() => setReportOpen(true)}
    />
  );

  const lessonPos = player.data ? lessonPositionInCourse(player.data, lessonId) : null;
  const barSubtitle =
    lessonPos && ctx
      ? `Lesson ${lessonPos.index} of ${lessonPos.total} · ${L.title}`
      : L.title;

  return (
    <TrainingPlayerShell
      courseId={courseId}
      courseBar={({ openOutline }) =>
        player.data ? (
          <TrainingCoursePlayerBar
            data={player.data}
            onOpenOutline={openOutline}
            subtitle={barSubtitle}
            onPrev={goPrev}
            onNext={() => void continueToNextChapter()}
            prevDisabled={!adjacent.prev}
            nextDisabled={!hasNext}
          />
        ) : null
      }
    >
      {!editMode ? <NotionLessonNav headings={headings} /> : null}
      <header className="space-y-4 pb-2 pt-2">
        <h1 className="text-[30px] font-semibold leading-[38px] tracking-tight">{L.title}</h1>
        {!editMode ? <TrainingKeyIdeaCard summary={keyIdea} /> : null}
      </header>
      {editMode && L.page && editorSeedContent ? (
        <div className="mt-2">
          <TrainingEditor key={`${lessonId}-${String(hasDraftOnServer)}`} initialContent={editorSeedContent} onChange={setDraftContent} />
        </div>
      ) : L.page ? (
        <TrainingLessonCommentProvider pageId={L.page.id}>
          <LessonCommentDeepLink pageId={L.page.id} />
          <div key={lessonId} className="mt-4 pb-16">
            <TrainingLessonSections content={learnerContent} hideEmptyWatch />
            {!editMode && hasNext ? (
              <div className="mt-8 flex flex-col gap-3 rounded-xl border border-border bg-muted/20 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 text-sm text-muted-foreground">
                  {adjacent.prev ? (
                    <button type="button" className="text-left hover:text-foreground" onClick={goPrev}>
                      ← Previous: {adjacent.prev.title}
                    </button>
                  ) : (
                    <span />
                  )}
                </div>
                <Button
                  type="button"
                  className="h-9 shrink-0 px-4 text-sm"
                  disabled={complete.isPending}
                  onClick={() => void continueToNextChapter()}
                >
                  <span className="line-clamp-2 text-left sm:line-clamp-1">{nextChapterCtaLabel}</span>
                  <ArrowRight className="ml-2 size-4 shrink-0" />
                </Button>
              </div>
            ) : null}
          </div>
          {!editMode ? <LessonViewportFooter>{lessonBottomBar}</LessonViewportFooter> : null}
        </TrainingLessonCommentProvider>
      ) : null}
      {editMode ? <LessonViewportFooter>{lessonBottomBar}</LessonViewportFooter> : null}

      <ReportIssueDialog open={reportOpen} onOpenChange={setReportOpen} source={reportSource} />
    </TrainingPlayerShell>
  );
}

function LessonViewportFooter({ children }: { children: ReactNode }) {
  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="fixed inset-x-0 bottom-0 z-[50] flex h-12 items-center border-t border-border bg-white px-6 shadow-[0_-1px_0_0_rgb(0_0_0/0.04)] sm:px-10 dark:bg-background">
      <div className="w-full">{children}</div>
    </div>,
    document.body,
  );
}

function LessonCommentDeepLink({ pageId }: { pageId: string }) {
  const [params] = useSearchParams();
  const ui = useLessonCommentsUi();
  const commentId = params.get("comment");
  useEffect(() => {
    if (!commentId || !ui) return;
    const t = window.setTimeout(() => ui.scrollToComment(commentId), 400);
    return () => window.clearTimeout(t);
  }, [commentId, ui, pageId]);
  return null;
}

function LessonBottomBar({
  ctx,
  courseId,
  courseTitle,
  estMinutes,
  editMode,
  canEdit,
  hasDraftOnServer,
  savePending,
  canSave,
  onEnterEdit,
  onCancelEdit,
  onSaveDraft,
  onPublish,
  pageId,
  canReport,
  onReport,
}: {
  ctx: NonNullable<LessonPayload["context"]> | null;
  courseId: string;
  courseTitle: string;
  estMinutes: number;
  editMode: boolean;
  canEdit: boolean;
  hasDraftOnServer: boolean;
  savePending: boolean;
  canSave: boolean;
  onEnterEdit: () => void;
  onCancelEdit: () => void;
  onSaveDraft: () => void;
  onPublish: () => void;
  pageId?: string;
  canReport: boolean;
  onReport: () => void;
}) {
  return (
    <div className="flex h-12 w-full flex-wrap items-center justify-between gap-3 bg-white text-[12px] text-muted-foreground dark:bg-background">
      {ctx ? (
        <LessonBreadcrumb
          className="min-w-0 flex-1"
          courseId={courseId}
          courseTitle={courseTitle}
          moduleOrder={ctx.moduleOrder}
          moduleId={ctx.moduleId}
          sectionTitle={ctx.sectionTitle}
          sectionId={ctx.sectionId}
          lessonIndexInSection={ctx.lessonIndexInSection}
          lessonCountInSection={ctx.lessonCountInSection}
        />
      ) : null}
      <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
        {!editMode ? <span className="whitespace-nowrap">~{estMinutes} min</span> : null}
        {canEdit && !editMode ? (
          <Button type="button" variant="outline" size="sm" className="h-8 gap-1 px-2 text-xs" onClick={onEnterEdit}>
            <Pencil className="size-3" />
            Edit lesson
            {hasDraftOnServer ? <span className="size-1.5 rounded-full bg-amber-500" title="Unpublished draft" /> : null}
          </Button>
        ) : null}
        {canEdit && editMode ? (
          <>
            <Button type="button" variant="ghost" size="sm" className="h-8 px-2 text-xs" disabled={savePending} onClick={onCancelEdit}>
              Cancel
            </Button>
            <Button type="button" variant="outline" size="sm" className="h-8 px-2 text-xs" disabled={savePending || !canSave} onClick={onSaveDraft}>
              Save draft
            </Button>
            <Button type="button" size="sm" className="h-8 px-3 text-xs" disabled={savePending || !canSave} onClick={onPublish}>
              Save
            </Button>
          </>
        ) : null}
        {pageId && !editMode ? <LessonCommentsBottomButton pageId={pageId} /> : null}
        {canReport && !editMode ? <LessonReportButton onClick={onReport} /> : null}
      </div>
    </div>
  );
}