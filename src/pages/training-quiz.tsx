import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";

type AttemptForm = {
  quizId: string;
  scope: string;
  attemptNo: number;
  passMark: number;
  questions: {
    questionId: string;
    type: string;
    prompt: string;
    scenarioText: string;
    options: { optionId: string; text: string }[];
  }[];
  questionKeys: string[];
};

export function TrainingQuizPage() {
  const { quizId } = useParams();
  const qc = useQueryClient();
  const [answers, setAnswers] = useState<Record<string, unknown>>({});
  const [result, setResult] = useState<{
    score: number;
    passed: boolean;
    pendingWrittenGrading: boolean;
    result: { items: { questionId: string; correct: boolean | null; explanation: string }[] };
  } | null>(null);

  const form = useQuery({
    queryKey: ["training", "quiz-form", quizId],
    queryFn: () => api<AttemptForm>(`/api/training/quizzes/${quizId}/attempt-form`),
    enabled: Boolean(quizId),
  });

  const submit = useMutation({
    mutationFn: () =>
      api<typeof result>(`/api/training/quizzes/${quizId}/attempt`, {
        method: "POST",
        body: JSON.stringify({ answers, questionKeys: form.data?.questionKeys || [] }),
      }),
    onSuccess: (data) => {
      setResult(data);
      void qc.invalidateQueries({ queryKey: ["training"] });
      toast.success(data?.passed ? "Passed" : "Submitted");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (form.isLoading || !form.data) {
    return <div className="p-6 text-sm text-muted-foreground">Loading quiz…</div>;
  }

  const qz = form.data;

  return (
    <div className="mx-auto max-w-2xl space-y-6 p-6">
      <Link to="/training" className="text-xs font-semibold text-primary hover:underline">
        ← Training
      </Link>
      <h1 className="text-xl font-bold">
        {qz.scope === "lesson" ? "Quick check" : `${qz.scope} quiz`}
      </h1>
      <p className="text-sm text-muted-foreground">
        Attempt {qz.attemptNo}
        {qz.scope !== "lesson" ? ` · Pass mark ${qz.passMark}%` : " · Not scored for completion"}
      </p>

      {result ? (
        <div className="space-y-4 rounded-2xl border bg-card p-4">
          {qz.scope !== "lesson" ? (
            <p className="font-semibold">
              Score: {result.score}% — {result.passed ? "Passed" : result.pendingWrittenGrading ? "Pending grading" : "Try again"}
            </p>
          ) : (
            <p className="font-semibold">Thanks — review the explanations below.</p>
          )}
          {result.result.items.map((item) => (
            <div key={item.questionId} className="border-t pt-3 text-sm">
              {item.correct != null ? (
                <p className={item.correct ? "text-emerald-600" : "text-destructive"}>
                  {item.correct ? "Correct" : "Incorrect"}
                </p>
              ) : null}
              <p className="text-muted-foreground">{item.explanation}</p>
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-6">
          {qz.questions.map((q) => (
            <div key={q.questionId} className="rounded-xl border p-4">
              <p className="font-medium">{q.prompt}</p>
              {q.scenarioText ? <p className="mt-2 text-sm text-muted-foreground">{q.scenarioText}</p> : null}
              {q.type === "written" ? (
                <Textarea
                  className="mt-3"
                  rows={5}
                  value={String(answers[q.questionId] || "")}
                  onChange={(e) => setAnswers((a) => ({ ...a, [q.questionId]: e.target.value }))}
                />
              ) : q.type === "truefalse" ? (
                <div className="mt-3 flex gap-2">
                  <Button
                    type="button"
                    variant={answers[q.questionId] === true ? "default" : "outline"}
                    size="sm"
                    onClick={() => setAnswers((a) => ({ ...a, [q.questionId]: true }))}
                  >
                    True
                  </Button>
                  <Button
                    type="button"
                    variant={answers[q.questionId] === false ? "default" : "outline"}
                    size="sm"
                    onClick={() => setAnswers((a) => ({ ...a, [q.questionId]: false }))}
                  >
                    False
                  </Button>
                </div>
              ) : (
                <div className="mt-3 space-y-2">
                  {q.options.map((o) => {
                    const multi = q.type === "multi";
                    const selected = multi
                      ? Array.isArray(answers[q.questionId]) && (answers[q.questionId] as string[]).includes(o.optionId)
                      : answers[q.questionId] === o.optionId;
                    return (
                      <button
                        key={o.optionId}
                        type="button"
                        onClick={() => {
                          setAnswers((a) => {
                            if (multi) {
                              const cur = new Set(Array.isArray(a[q.questionId]) ? (a[q.questionId] as string[]) : []);
                              if (cur.has(o.optionId)) cur.delete(o.optionId);
                              else cur.add(o.optionId);
                              return { ...a, [q.questionId]: [...cur] };
                            }
                            return { ...a, [q.questionId]: o.optionId };
                          });
                        }}
                        className={`block w-full rounded-lg border px-3 py-2 text-left text-sm ${
                          selected ? "border-primary bg-primary/5" : "hover:bg-muted/50"
                        }`}
                      >
                        {o.text}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ))}
          <Button disabled={submit.isPending} onClick={() => submit.mutate()}>
            Submit
          </Button>
        </div>
      )}
    </div>
  );
}