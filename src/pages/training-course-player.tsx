import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router-dom";
import { CheckCircle2, Lock, Clock } from "lucide-react";
import { PageHeader } from "@/components/design/page-header";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";

type PlayerResponse = {
  course: { id: string; title: string; isReference: boolean };
  enrollment: { progressPct: number; status: string; dueDate: string } | null;
  outline: {
    id: string;
    title: string;
    sections: {
      id: string;
      title: string;
      lessons: { id: string; title: string; estMinutes: number }[];
    }[];
  }[];
  lessonStates: Record<string, { locked: boolean; completed: boolean }>;
  sectionStates: Record<string, { locked: boolean; quizPassed: boolean; quizId?: string; lessonsComplete: boolean }>;
  moduleStates: Record<string, { locked: boolean; quizPassed: boolean; quizId?: string }>;
};

export function TrainingCoursePlayerPage() {
  const { courseId } = useParams();
  const navigate = useNavigate();
  const { data, isLoading } = useQuery({
    queryKey: ["training", "player", courseId],
    queryFn: () => api<PlayerResponse>(`/api/training/courses/${courseId}/player`),
    enabled: Boolean(courseId),
  });

  if (isLoading || !data) {
    return <div className="p-6 text-sm text-muted-foreground">Loading course…</div>;
  }

  return (
    <div className="flex min-h-[calc(100vh-4rem)] flex-col lg:flex-row">
      <aside className="w-full shrink-0 border-b border-border bg-muted/20 lg:w-80 lg:border-b-0 lg:border-r">
        <div className="p-4">
          <Link to="/training" className="text-xs font-semibold text-primary hover:underline">
            ← My Training
          </Link>
          <h1 className="mt-2 text-lg font-bold">{data.course.title}</h1>
          {data.enrollment ? (
            <p className="text-xs text-muted-foreground">
              {data.enrollment.progressPct}% · {data.enrollment.status.replace("_", " ")}
            </p>
          ) : null}
        </div>
        <nav className="max-h-[70vh] overflow-y-auto px-2 pb-4 text-sm">
          {data.outline.map((mod) => (
            <div key={mod.id} className="mb-4">
              <p className="px-2 py-1 font-semibold text-muted-foreground">{mod.title}</p>
              {mod.sections.map((sec) => {
                const secState = data.sectionStates[sec.id];
                return (
                  <div key={sec.id} className="mb-2">
                    <p className="flex items-center gap-1 px-2 text-xs font-medium">
                      {secState?.locked ? <Lock className="h-3 w-3" /> : null}
                      {sec.title}
                    </p>
                    <ul className="mt-1 space-y-0.5">
                      {sec.lessons.map((les) => {
                        const st = data.lessonStates[les.id];
                        return (
                          <li key={les.id}>
                            <button
                              type="button"
                              disabled={st?.locked}
                              onClick={() => navigate(`/training/courses/${courseId}/lessons/${les.id}`)}
                              className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-muted disabled:opacity-50"
                            >
                              {st?.completed ? (
                                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                              ) : st?.locked ? (
                                <Lock className="h-3.5 w-3.5 text-muted-foreground" />
                              ) : (
                                <span className="h-4 w-4 rounded-full border border-border" />
                              )}
                              <span className="flex-1 truncate">{les.title}</span>
                              <span className="flex items-center gap-0.5 text-[10px] text-muted-foreground">
                                <Clock className="h-3 w-3" />
                                {les.estMinutes}m
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                    {secState?.lessonsComplete && secState.quizId && !secState.quizPassed ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        className="mx-2 mt-1 w-[calc(100%-1rem)]"
                        onClick={() => navigate(`/training/quizzes/${secState.quizId}`)}
                      >
                        Section quiz
                      </Button>
                    ) : null}
                  </div>
                );
              })}
              {data.moduleStates[mod.id]?.quizId && data.moduleStates[mod.id]?.quizPassed === false ? (
                <Button
                  variant="outline"
                  size="sm"
                  className="mx-2 mt-1 w-[calc(100%-1rem)]"
                  onClick={() => navigate(`/training/quizzes/${data.moduleStates[mod.id]!.quizId}`)}
                >
                  Module quiz
                </Button>
              ) : null}
            </div>
          ))}
        </nav>
      </aside>
      <main className="flex flex-1 flex-col items-center justify-center p-8 text-center">
        <PageHeader title="Select a lesson" description="Use the outline to open a chapter. Locked items unlock as you complete lessons and pass quizzes." />
        {data.enrollment?.status === "completed" ? (
          <Button asChild className="mt-4">
            <Link to={`/training/courses/${courseId}/certificate`}>View certificate</Link>
          </Button>
        ) : null}
      </main>
    </div>
  );
}