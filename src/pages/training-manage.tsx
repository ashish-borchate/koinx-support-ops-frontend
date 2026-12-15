import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { ChevronDown, ChevronUp } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/design/page-header";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";

type CourseDetail = {
  course: { id: string; title: string; isPublished: boolean };
  outline: {
    id: string;
    title: string;
    sections: { id: string; title: string; lessons: { id: string; title: string }[] }[];
  }[];
  quizzes: { id: string; scope: string; refId: string; questionCount: number }[];
  canEdit: boolean;
};

export function TrainingManagePage() {
  const { courseId } = useParams();
  const qc = useQueryClient();
  const detail = useQuery({
    queryKey: ["training", "course", courseId],
    queryFn: () => api<CourseDetail>(`/api/training/courses/${courseId}`),
    enabled: Boolean(courseId),
  });

  const publish = useMutation({
    mutationFn: (isPublished: boolean) =>
      api(`/api/training/courses/${courseId}`, { method: "PATCH", body: JSON.stringify({ isPublished }) }),
    onSuccess: () => {
      toast.success("Updated");
      void qc.invalidateQueries({ queryKey: ["training"] });
    },
  });

  const reorder = useMutation({
    mutationFn: (payload: { path: string; orderedIds: string[] }) =>
      api(payload.path, { method: "POST", body: JSON.stringify({ orderedIds: payload.orderedIds }) }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["training", "course", courseId] }),
  });

  function move(ids: string[], index: number, dir: -1 | 1) {
    const j = index + dir;
    if (j < 0 || j >= ids.length) return;
    const next = [...ids];
    [next[index], next[j]] = [next[j]!, next[index]!];
    return next;
  }

  if (!detail.data) return <div className="p-6 text-sm text-muted-foreground">Loading…</div>;
  const d = detail.data;

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-6">
      <PageHeader
        title={d.course.title}
        description="Reorder modules, sections, and lessons. Open quizzes to edit questions."
        action={
          <Button
            variant={d.course.isPublished ? "secondary" : "default"}
            onClick={() => publish.mutate(!d.course.isPublished)}
          >
            {d.course.isPublished ? "Unpublish" : "Publish"}
          </Button>
        }
      />
      {d.outline.map((mod) => {
        const modIds = d.outline.map((m) => m.id);
        return (
          <div key={mod.id} className="rounded-2xl border p-4">
            <div className="flex items-center gap-2">
              <p className="font-semibold">{mod.title}</p>
              <div className="ml-auto flex gap-1">
                <Button
                  size="icon"
                  variant="ghost"
                  onClick={() => {
                    const o = move(modIds, d.outline.findIndex((m) => m.id === mod.id), -1);
                    if (o) reorder.mutate({ path: `/api/training/courses/${courseId}/modules/reorder`, orderedIds: o });
                  }}
                >
                  <ChevronUp className="h-4 w-4" />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  onClick={() => {
                    const o = move(modIds, d.outline.findIndex((m) => m.id === mod.id), 1);
                    if (o) reorder.mutate({ path: `/api/training/courses/${courseId}/modules/reorder`, orderedIds: o });
                  }}
                >
                  <ChevronDown className="h-4 w-4" />
                </Button>
              </div>
            </div>
            {mod.sections.map((sec) => {
              const secIds = mod.sections.map((s) => s.id);
              const secQuiz = d.quizzes.find((q) => q.scope === "section" && q.refId === sec.id);
              return (
                <div key={sec.id} className="ml-4 mt-3 border-l pl-4">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-medium">{sec.title}</p>
                    {secQuiz ? (
                      <Button asChild size="sm" variant="link">
                        <Link to={`/training/quizzes/${secQuiz.id}/edit`}>Section quiz ({secQuiz.questionCount})</Link>
                      </Button>
                    ) : null}
                  </div>
                  <ul className="mt-1 space-y-1">
                    {sec.lessons.map((les, li) => {
                      const lesIds = sec.lessons.map((l) => l.id);
                      return (
                        <li key={les.id} className="flex items-center gap-2 text-sm">
                          <Link className="text-primary hover:underline" to={`/training/courses/${courseId}/lessons/${les.id}`}>
                            {les.title}
                          </Link>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7"
                            onClick={() => {
                              const o = move(lesIds, li, -1);
                              if (o)
                                reorder.mutate({
                                  path: `/api/training/sections/${sec.id}/lessons/reorder`,
                                  orderedIds: o,
                                });
                            }}
                          >
                            <ChevronUp className="h-3 w-3" />
                          </Button>
                        </li>
                      );
                    })}
                  </ul>
                  <div className="mt-1 flex gap-1">
                    {move(secIds, mod.sections.findIndex((s) => s.id === sec.id), -1) ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          const o = move(secIds, mod.sections.findIndex((s) => s.id === sec.id), -1);
                          if (o)
                            reorder.mutate({
                              path: `/api/training/modules/${mod.id}/sections/reorder`,
                              orderedIds: o,
                            });
                        }}
                      >
                        Move section up
                      </Button>
                    ) : null}
                  </div>
                </div>
              );
            })}
            {d.quizzes.find((q) => q.scope === "module" && q.refId === mod.id) ? (
              <Button asChild className="mt-2" size="sm" variant="outline">
                <Link to={`/training/quizzes/${d.quizzes.find((q) => q.scope === "module" && q.refId === mod.id)!.id}/edit`}>
                  Module quiz
                </Link>
              </Button>
            ) : null}
          </div>
        );
      })}
      {d.quizzes.find((q) => q.scope === "final") ? (
        <Button asChild>
          <Link to={`/training/quizzes/${d.quizzes.find((q) => q.scope === "final")!.id}/edit`}>Final assessment</Link>
        </Button>
      ) : null}
    </div>
  );
}

export function TrainingManageListPage() {
  const { data } = useQuery({
    queryKey: ["training", "courses"],
    queryFn: () => api<{ courses: { id: string; title: string; isPublished: boolean }[] }>("/api/training/courses"),
  });
  return (
    <div className="mx-auto max-w-3xl space-y-4 p-6">
      <PageHeader title="Manage courses" description="Publish drafts and edit structure." />
      {(data?.courses || []).map((c) => (
        <Link
          key={c.id}
          to={`/training/manage/${c.id}`}
          className="block rounded-xl border p-4 font-medium hover:bg-muted/40"
        >
          {c.title} {c.isPublished ? "" : "(draft)"}
        </Link>
      ))}
    </div>
  );
}