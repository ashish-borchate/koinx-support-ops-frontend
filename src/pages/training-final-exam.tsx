import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Flag, Timer } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { TrainingRenderer } from "@/training/training-renderer";

type FinalPart = { partId: string; order: number; title: string; instructions: string; marks: number };
type FinalCase = {
  caseId: string;
  order: number;
  partId: string;
  title: string;
  contextBlocks: unknown;
  images: { storageKey?: string; caption?: string }[];
  marks: number;
  questionIds: string[];
};

type FinalQuestion = {
  questionId: string;
  type: string;
  prompt: string;
  options: { optionId: string; text: string }[];
  marks: number | null;
  partId: string;
  caseId: string;
  order: number;
  images: { url?: string; caption?: string }[];
};

type Eligibility = {
  eligible: boolean;
  reasons: string[];
  inProgressAttemptId: string | null;
  quiz: {
    id: string;
    title: string;
    openBook: boolean;
    timeLimitMinutes: number | null;
    totalMarks: number;
    passMarks: number;
    parts: FinalPart[];
    cases: FinalCase[];
  };
};

type AttemptPayload = {
  attemptId: string;
  attemptStatus: string;
  deadlineAt: string;
  startedAt: string;
  questions: FinalQuestion[];
  parts: FinalPart[];
  cases: FinalCase[];
  answers: Record<string, unknown>;
  autoScore: number | null;
  totalScore: number | null;
  score: number | null;
  passed: boolean | null;
  result: string | null;
  totalMarks: number;
  passMarks: number;
  title: string;
};

function formatCountdown(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
  return `${m}:${String(sec).padStart(2, "0")}`;
}

