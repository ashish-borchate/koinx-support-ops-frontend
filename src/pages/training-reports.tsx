import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { PageHeader } from "@/components/design/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { useState } from "react";

export function TrainingReportsPage() {
  const qc = useQueryClient();
  const [gradeScore, setGradeScore] = useState("80");
  const agents = useQuery({
    queryKey: ["training", "reports", "agents"],
    queryFn: () =>
      api<{ rows: { userName: string; courseTitle: string; progressPct: number; status: string; overdue: boolean; avgScore: number | null }[] }>(
        "/api/training/reports/agents",
      ),
  });
  const questions = useQuery({
    queryKey: ["training", "reports", "questions"],
    queryFn: () =>
      api<{ questions: { prompt: string; attempts: number; correctPct: number | null }[] }>(
        "/api/training/reports/questions",
      ),
  });
  const queue = useQuery({
    queryKey: ["training", "grading-queue"],
    queryFn: () =>
      api<{ items: { attemptId: string; userName: string; submittedAt: string }[] }>("/api/training/grading-queue"),
  });

  const grade = useMutation({
    mutationFn: (attemptId: string) =>
      api(`/api/training/attempts/${attemptId}/grade-written`, {
        method: "POST",
        body: JSON.stringify({
          score: Number(gradeScore),
          passed: Number(gradeScore) >= 80,
          rubricNotes: "Graded in Hub",
        }),
      }),
    onSuccess: () => {
      toast.success("Graded");
      void qc.invalidateQueries({ queryKey: ["training", "grading-queue"] });
    },
  });

  return (
    <div className="w-full space-y-10 px-10 py-6 pt-2">
      <PageHeader
        title="Training reports"
        description="Agent progress, question analytics, and written grading queue."
        action={
          <Button asChild variant="secondary">
            <a href="/api/training/reports/agents.csv">Export CSV</a>
          </Button>
        }
      />

      <section>
        <h2 className="mb-3 text-sm font-semibold uppercase text-muted-foreground">Per agent</h2>
        <div className="overflow-x-auto rounded-xl border">
          <table className="w-full text-left text-sm">
            <thead className="bg-muted/40 text-xs uppercase text-muted-foreground">
              <tr>
                <th className="p-3">Agent</th>
                <th className="p-3">Course</th>
                <th className="p-3">Progress</th>
                <th className="p-3">Status</th>
                <th className="p-3">Avg score</th>
              </tr>
            </thead>
            <tbody>
              {(agents.data?.rows || []).map((r, i) => (
                <tr key={i} className="border-t">
                  <td className="p-3">{r.userName}</td>
                  <td className="p-3">{r.courseTitle}</td>
                  <td className="p-3">{r.progressPct}%</td>
                  <td className="p-3">{r.overdue ? "Overdue" : r.status}</td>
                  <td className="p-3">{r.avgScore ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-sm font-semibold uppercase text-muted-foreground">Per question</h2>
        <ul className="space-y-2 text-sm">
          {(questions.data?.questions || []).slice(0, 20).map((q, i) => (
            <li key={i} className="rounded-lg border p-3">
              <p className="font-medium">{q.prompt}</p>
              <p className="text-muted-foreground">
                {q.attempts} attempts · {q.correctPct != null ? `${q.correctPct}% correct` : "—"}
              </p>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2 className="mb-3 text-sm font-semibold uppercase text-muted-foreground">Written grading queue</h2>
        <div className="mb-3 flex items-center gap-2">
          <span className="text-sm">Score</span>
          <Input className="w-20" value={gradeScore} onChange={(e) => setGradeScore(e.target.value)} />
        </div>
        <ul className="space-y-2">
          {(queue.data?.items || []).map((item) => (
            <li key={item.attemptId} className="flex items-center justify-between rounded-lg border p-3 text-sm">
              <span>
                {item.userName} · {new Date(item.submittedAt).toLocaleString()}
              </span>
              <Button size="sm" onClick={() => grade.mutate(item.attemptId)}>
                Grade
              </Button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}