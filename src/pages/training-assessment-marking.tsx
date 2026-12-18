import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { TrainingRenderer } from "@/training/training-renderer";
import { formatWhen } from "@/lib/format";

type QueueItem = {
  attemptId: string;
  userName: string;
  submittedAt: string;
  autoScore: number | null;
  ownAttempt: boolean;
  attemptStatus: string;
};

type GradingPayload = {
  attemptId: string;
  userId: string;
  answers: Record<string, string>;
  autoScore: number | null;
  cases: { caseId: string; title: string; questionIds: string[] }[];
  questions: {
    questionId: string;
    type: string;
    prompt: string;
    caseId: string;
    marks: number;
    rubric: { externalId: string; marks: number; criterion: string }[];
    modelAnswerBlocks?: unknown;
  }[];
  writtenGrades: {
    questionId: string;
    rubricScores: { externalId: string; marksAwarded: number }[];
    comment?: string;
  }[];
  overallComment: string;
  totalMarks: number;
  passMarks: number;
};

export function TrainingAssessmentMarkingPage() {
  const qc = useQueryClient();
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const queue = useQuery({
    queryKey: ["training", "final-grading"],
    queryFn: () => api<{ items: QueueItem[] }>("/api/training/final-grading"),
  });

  const detail = useQuery({
    queryKey: ["training", "final-grade", selectedId],
    queryFn: () => api<GradingPayload>(`/api/training/final-attempts/${selectedId}/grade`),
    enabled: Boolean(selectedId),
  });

  const [draft, setDraft] = useState<Record<string, { rubricScores: Record<string, number>; comment: string }>>({});
  const [overallComment, setOverallComment] = useState("");

  const writtenQuestions = useMemo(
    () => (detail.data?.questions || []).filter((q) => q.type === "written"),
    [detail.data?.questions],
  );

  const cases = detail.data?.cases || [];
  const [activeCase, setActiveCase] = useState(0);
  const caseRow = cases[activeCase];
  const caseQuestions = writtenQuestions.filter((q) => q.caseId === caseRow?.caseId);

  const buildGrades = () =>
    writtenQuestions.map((q) => {
      const d = draft[q.questionId] || { rubricScores: {}, comment: "" };
      return {
        questionId: q.questionId,
        rubricScores: (q.rubric || []).map((r) => ({
          externalId: r.externalId,
          marksAwarded: d.rubricScores[r.externalId] ?? 0,
        })),
        comment: d.comment,
      };
    });

  const saveDraft = useMutation({
    mutationFn: () =>
      api(`/api/training/final-attempts/${selectedId}/grades`, {
        method: "PUT",
        body: JSON.stringify({ writtenGrades: buildGrades(), overallComment }),
      }),
    onSuccess: () => toast.success("Draft saved"),
    onError: (e: Error) => toast.error(e.message),
  });

  const release = useMutation({
    mutationFn: () =>
      api<{ passed: boolean; totalScore: number }>(`/api/training/final-attempts/${selectedId}/release`, {
        method: "POST",
        body: JSON.stringify({ writtenGrades: buildGrades(), overallComment }),
      }),
    onSuccess: (data) => {
      toast.success(data.passed ? "Released — pass" : "Released — fail");
      void qc.invalidateQueries({ queryKey: ["training", "final-grading"] });
      setSelectedId(null);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const coaching = useMutation({
    mutationFn: () => {
      const weak = writtenQuestions
        .filter((q) => {
          const g = draft[q.questionId];
          if (!g) return true;
          const max = q.rubric.reduce((s, r) => s + r.marks, 0);
          const got = q.rubric.reduce((s, r) => s + (g.rubricScores[r.externalId] ?? 0), 0);
          return got < max * 0.6;
        })
        .map((q) => q.prompt.slice(0, 80));
      return api("/api/coaching", {
        method: "POST",
        body: JSON.stringify({
          agentIds: [detail.data!.userId],
          category: "Product Knowledge",
          reason: "Final assessment — coaching on weak case areas",
          context: `Weakest topics: ${weak.join("; ")}`,
        }),
      });
    },
    onSuccess: () => toast.success("Coaching session created"),
    onError: (e: Error) => toast.error(e.message),
  });

  const loadDraftFromServer = () => {
    if (!detail.data) return;
    const next: typeof draft = {};
    for (const g of detail.data.writtenGrades || []) {
      next[g.questionId] = {
        comment: g.comment || "",
        rubricScores: Object.fromEntries((g.rubricScores || []).map((r) => [r.externalId, r.marksAwarded])),
      };
    }
    for (const q of writtenQuestions) {
      if (!next[q.questionId]) next[q.questionId] = { comment: "", rubricScores: {} };
    }
    setDraft(next);
    setOverallComment(detail.data.overallComment || "");
  };

  useEffect(() => {
    if (detail.isSuccess && writtenQuestions.length) loadDraftFromServer();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset draft when attempt changes
  }, [selectedId, detail.dataUpdatedAt]);

  return (
    <div className="flex min-h-[calc(100vh-4rem)] flex-col gap-4 px-6 py-6">
      <div>
        <h1 className="text-xl font-semibold">Assessment marking</h1>
        <p className="text-sm text-muted-foreground">Final exams waiting for Part C marking, oldest first.</p>
      </div>

      <div className="grid flex-1 gap-4 lg:grid-cols-[280px_1fr]">
        <aside className="space-y-2 rounded-xl border bg-card p-3">
          {(queue.data?.items || []).map((row) => (
            <button
              key={row.attemptId}
              type="button"
              disabled={row.ownAttempt}
              className="w-full rounded-lg border px-3 py-2 text-left text-sm hover:bg-muted disabled:opacity-50"
              onClick={() => {
                setSelectedId(row.attemptId);
                setDraft({});
              }}
            >
              <p className="font-medium">{row.userName}</p>
              <p className="text-xs text-muted-foreground">
                {formatWhen(row.submittedAt)} · auto {row.autoScore ?? "—"}
                {row.ownAttempt ? " · your attempt" : ""}
              </p>
            </button>
          ))}
          {!queue.data?.items.length ? <p className="text-sm text-muted-foreground">Queue empty.</p> : null}
        </aside>

        {!selectedId || !detail.data ? (
          <div className="flex items-center justify-center rounded-xl border border-dashed p-8 text-sm text-muted-foreground">
            Select an attempt from the queue.
          </div>
        ) : (
          <div className="space-y-4">
            <header className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm">
                Auto score: <strong>{detail.data.autoScore ?? "—"}</strong> / {detail.data.totalMarks} (pass{" "}
                {detail.data.passMarks})
              </p>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" disabled={saveDraft.isPending} onClick={() => saveDraft.mutate()}>
                  Save draft
                </Button>
                <Button size="sm" disabled={release.isPending} onClick={() => release.mutate()}>
                  Release result
                </Button>
                <Button size="sm" variant="secondary" disabled={coaching.isPending} onClick={() => coaching.mutate()}>
                  Create coaching (weak topics)
                </Button>
              </div>
            </header>

            {cases.length > 1 ? (
              <div className="flex gap-1">
                {cases.map((c, i) => (
                  <Button key={c.caseId} size="sm" variant={i === activeCase ? "default" : "outline"} onClick={() => setActiveCase(i)}>
                    Case {i + 1}
                  </Button>
                ))}
              </div>
            ) : null}

            {caseQuestions.map((q) => {
              const d = draft[q.questionId] || { rubricScores: {}, comment: "" };
              const awarded = q.rubric.reduce((s, r) => s + (d.rubricScores[r.externalId] ?? 0), 0);
              return (
                <article key={q.questionId} className="rounded-xl border bg-card p-4">
                  <p className="mb-2 text-sm font-medium">
                    {q.prompt.slice(0, 200)}
                    {q.prompt.length > 200 ? "…" : ""} · {awarded}/{q.marks}
                  </p>
                  <div className="mb-3 grid gap-3 md:grid-cols-2">
                    <div>
                      <p className="mb-1 text-xs font-semibold uppercase text-muted-foreground">Learner answer</p>
                      <p className="whitespace-pre-wrap rounded-md border bg-muted/30 p-2 text-sm">
                        {String(detail.data.answers[q.questionId] || "—")}
                      </p>
                    </div>
                    <div>
                      <p className="mb-1 text-xs font-semibold uppercase text-muted-foreground">Model answer</p>
                      <div className="max-h-48 overflow-y-auto rounded-md border p-2 text-sm">
                        <TrainingRenderer content={q.modelAnswerBlocks} compact />
                      </div>
                    </div>
                  </div>
                  <ul className="space-y-2">
                    {q.rubric.map((r) => (
                      <li key={r.externalId} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                        <span className="min-w-0 flex-1">{r.criterion}</span>
                        <Select
                          value={String(d.rubricScores[r.externalId] ?? 0)}
                          onValueChange={(v) =>
                            setDraft((prev) => ({
                              ...prev,
                              [q.questionId]: {
                                ...d,
                                rubricScores: { ...d.rubricScores, [r.externalId]: Number(v) },
                              },
                            }))
                          }
                        >
                          <SelectTrigger className="h-8 w-20">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {Array.from({ length: r.marks + 1 }, (_, i) => (
                              <SelectItem key={i} value={String(i)}>
                                {i}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </li>
                    ))}
                  </ul>
                  <Textarea
                    className="mt-2 text-sm"
                    placeholder="Optional comment for learner"
                    value={d.comment}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        [q.questionId]: { ...d, comment: e.target.value },
                      }))
                    }
                  />
                </article>
              );
            })}

            <div>
              <p className="mb-1 text-xs font-semibold uppercase text-muted-foreground">Overall comment</p>
              <Textarea value={overallComment} onChange={(e) => setOverallComment(e.target.value)} rows={3} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}