import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { toast } from "sonner";
import { PageHeader } from "@/components/design/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";

type QuizDetail = {
  quiz: {
    id: string;
    scope: string;
    passMark: number;
    maxAttempts: number;
    questions: {
      questionId: string;
      type: string;
      prompt: string;
      explanation: string;
      options?: { optionId: string; text: string }[];
      correctOptionIds?: string[];
      correctBoolean?: boolean;
    }[];
  };
};

export function TrainingQuizBuilderPage() {
  const { quizId } = useParams();
  const qc = useQueryClient();
  const [csv, setCsv] = useState("");
  const q = useQuery({
    queryKey: ["training", "quiz", quizId],
    queryFn: () => api<QuizDetail>(`/api/training/quizzes/${quizId}`),
    enabled: Boolean(quizId),
  });
  const [draft, setDraft] = useState<QuizDetail["quiz"] | null>(null);

  const save = useMutation({
    mutationFn: () =>
      api(`/api/training/quizzes/${quizId}`, {
        method: "PUT",
        body: JSON.stringify(draft || q.data?.quiz),
      }),
    onSuccess: () => {
      toast.success("Quiz saved");
      void qc.invalidateQueries({ queryKey: ["training", "quiz", quizId] });
    },
  });

  const importCsv = useMutation({
    mutationFn: () =>
      api(`/api/training/quizzes/${quizId}/import-csv`, { method: "POST", body: JSON.stringify({ csv }) }),
    onSuccess: () => {
      toast.success("Imported");
      void qc.invalidateQueries({ queryKey: ["training", "quiz", quizId] });
    },
  });

  if (!q.data) return <div className="p-6">Loading…</div>;
  const quiz = draft || q.data.quiz;

  return (
    <div className="w-full space-y-6 px-10 py-6 pt-2">
      <Link to="/training/manage" className="inline-flex text-sm text-muted-foreground hover:text-primary">
        ← All courses
      </Link>
      <PageHeader
        title={`Quiz builder · ${quiz.scope}`}
        description="Correct answers are stored server-side only. Use Preview as learner from the play route."
        action={
          <>
            <Button asChild variant="secondary">
              <Link to={`/training/quizzes/${quizId}`}>Preview as learner</Link>
            </Button>
            <Button onClick={() => save.mutate()} disabled={save.isPending}>
              Save
            </Button>
          </>
        }
      />
      {quiz.questions.map((question, idx) => (
        <div key={question.questionId} className="space-y-2 rounded-xl border p-4">
          <Input
            value={question.prompt}
            onChange={(e) => {
              const next = structuredClone(quiz);
              next.questions[idx]!.prompt = e.target.value;
              setDraft(next);
            }}
          />
          <Textarea
            placeholder="Explanation after submit"
            value={question.explanation}
            onChange={(e) => {
              const next = structuredClone(quiz);
              next.questions[idx]!.explanation = e.target.value;
              setDraft(next);
            }}
          />
        </div>
      ))}
      <section className="space-y-2 rounded-xl border p-4">
        <p className="text-sm font-semibold">Import CSV</p>
        <Textarea rows={4} value={csv} onChange={(e) => setCsv(e.target.value)} placeholder="type,prompt,option1,option2,,,correct,explanation" />
        <Button variant="secondary" onClick={() => importCsv.mutate()} disabled={!csv.trim()}>
          Import rows
        </Button>
      </section>
    </div>
  );
}