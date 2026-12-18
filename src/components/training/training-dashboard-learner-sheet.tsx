import { Fragment, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { TrainingEnrollmentStatusChip } from "@/components/training/training-enrollment-status-chip";
import { TrainingPaceChip } from "@/components/training/training-pace-chip";
import { TrainingProgressBar } from "@/components/training/training-progress-bar";
import { TrainingFeedbackTypeChip } from "@/components/training/training-pace-chip";
import type { TrainingLearnerRow } from "@/components/training/training-learners-table";
import { api } from "@/lib/api";
import { formatCalendarDate } from "@/lib/format";
import { HUB_DRAWER_CLASS } from "@/lib/hub-layout";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";

type DrawerPayload = {
  enrollment: {
    status: string;
    progressPct: number;
    dueDate: string;
    startDate: string;
    totalTimeSeconds: number;
    assignmentType: string;
    certificationState: string | null;
    certifiedAt: string | null;
    certifiedByName: string | null;
    certificationNote: string;
  };
  pace: string;
  moduleProgress: { title: string; pct: number; lessonCompleted: number; lessonTotal: number; timeSeconds: number }[];
  quizSummaries: {
    title: string;
    quizId?: string;
    attempts: number;
    best: number | null;
    last: number | null;
    passed: boolean;
    wrongQuestions: { questionId: string; prompt: string; selectedAnswer: string; correctAnswer: string; explanation: string }[];
  }[];
  timeline: { at: string; kind: string; label: string; seconds?: number }[];
  comments: { id: string; body: string; feedbackType: string; workflowStatus: string; createdAt: string; lessonId: string }[];
};

export function TrainingDashboardLearnerSheet({
  row,
  onClose,
}: {
  row: TrainingLearnerRow | null;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const { effective, readOnly } = useAuth();
  const canRevokeCert = useMemo(
    () => !readOnly && (effective?.roleKey === "admin" || effective?.roleKey === "supervisor"),
    [effective?.roleKey, readOnly],
  );
  const [revokeOpen, setRevokeOpen] = useState(false);
  const [revokeReason, setRevokeReason] = useState("");
  const [expandedQuiz, setExpandedQuiz] = useState<string | null>(null);
  const drawer = useQuery({
    queryKey: ["training-dashboard", "drawer", row?.courseId, row?.userId],
    queryFn: () => api<DrawerPayload>(`/api/training/dashboard/drawer?courseId=${row!.courseId}&userId=${row!.userId}`),
    enabled: Boolean(row),
  });

  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: ["training-dashboard"] });
  };

  const onActionOk = () => {
    invalidate();
    void drawer.refetch();
  };

  const remind = useMutation({
    mutationFn: () =>
      api("/api/training/dashboard/reminder", {
        method: "POST",
        body: JSON.stringify({ userId: row!.userId, courseId: row!.courseId }),
      }),
    onSuccess: () => {
      toast.success("Reminder sent");
      onActionOk();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const resetQuiz = useMutation({
    mutationFn: () =>
      api("/api/training/dashboard/reset-quiz", {
        method: "POST",
        body: JSON.stringify({ userId: row!.userId, courseId: row!.courseId }),
      }),
    onSuccess: () => {
      toast.success("Quizzes reset");
      onActionOk();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const certify = useMutation({
    mutationFn: () =>
      api("/api/training/dashboard/certify", {
        method: "POST",
        body: JSON.stringify({ userId: row!.userId, courseId: row!.courseId }),
      }),
    onSuccess: () => {
      toast.success("Certified");
      onActionOk();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const revokeCert = useMutation({
    mutationFn: () =>
      api("/api/training/dashboard/revoke-certification", {
        method: "POST",
        body: JSON.stringify({ userId: row!.userId, courseId: row!.courseId, reason: revokeReason.trim() }),
      }),
    onSuccess: () => {
      toast.success("Certification revoked");
      setRevokeOpen(false);
      setRevokeReason("");
      onActionOk();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const markComplete = useMutation({
    mutationFn: () =>
      api("/api/training/dashboard/mark-complete", {
        method: "POST",
        body: JSON.stringify({ userId: row!.userId, courseId: row!.courseId }),
      }),
    onSuccess: () => {
      toast.success("Marked complete");
      onActionOk();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const data = drawer.data;
  const en = data?.enrollment;

  return (
    <Sheet open={Boolean(row)} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" className={cn(HUB_DRAWER_CLASS, "overflow-y-auto p-0")}>
        <SheetHeader className="border-b px-6 py-4 text-left">
          <SheetTitle className="text-lg">{row?.learnerName}</SheetTitle>
          <p className="text-sm text-muted-foreground">{row?.courseTitle}</p>
          {data ? (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <TrainingEnrollmentStatusChip status={en!.status} />
              <TrainingPaceChip pace={data.pace} />
              <span className="text-xs text-muted-foreground">Due {formatCalendarDate(en!.dueDate)}</span>
              {en!.certificationState === "certified" ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-2 py-0.5 text-xs font-medium text-emerald-800">
                  Certified ✓ · {en!.certifiedByName} · {formatCalendarDate(en!.certifiedAt)}
                </span>
              ) : null}
            </div>
          ) : null}
          {row ? (
            <div className="mt-3 flex flex-wrap gap-2">
              <Button size="sm" variant="outline" disabled={remind.isPending} onClick={() => remind.mutate()}>Remind</Button>
              <Button size="sm" variant="outline" disabled={resetQuiz.isPending} onClick={() => resetQuiz.mutate()}>Reset quiz</Button>
              <Button size="sm" variant="outline" disabled={markComplete.isPending} onClick={() => markComplete.mutate()}>Mark complete</Button>
              {en?.certificationState === "certified" && canRevokeCert ? (
                <Button size="sm" variant="destructive" onClick={() => setRevokeOpen(true)}>Revoke certification</Button>
              ) : en?.certificationState !== "certified" ? (
                <Button size="sm" disabled={certify.isPending} onClick={() => certify.mutate()}>Certify</Button>
              ) : null}
            </div>
          ) : null}
        </SheetHeader>
        <Dialog open={revokeOpen} onOpenChange={setRevokeOpen}>
          <DialogContent>
            <DialogHeader><DialogTitle>Revoke certification</DialogTitle></DialogHeader>
            <Textarea
              placeholder="Reason (required)"
              value={revokeReason}
              onChange={(e) => setRevokeReason(e.target.value)}
              rows={3}
            />
            <DialogFooter>
              <Button variant="outline" onClick={() => setRevokeOpen(false)}>Cancel</Button>
              <Button variant="destructive" disabled={!revokeReason.trim() || revokeCert.isPending} onClick={() => revokeCert.mutate()}>
                Revoke
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        {data ? (
          <div className="space-y-6 px-6 py-4 text-sm">
            <div>
              <TrainingProgressBar pct={en!.progressPct} />
              <p className="mt-1 text-xs text-muted-foreground">{Math.round(en!.totalTimeSeconds / 60)} min total · {en!.assignmentType}</p>
            </div>
            <section>
              <h3 className="mb-2 font-semibold">Module progress</h3>
              <ul className="space-y-2">
                {data.moduleProgress.map((m) => (
                  <li key={m.title}>
                    <div className="flex justify-between text-xs">
                      <span className="truncate pr-2">{m.title}</span>
                      <span className="whitespace-nowrap tabular-nums">{m.lessonCompleted}/{m.lessonTotal} · {Math.round(m.timeSeconds / 60)}m</span>
                    </div>
                    <TrainingProgressBar pct={m.pct} className="mt-1 h-1" />
                  </li>
                ))}
              </ul>
            </section>
            <section>
              <h3 className="mb-2 font-semibold">Quiz attempts</h3>
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-muted-foreground">
                    <th className="py-1 text-left font-medium">Quiz</th>
                    <th className="py-1 text-right">Att.</th>
                    <th className="py-1 text-right">Best</th>
                    <th className="py-1 text-right">Last</th>
                  </tr>
                </thead>
                <tbody>
                  {data.quizSummaries.map((q) => {
                    const key = q.quizId || q.title;
                    const open = expandedQuiz === key;
                    return (
                      <Fragment key={key}>
                        <tr className="border-t border-border/40">
                          <td className="max-w-[10rem] py-1.5">
                            <button
                              type="button"
                              className="truncate text-left hover:underline disabled:no-underline"
                              disabled={!q.wrongQuestions?.length}
                              onClick={() => setExpandedQuiz(open ? null : key)}
                            >
                              {q.title}
                              {q.wrongQuestions?.length ? ` (${q.wrongQuestions.length} wrong)` : ""}
                            </button>
                          </td>
                          <td className="py-1.5 text-right tabular-nums">{q.attempts}</td>
                          <td className="py-1.5 text-right tabular-nums">{q.best ?? "—"}</td>
                          <td className={cn("py-1.5 text-right tabular-nums", !q.passed && "text-red-600")}>{q.last ?? "—"}</td>
                        </tr>
                        {open && q.wrongQuestions?.length ? (
                          <tr key={`${key}-wrong`}>
                            <td colSpan={4} className="bg-muted/30 px-2 py-2">
                              <ul className="space-y-2 text-[11px]">
                                {q.wrongQuestions.map((w) => (
                                  <li key={w.questionId} className="rounded border border-border/50 bg-background px-2 py-1.5">
                                    <p className="font-medium text-foreground">{w.prompt}</p>
                                    <p className="text-red-700">Their answer: {w.selectedAnswer || "—"}</p>
                                    <p className="text-emerald-800">Correct: {w.correctAnswer || "—"}</p>
                                    {w.explanation ? <p className="text-muted-foreground">{w.explanation}</p> : null}
                                  </li>
                                ))}
                              </ul>
                            </td>
                          </tr>
                        ) : null}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </section>
            <section>
              <h3 className="mb-2 font-semibold">Activity</h3>
              <ul className="max-h-48 space-y-1 overflow-y-auto text-xs text-muted-foreground">
                {data.timeline.map((t, i) => (
                  <li key={i} className="whitespace-nowrap">{new Date(t.at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit", month: "short", day: "numeric" })} · {t.label}</li>
                ))}
              </ul>
            </section>
            <section>
              <h3 className="mb-2 font-semibold">Their comments</h3>
              <ul className="space-y-2">
                {data.comments.map((c) => (
                  <li key={c.id} className="rounded-lg border px-3 py-2 text-xs">
                    <div className="mb-1 flex flex-wrap items-center gap-2">
                      <TrainingFeedbackTypeChip type={c.feedbackType} />
                      <span className="text-muted-foreground">{c.workflowStatus}</span>
                    </div>
                    <p className="line-clamp-2">{c.body}</p>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}