export function TrainingFinalExamPage() {
  const { quizId } = useParams();
  const [search] = useSearchParams();
  const courseId = search.get("course") || "";
  const qc = useQueryClient();
  const [phase, setPhase] = useState<"gate" | "exam" | "submitted">("gate");
  const [confirmStart, setConfirmStart] = useState(false);
  const [activePart, setActivePart] = useState(0);
  const [answers, setAnswers] = useState<Record<string, unknown>>({});
  const [flagged, setFlagged] = useState<Record<string, boolean>>({});
  const [submitOpen, setSubmitOpen] = useState(false);
  const [attemptId, setAttemptId] = useState<string | null>(null);
  const saveTimer = useRef<number | null>(null);

  const eligibility = useQuery({
    queryKey: ["training", "final", quizId, "eligibility"],
    queryFn: () => api<Eligibility>(`/api/training/quizzes/${quizId}/final`),
    enabled: Boolean(quizId),
  });

  const resume = useQuery({
    queryKey: ["training", "final-attempt", attemptId],
    queryFn: () => api<AttemptPayload>(`/api/training/final-attempts/${attemptId}`),
    enabled: Boolean(attemptId) && phase === "exam",
    refetchOnWindowFocus: true,
  });

  const start = useMutation({
    mutationFn: () => api<AttemptPayload>(`/api/training/quizzes/${quizId}/final/start`, { method: "POST" }),
    onSuccess: (data) => {
      setAttemptId(data.attemptId);
      setAnswers(data.answers || {});
      setPhase(data.attemptStatus === "in_progress" ? "exam" : "submitted");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const save = useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      api(`/api/training/final-attempts/${attemptId}/answers`, {
        method: "PATCH",
        body: JSON.stringify({ answers: body }),
      }),
  });

  const submit = useMutation({
    mutationFn: () =>
      api<AttemptPayload>(`/api/training/final-attempts/${attemptId}/submit`, {
        method: "POST",
        body: JSON.stringify({ answers }),
      }),
    onSuccess: (data) => {
      setPhase("submitted");
      setSubmitOpen(false);
      void qc.invalidateQueries({ queryKey: ["training"] });
      toast.success(
        data.attemptStatus === "grading"
          ? `Parts A & B: ${data.autoScore ?? "—"}/${data.totalMarks} marks. Part C will be marked by a trainer.`
          : "Exam submitted.",
      );
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const attempt = resume.data;
  const parts = attempt?.parts || eligibility.data?.quiz.parts || [];
  const questions = attempt?.questions || [];
  const cases = attempt?.cases || eligibility.data?.quiz.cases || [];
  const part = parts[activePart];

  const questionsInPart = useMemo(
    () => questions.filter((q) => q.partId === part?.partId).sort((a, b) => a.order - b.order),
    [questions, part?.partId],
  );

  const unanswered = useMemo(
    () =>
      questions.filter((q) => {
        const v = answers[q.questionId];
        if (q.type === "written") return !String(v || "").trim();
        if (q.type === "multi") return !Array.isArray(v) || v.length === 0;
        return v == null || v === "";
      }).length,
    [answers, questions],
  );

  const scheduleSave = useCallback(
    (next: Record<string, unknown>) => {
      if (!attemptId || phase !== "exam") return;
      if (saveTimer.current) window.clearTimeout(saveTimer.current);
      saveTimer.current = window.setTimeout(() => save.mutate(next), 800);
    },
    [attemptId, phase, save],
  );

  const patchAnswer = (questionId: string, value: unknown) => {
    setAnswers((prev) => {
      const next = { ...prev, [questionId]: value };
      scheduleSave(next);
      return next;
    });
  };

  useEffect(() => {
    const e = eligibility.data;
    if (!e || phase !== "gate") return;
    if (e.inProgressAttemptId) {
      setAttemptId(e.inProgressAttemptId);
      setPhase("exam");
    }
  }, [eligibility.data, phase]);

  useEffect(() => {
    if (!attempt || phase !== "exam") return;
    setAnswers((prev) => ({ ...prev, ...(attempt.answers || {}) }));
    if (attempt.attemptStatus !== "in_progress") setPhase("submitted");
  }, [attempt?.attemptId, attempt?.attemptStatus, attempt?.answers, phase]);

  useEffect(() => {
    if (phase !== "exam" || !attempt?.deadlineAt) return;
    const tick = () => {
      const left = new Date(attempt.deadlineAt).getTime() - Date.now();
      if (left <= 0) {
        void submit.mutateAsync().catch(() => {});
      }
    };
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [phase, attempt?.deadlineAt, submit]);

  const msLeft =
    attempt?.deadlineAt ? new Date(attempt.deadlineAt).getTime() - Date.now() : eligibility.data?.quiz.timeLimitMinutes ? eligibility.data.quiz.timeLimitMinutes * 60_000 : 0;

  if (!quizId) return null;

  if (eligibility.isLoading) {
    return <p className="p-6 text-sm text-muted-foreground">Loading final assessment…</p>;
  }

  if (phase === "gate" && eligibility.data) {
    const q = eligibility.data.quiz;
    return (
      <div className="mx-auto max-w-2xl space-y-6 px-6 py-8">
        <div className="text-sm text-muted-foreground">
          <Link to={courseId ? `/training/courses/${courseId}` : "/training"} className="text-primary hover:underline">
            ← Back to course
          </Link>
        </div>
        <h1 className="text-2xl font-semibold">{q.title}</h1>
        {!eligibility.data.eligible ? (
          <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm">
            <p className="font-medium">Not available yet</p>
            <ul className="mt-2 list-disc pl-5">
              {eligibility.data.reasons.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          </div>
        ) : (
          <div className="space-y-4 rounded-xl border bg-card p-5 text-sm">
            <p>
              <strong>{q.totalMarks}</strong> marks total · pass <strong>{q.passMarks}</strong> · time limit{" "}
              <strong>{q.timeLimitMinutes ?? 180} min</strong>
            </p>
            <ul className="space-y-1">
              {q.parts.map((p) => (
                <li key={p.partId}>
                  {p.title}: {p.marks} marks
                </li>
              ))}
            </ul>
            {q.openBook ? (
              <p className="text-muted-foreground">Open book: course, Guides and Hub reference material allowed. No AI or help from others.</p>
            ) : (
              <p className="text-muted-foreground">Closed book exam.</p>
            )}
            <Button onClick={() => setConfirmStart(true)}>Start exam</Button>
          </div>
        )}
        <Dialog open={confirmStart} onOpenChange={setConfirmStart}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Start the timer?</DialogTitle>
              <DialogDescription>The timer starts now and cannot be paused. Your answers autosave until you submit or time runs out.</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => setConfirmStart(false)}>
                Cancel
              </Button>
              <Button
                disabled={start.isPending}
                onClick={() => {
                  setConfirmStart(false);
                  start.mutate();
                }}
              >
                Start now
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    );
  }

  if (phase === "submitted" && attempt) {
    return (
      <div className="mx-auto max-w-2xl space-y-4 px-6 py-8">
        <h1 className="text-xl font-semibold">Exam submitted</h1>
        <p className="text-sm">
          Auto-marked score: <strong>{attempt.autoScore ?? "—"}</strong> / {attempt.totalMarks} marks
        </p>
        {attempt.attemptStatus === "grading" ? (
          <p className="text-sm text-muted-foreground">Part C is being marked by a trainer. You will be notified when results are released.</p>
        ) : (
          <p className="text-sm">
            Total: <strong>{attempt.totalScore ?? "—"}</strong> — {attempt.passed ? "Pass" : "Fail"}
          </p>
        )}
        <Button asChild variant="outline">
          <Link to={courseId ? `/training/courses/${courseId}` : "/training"}>Back to course</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="flex min-h-[calc(100vh-4rem)] flex-col">
      <header className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 border-b bg-background/95 px-4 py-3 backdrop-blur">
        <div>
          <p className="text-xs text-muted-foreground">{attempt?.title}</p>
          <div className="flex items-center gap-2 font-mono text-lg tabular-nums">
            <Timer className="size-4" />
            {formatCountdown(msLeft)}
          </div>
        </div>
        <div className="flex flex-wrap gap-1">
          {parts.map((p, i) => (
            <button
              key={p.partId}
              type="button"
              className={cn(
                "rounded-full px-3 py-1 text-xs font-medium",
                i === activePart ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground",
              )}
              onClick={() => setActivePart(i)}
            >
              {String.fromCharCode(65 + i)}
            </button>
          ))}
        </div>
        <Button size="sm" onClick={() => setSubmitOpen(true)}>
          Submit exam
        </Button>
      </header>

      <div className="flex flex-1 overflow-hidden">
        <aside className="hidden w-52 shrink-0 overflow-y-auto border-r p-3 text-xs lg:block">
          <p className="mb-2 font-semibold">Questions</p>
          <ul className="space-y-1">
            {questionsInPart.map((q, idx) => {
              const filled =
                q.type === "written"
                  ? String(answers[q.questionId] || "").trim()
                  : answers[q.questionId] != null && answers[q.questionId] !== "";
              return (
                <li key={q.questionId}>
                  <button
                    type="button"
                    className={cn("flex w-full items-center gap-1 rounded px-1 py-0.5 text-left hover:bg-muted", filled && "font-medium")}
                    onClick={() => document.getElementById(`fq-${q.questionId}`)?.scrollIntoView({ behavior: "smooth" })}
                  >
                    {idx + 1}
                    {flagged[q.questionId] ? <Flag className="size-3 text-amber-600" /> : null}
                  </button>
                </li>
              );
            })}
          </ul>
        </aside>

        <main className="flex-1 overflow-y-auto p-4 md:p-6">
          {part ? <p className="mb-4 text-sm text-muted-foreground">{part.instructions}</p> : null}
          {questionsInPart.map((q) => {
            const caseRow = q.caseId ? cases.find((c) => c.caseId === q.caseId) : null;
            const isFirstInCase = caseRow && questionsInPart.find((x) => x.caseId === q.caseId)?.questionId === q.questionId;
            return (
              <section key={q.questionId} id={`fq-${q.questionId}`} className="mb-8 scroll-mt-20 rounded-xl border bg-card p-4">
                {isFirstInCase && caseRow ? (
                  <div className="mb-4 space-y-2 border-b pb-4">
                    <h3 className="font-semibold">{caseRow.title}</h3>
                    <TrainingRenderer content={caseRow.contextBlocks} compact />
                  </div>
                ) : null}
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-medium">
                    Q{q.order}
                    {q.marks != null ? ` · ${q.marks} mark${q.marks === 1 ? "" : "s"}` : ""}
                  </p>
                  <button
                    type="button"
                    className="text-xs text-muted-foreground hover:text-foreground"
                    onClick={() => setFlagged((f) => ({ ...f, [q.questionId]: !f[q.questionId] }))}
                  >
                    <Flag className={cn("mr-1 inline size-3", flagged[q.questionId] && "fill-amber-500 text-amber-600")} />
                    Flag for review
                  </button>
                </div>
                {q.images?.map((img, i) =>
                  img.url ? (
                    <figure key={i} className="mb-3">
                      <img src={img.url} alt={img.caption || ""} className="max-h-80 rounded-md border" />
                      {img.caption ? <figcaption className="mt-1 text-xs text-muted-foreground">{img.caption}</figcaption> : null}
                    </figure>
                  ) : null,
                )}
                <p className="mb-3 whitespace-pre-wrap text-sm">{q.prompt}</p>
                {q.type === "written" ? (
                  <WrittenAnswer
                    value={String(answers[q.questionId] || "")}
                    onChange={(v) => patchAnswer(q.questionId, v)}
                  />
                ) : q.type === "multi" ? (
                  <div className="space-y-2">
                    {q.options.map((o) => {
                      const selected = (answers[q.questionId] as string[] | undefined) || [];
                      const on = selected.includes(o.optionId);
                      return (
                        <label key={o.optionId} className="flex cursor-pointer gap-2 rounded-lg border px-3 py-2 text-sm hover:bg-muted/40">
                          <input
                            type="checkbox"
                            checked={on}
                            onChange={() => {
                              const next = on ? selected.filter((x) => x !== o.optionId) : [...selected, o.optionId];
                              patchAnswer(q.questionId, next);
                            }}
                          />
                          {o.text}
                        </label>
                      );
                    })}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {q.options.map((o) => (
                      <label key={o.optionId} className="flex cursor-pointer gap-2 rounded-lg border px-3 py-2 text-sm hover:bg-muted/40">
                        <input
                          type="radio"
                          name={q.questionId}
                          checked={answers[q.questionId] === o.optionId}
                          onChange={() => patchAnswer(q.questionId, o.optionId)}
                        />
                        {o.text}
                      </label>
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </main>
      </div>

      <Dialog open={submitOpen} onOpenChange={setSubmitOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Submit exam?</DialogTitle>
            <DialogDescription>
              {unanswered > 0
                ? `You have ${unanswered} unanswered question${unanswered === 1 ? "" : "s"}. Submit anyway?`
                : "All questions have an answer. Submit now?"}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSubmitOpen(false)}>
              Keep working
            </Button>
            <Button disabled={submit.isPending} onClick={() => submit.mutate()}>
              Submit
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function WrittenAnswer({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="space-y-1">
      <Textarea
        value={value}
        rows={6}
        className="min-h-[120px] resize-y text-sm"
        onChange={(e) => onChange(e.target.value)}
        onBlur={() => onChange(value)}
      />
      <p className="text-right text-xs text-muted-foreground">{value.length} characters</p>
    </div>
  );
}