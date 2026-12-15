import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, useCallback } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { TrainingRenderer } from "@/training/training-renderer";
import { ReportIssueButton } from "@/components/report-issue-dialog";
import { TrainingEditor } from "@/training/training-editor";
import { useAuth } from "@/lib/auth";

export function TrainingLessonViewPage() {
  const { courseId, lessonId } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const bottomRef = useRef<HTMLDivElement>(null);
  const [scrolledEnd, setScrolledEnd] = useState(false);
  const { can } = useAuth();
  const [draftContent, setDraftContent] = useState<unknown | null>(null);

  const lesson = useQuery({
    queryKey: ["training", "lesson", lessonId],
    queryFn: () =>
      api<{
        lesson: {
          id: string;
          courseId: string;
          title: string;
          summary60s: string;
          page: { id: string; title: string; content: unknown } | null;
          completed: boolean;
        };
        quickCheckQuizId: string | null;
      }>(`/api/training/lessons/${lessonId}`),
    enabled: Boolean(lessonId),
  });

  useEffect(() => {
    const el = bottomRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(([e]) => setScrolledEnd(e?.isIntersecting ?? false), { threshold: 0.2 });
    obs.observe(el);
    return () => obs.disconnect();
  }, [lesson.data]);

  const complete = useMutation({
    mutationFn: () => api(`/api/training/lessons/${lessonId}/complete`, { method: "POST", body: JSON.stringify({}) }),
    onSuccess: () => {
      toast.success("Lesson marked complete");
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

  if (lesson.isLoading || !lesson.data) {
    return <div className="p-6 text-sm text-muted-foreground">Loading lesson…</div>;
  }

  const L = lesson.data.lesson;

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link to={`/training/courses/${courseId}/play`} className="text-xs font-semibold text-primary hover:underline">
          ← Course outline
        </Link>
        <ReportIssueButton
          source={{
            sourceType: "training",
            sourceId: L.page?.id || L.id,
            sourceTypeLabel: "Training",
            sourceLabel: L.title,
            sourceHref: `/training/courses/${courseId}/lessons/${lessonId}`,
          }}
          label="Report issue / Suggest edit"
        />
      </div>
      <h1 className="text-2xl font-bold">{L.title}</h1>
      {L.summary60s ? (
        <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 text-sm">
          <p className="text-xs font-semibold uppercase text-primary">60-second summary</p>
          <p className="mt-1">{L.summary60s}</p>
        </div>
      ) : null}
      {can("training.edit") && L.page ? (
        <>
          <TrainingEditor initialContent={L.page.content} onChange={onEditorChange} />
          <Button
            variant="secondary"
            size="sm"
            disabled={savePage.isPending || draftContent == null}
            onClick={() => draftContent && savePage.mutate(draftContent)}
          >
            Save lesson content
          </Button>
        </>
      ) : L.page ? (
        <TrainingRenderer content={L.page.content} />
      ) : null}
      <div ref={bottomRef} className="h-8" />
      <div className="flex flex-wrap gap-2 border-t pt-4">
        <Button
          disabled={!scrolledEnd || L.completed || complete.isPending}
          onClick={() => complete.mutate()}
        >
          {L.completed ? "Completed" : scrolledEnd ? "Mark complete" : "Scroll to end to complete"}
        </Button>
        {lesson.data.quickCheckQuizId ? (
          <Button variant="secondary" onClick={() => navigate(`/training/quizzes/${lesson.data.quickCheckQuizId}`)}>
            Quick check
          </Button>
        ) : null}
      </div>
    </div>
  );
}