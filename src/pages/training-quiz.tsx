import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type Dispatch, type SetStateAction } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { TrainingPlayerShell } from "@/components/training/training-player-shell";
import { cn } from "@/lib/utils";

type AttemptForm = {
  quizId: string;
  courseId: string;
  scope: string;
  title: string;
  gated: boolean;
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

type AttemptResult = {
  score: number;
  passed: boolean;
  pendingWrittenGrading: boolean;
  result: { items: { questionId: string; correct: boolean | null; explanation: string }[] };
};

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

function isQuizAnswerFilled(q: { type: string }, value: unknown) {
  if (q.type === "written") return String(value || "").trim().length > 0;
  if (q.type === "multi") return Array.isArray(value) && value.length > 0;
  return value != null && value !== "";
}

export function TrainingQuizPage() {
  const { quizId } = useParams();
  const [search] = useSearchParams();
  const courseId = search.get("course") || "";
  const navigate = useNavigate();
  const qc = useQueryClient();
  /** Locked-in answers (updated on Next / Submit only — prevents option fishing for live score). */
  const [committedAnswers, setCommittedAnswers] = useState<Record<string, unknown>>({});
  const [step, setStep] = useState(0);
  const [phase, setPhase] = useState<"quiz" | "result" | "review">("quiz");
  const [result, setResult] = useState<AttemptResult | null>(null);
  const [liveScore, setLiveScore] = useState<{
    liveOnAnsweredPct: number | null;
    scoreIfSubmittedNow: number;
    correctCount: number;
    gradableCount: number;
    answeredGradableCount: number;
  } | null>(null);
  const [draftAnswer, setDraftAnswer] = useState<unknown>(undefined);

  const form = useQuery({
    queryKey: ["training", "quiz-form", quizId],
    queryFn: () => api<AttemptForm>(`/api/training/quizzes/${quizId}/attempt-form`),
    enabled: Boolean(quizId),
  });

  const submit = useMutation({
    mutationFn: (finalAnswers: Record<string, unknown>) =>
      api<AttemptResult>(`/api/training/quizzes/${quizId}/attempt`, {
        method: "POST",
        body: JSON.stringify({ answers: finalAnswers, questionKeys: form.data?.questionKeys || [] }),
      }),
    onSuccess: (data) => {
      setResult(data);
      setPhase("result");
      void qc.invalidateQueries({ queryKey: ["training"] });
      if (courseId) void qc.invalidateQueries({ queryKey: ["training", "player", courseId] });
      toast.success(data?.passed ? "Passed!" : "Submitted");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  useEffect(() => {
    const qz = form.data;
    if (!qz || !quizId || phase !== "quiz" || qz.scope === "lesson") {
      setLiveScore(null);
      return;
    }
    const hasGradedAnswer = qz.questions.some((q) => {
      if (q.type === "written") return false;
      const a = committedAnswers[q.questionId];
      if (q.type === "multi") return Array.isArray(a) && a.length > 0;
      return a != null && a !== "";
    });
    if (!hasGradedAnswer) {
      setLiveScore(null);
      return;
    }
    const handle = window.setTimeout(() => {
      void api<{
        liveOnAnsweredPct: number | null;
        scoreIfSubmittedNow: number;
        correctCount: number;
        gradableCount: number;
        answeredGradableCount: number;
      }>(`/api/training/quizzes/${quizId}/preview-score`, {
        method: "POST",
        body: JSON.stringify({ answers: committedAnswers, questionKeys: qz.questionKeys }),
      })
        .then(setLiveScore)
        .catch(() => setLiveScore(null));
    }, 400);
    return () => window.clearTimeout(handle);
  }, [committedAnswers, phase, quizId, form.data]);

  const draftQuestions = form.data?.questions ?? [];

  useEffect(() => {
    const q = draftQuestions[step];
    if (!q) return;
    const committed = committedAnswers[q.questionId];
    if (q.type === "multi") {
      setDraftAnswer(Array.isArray(committed) ? committed : []);
    } else if (q.type === "written") {
      setDraftAnswer(committed != null ? String(committed) : "");
    } else {
      setDraftAnswer(committed ?? null);
    }
  }, [step, draftQuestions, committedAnswers]);

  if (form.isLoading || !form.data) {
    const loading = <p className="p-6 text-sm text-muted-foreground">Loading quiz…</p>;
    if (courseId && quizId) {
      return (
        <TrainingPlayerShell courseId={courseId} breadcrumb={<span className="text-[13px] text-muted-foreground">Quiz</span>}>
          {loading}
        </TrainingPlayerShell>
      );
    }
    return <div className="mx-auto max-w-2xl p-8">{loading}</div>;
  }

  const qz = form.data;
  const questions = qz.questions;
  const current = questions[step];

  const setDraftOnlyAnswers: Dispatch<SetStateAction<Record<string, unknown>>> = (action) => {
    if (!current) return;
    const base = { ...committedAnswers, [current.questionId]: draftAnswer };
    const next = typeof action === "function" ? action(base) : action;
    setDraftAnswer(next[current.questionId]);
  };

  const displayAnswers = current
    ? { ...committedAnswers, [current.questionId]: draftAnswer }
    : committedAnswers;

  const allAnswered = questions.every((q) =>
    isQuizAnswerFilled(q, q.questionId === current?.questionId ? draftAnswer : committedAnswers[q.questionId]),
  );

  const answeredCount = questions.filter((q) => isQuizAnswerFilled(q, committedAnswers[q.questionId])).length;
  const quizPct = questions.length ? Math.round((answeredCount / questions.length) * 100) : 0;

  const commitCurrentAndAdvance = () => {
    if (!current) return;
    setCommittedAnswers((prev) => ({ ...prev, [current.questionId]: draftAnswer }));
    setStep((s) => s + 1);
  };

  const commitAllAndSubmit = () => {
    if (!current) return;
    const merged = { ...committedAnswers, [current.questionId]: draftAnswer };
    setCommittedAnswers(merged);
    submit.mutate(merged);
  };

  const wrap = (node: React.ReactNode) =>
    courseId && quizId ? (
      <TrainingPlayerShell courseId={courseId} breadcrumb={<span className="text-[13px] font-medium text-foreground">Quiz</span>}>
        {node}
      </TrainingPlayerShell>
    ) : (
      <div className="mx-auto max-w-2xl p-8">{node}</div>
    );

  if (phase === "result" && result) {
    return wrap(
      <QuizResultScreen
        form={qz}
        result={result}
        onRetry={() => {
          setPhase("quiz");
          setResult(null);
          setCommittedAnswers({});
          setStep(0);
          void form.refetch();
        }}
        onReview={() => {
          setPhase("review");
          setStep(0);
        }}
        onContinue={() => {
          const cid = courseId || qz.courseId;
          navigate(cid ? `/training/courses/${cid}/play` : "/training");
        }}
      />,
    );
  }

  if (phase === "review" && result && current) {
    const itemResult = result.result.items.find((i) => i.questionId === current.questionId);
    return wrap(
      <div className="space-y-6">
        <QuizHeader scope={qz.scope} title={qz.title} gated={qz.gated} />
        <QuizProgressBar
          step={step}
          total={questions.length}
          answeredCount={answeredCount}
          pct={quizPct}
          passMark={qz.passMark}
          attemptNo={qz.attemptNo}
          liveScore={qz.scope === "lesson" ? null : liveScore}
        />
        <QuestionCard
          question={current}
          answers={committedAnswers}
          setAnswers={setCommittedAnswers}
          feedback={itemResult}
          showFeedback
        />
        <div className="flex justify-between">
          <Button type="button" variant="outline" className="h-11 rounded-[10px]" disabled={step === 0} onClick={() => setStep((s) => s - 1)}>
            Back
          </Button>
          <Button
            type="button"
            className="h-11 rounded-[10px]"
            onClick={() => (step < questions.length - 1 ? setStep((s) => s + 1) : setPhase("result"))}
          >
            {step < questions.length - 1 ? "Next" : "Done"}
          </Button>
        </div>
      </div>,
    );
  }

  if (!current) return wrap(null);

  return wrap(
    <div className="space-y-6">
      <QuizHeader scope={qz.scope} title={qz.title} gated={qz.gated} />
      <QuizProgressBar
        step={step}
        total={questions.length}
        answeredCount={answeredCount}
        pct={quizPct}
        passMark={qz.passMark}
        attemptNo={qz.attemptNo}
        liveScore={qz.scope === "lesson" ? null : liveScore}
      />
      <QuestionCard question={current} answers={displayAnswers} setAnswers={setDraftOnlyAnswers} />
      <div className="flex justify-end gap-3">
        {step < questions.length - 1 ? (
          <Button
            type="button"
            className="h-11 rounded-[10px]"
            disabled={!isQuizAnswerFilled(current, draftAnswer)}
            onClick={commitCurrentAndAdvance}
          >
            Next question
          </Button>
        ) : (
          <Button type="button" className="h-11 rounded-[10px]" disabled={!allAnswered || submit.isPending} onClick={commitAllAndSubmit}>
            Submit
          </Button>
        )}
      </div>
    </div>,
  );
}

function QuestionCard({
  question,
  answers,
  setAnswers,
  feedback,
  showFeedback,
}: {
  question: AttemptForm["questions"][0];
  answers: Record<string, unknown>;
  setAnswers: React.Dispatch<React.SetStateAction<Record<string, unknown>>>;
  feedback?: { correct: boolean | null; explanation: string };
  showFeedback?: boolean;
}) {
  return (
    <div className="rounded-2xl border border-border bg-card p-6">
      <p className="text-xl font-semibold leading-8">{question.prompt}</p>
      {question.scenarioText ? <p className="mt-3 text-[17px] leading-7 text-muted-foreground">{question.scenarioText}</p> : null}
      {question.type === "written" ? (
        <Textarea
          className="mt-4 text-base"
          rows={5}
          readOnly={showFeedback}
          value={String(answers[question.questionId] || "")}
          onChange={(e) => setAnswers((a) => ({ ...a, [question.questionId]: e.target.value }))}
        />
      ) : question.type === "truefalse" ? (
        <div className="mt-4 grid gap-2">
          {[
            { id: true, label: "True" },
            { id: false, label: "False" },
          ].map((opt) => (
            <QuizOptionRow
              key={String(opt.id)}
              letter="—"
              label={opt.label}
              selected={answers[question.questionId] === opt.id}
              feedback={showFeedback ? feedback : undefined}
              disabled={showFeedback}
              onPick={() => setAnswers((a) => ({ ...a, [question.questionId]: opt.id }))}
            />
          ))}
        </div>
      ) : (
        <div className="mt-4 space-y-2">
          {question.options.map((o, i) => (
            <QuizOptionRow
              key={o.optionId}
              letter={LETTERS[i] || "?"}
              label={o.text}
              disabled={showFeedback}
              selected={
                question.type === "multi"
                  ? Array.isArray(answers[question.questionId]) && (answers[question.questionId] as string[]).includes(o.optionId)
                  : answers[question.questionId] === o.optionId
              }
              feedback={showFeedback ? feedback : undefined}
              onPick={() => {
                setAnswers((a) => {
                  if (question.type === "multi") {
                    const cur = new Set(Array.isArray(a[question.questionId]) ? (a[question.questionId] as string[]) : []);
                    if (cur.has(o.optionId)) cur.delete(o.optionId);
                    else cur.add(o.optionId);
                    return { ...a, [question.questionId]: [...cur] };
                  }
                  return { ...a, [question.questionId]: o.optionId };
                });
              }}
            />
          ))}
        </div>
      )}
      {showFeedback && feedback?.explanation ? (
        <div className="mt-4 motion-safe:animate-in motion-safe:slide-in-from-top-1 rounded-xl border border-border bg-muted/40 p-4 text-sm leading-relaxed">
          {feedback.explanation}
        </div>
      ) : null}
    </div>
  );
}

function QuizHeader({ scope, title, gated }: { scope: string; title: string; gated: boolean }) {
  return (
    <div>
      <p className="text-[13px] capitalize text-muted-foreground">{scope} quiz</p>
      <h1 className="text-[28px] font-semibold leading-9">{title || "Quick check"}</h1>
      {gated ? <p className="mt-2 text-sm text-muted-foreground">Pass this quiz to unlock the next module.</p> : null}
    </div>
  );
}

function QuizProgressBar({
  step,
  total,
  answeredCount,
  pct,
  passMark,
  attemptNo,
  liveScore,
}: {
  step: number;
  total: number;
  answeredCount: number;
  pct: number;
  passMark: number;
  attemptNo: number;
  liveScore?: {
    liveOnAnsweredPct: number | null;
    scoreIfSubmittedNow: number;
    correctCount: number;
    gradableCount: number;
    answeredGradableCount: number;
  } | null;
}) {
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-muted-foreground">
        <span>
          Question <span className="font-semibold text-foreground">{step + 1}</span> of {total}
        </span>
        <span>
          Answered {answeredCount}/{total} · <span className="font-semibold text-foreground">{pct}%</span>
        </span>
        {liveScore?.liveOnAnsweredPct != null ? (
          <span className="font-medium text-foreground" title="Updates after you click Next question on each item">
            Live {liveScore.liveOnAnsweredPct}% · {liveScore.scoreIfSubmittedNow}% if submitted now ({liveScore.correctCount}/{liveScore.gradableCount})
          </span>
        ) : null}
        <span>
          Attempt {attemptNo} · Pass {passMark}%
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-muted">
        <div className="h-full bg-primary transition-all" style={{ width: `${pct}%` }} />
      </div>
      <div className="flex justify-center gap-1.5">
        {Array.from({ length: total }).map((_, i) => (
          <span
            key={i}
            className={cn(
              "size-1.5 rounded-full transition-colors",
              i === step ? "bg-primary w-4" : i < step ? "bg-primary/50" : "bg-muted-foreground/25",
            )}
          />
        ))}
      </div>
    </div>
  );
}

function QuizOptionRow({
  letter,
  label,
  selected,
  onPick,
  feedback,
  disabled,
}: {
  letter: string;
  label: string;
  selected: boolean;
  onPick: () => void;
  feedback?: { correct: boolean | null };
  disabled?: boolean;
}) {
  const state =
    feedback && selected
      ? feedback.correct
        ? "correct"
        : feedback.correct === false
          ? "wrong"
          : "neutral"
      : selected
        ? "selected"
        : "idle";
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onPick}
      className={cn(
        "flex min-h-14 w-full items-center gap-3 rounded-[10px] border px-4 text-left text-[17px] transition-colors duration-150",
        state === "idle" && "border-border hover:bg-muted/50",
        state === "selected" && "border-primary bg-primary/5",
        state === "correct" && "border-emerald-500/50 bg-emerald-500/15",
        state === "wrong" && "border-rose-500/50 bg-rose-500/15",
      )}
    >
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-sm font-semibold">{letter}</span>
      <span className="flex-1">{label}</span>
      {state === "correct" ? <Check className="size-5 text-emerald-600" /> : null}
      {state === "wrong" ? <X className="size-5 text-rose-600" /> : null}
    </button>
  );
}

function QuizResultScreen({
  form,
  result,
  onRetry,
  onReview,
  onContinue,
}: {
  form: AttemptForm;
  result: AttemptResult;
  onRetry: () => void;
  onReview: () => void;
  onContinue: () => void;
}) {
  const passed = result.passed;
  const scored = form.scope !== "lesson";
  const items = result.result?.items ?? [];
  const gradable = items.filter((i) => i.correct != null);
  const correctCount = gradable.filter((i) => i.correct).length;
  const totalGradable = gradable.length || form.questions.length;
  return (
    <div className="relative space-y-6 py-4 text-center">
      {passed && scored ? (
        <div className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-primary/10 to-transparent" aria-hidden />
      ) : null}
      {scored ? (
        <p className="text-6xl font-semibold tabular-nums tracking-tight">{result.score}%</p>
      ) : (
        <p className="text-2xl font-semibold">Nice work!</p>
      )}
      {scored ? (
        <p className="text-[17px] text-muted-foreground">
          {correctCount} of {totalGradable} correct
        </p>
      ) : null}
      <span
        className={cn(
          "inline-flex rounded-full px-4 py-1 text-sm font-semibold",
          passed ? "bg-emerald-500/15 text-emerald-700" : "bg-amber-500/15 text-amber-800",
        )}
      >
        {passed ? "Passed" : result.pendingWrittenGrading ? "Pending grading" : "Not passed"}
      </span>
      {form.gated && passed ? (
        <p className="text-[17px] text-muted-foreground">You unlocked the next part of the course.</p>
      ) : null}
      <div className="flex flex-wrap items-center justify-center gap-2">
        <Button type="button" variant="secondary" className="h-11 rounded-[10px]" onClick={onReview}>
          Review answers
        </Button>
        {!passed && !result.pendingWrittenGrading ? (
          <Button type="button" variant="outline" className="h-11 rounded-[10px]" onClick={onRetry}>
            Retry
          </Button>
        ) : null}
        <Button type="button" className="h-11 rounded-[10px]" onClick={onContinue}>
          Continue
        </Button>
        <Button type="button" variant="ghost" className="h-11 rounded-[10px] text-primary" asChild>
          <Link to="/training">Back to My Training</Link>
        </Button>
      </div>
    </div>
  );
}