import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TrainingDashboardLearnerSheet } from "@/components/training/training-dashboard-learner-sheet";
import { TrainingLearnersTable, type TrainingLearnerRow } from "@/components/training/training-learners-table";
import { TrainingFeedbackTypeChip } from "@/components/training/training-pace-chip";
import { api } from "@/lib/api";
import { Link } from "react-router-dom";

type Summary = { assigned: number; onTrack: number; behind: number; completed: number; certified: number };

type AttentionItem = {
  userId: string;
  learnerName: string;
  courseId: string;
  courseTitle: string;
  reason: string;
  reasonKey: string;
};

export function TrainingDashboardPage() {
  const qc = useQueryClient();
  const [tab, setTab] = useState("learners");
  const [courseId, setCourseId] = useState("all");
  const [userId, setUserId] = useState("all");
  const [status, setStatus] = useState("all");
  const [due, setDue] = useState("all");
  const [assignmentType, setAssignmentType] = useState("all");
  const [insightsCourseId, setInsightsCourseId] = useState("");
  const [drawerRow, setDrawerRow] = useState<TrainingLearnerRow | null>(null);
  const [assignOpen, setAssignOpen] = useState(false);

  const filters = useQuery({
    queryKey: ["training-dashboard", "filters"],
    queryFn: () =>
      api<{
        courses: { id: string; title: string; requiresCertification?: boolean }[];
        agents: { id: string; name: string }[];
      }>("/api/training/dashboard/filters"),
  });

  const filterQs = useMemo(() => {
    const params = new URLSearchParams();
    if (courseId !== "all") params.set("courseId", courseId);
    if (userId !== "all") params.set("userId", userId);
    if (status !== "all") params.set("status", status);
    if (due !== "all") params.set("due", due);
    if (assignmentType !== "all") params.set("assignmentType", assignmentType);
    return params.toString();
  }, [courseId, userId, status, due, assignmentType]);

  const summary = useQuery({
    queryKey: ["training-dashboard", "summary", filterQs],
    queryFn: () => api<Summary>(`/api/training/dashboard/summary${filterQs ? `?${filterQs}` : ""}`),
  });

  const attention = useQuery({
    queryKey: ["training-dashboard", "needs-attention"],
    queryFn: () => api<{ items: AttentionItem[] }>("/api/training/dashboard/needs-attention"),
  });

  const rows = useQuery({
    queryKey: ["training-dashboard", "rows", filterQs],
    queryFn: () => api<{ rows: TrainingLearnerRow[] }>(`/api/training/dashboard/rows${filterQs ? `?${filterQs}` : ""}`),
  });

  const contentInsights = useQuery({
    queryKey: ["training-dashboard", "content-insights", insightsCourseId],
    queryFn: () => api<{ lessons: unknown[]; hardestQuestions: unknown[] }>(`/api/training/dashboard/content-insights?courseId=${insightsCourseId}`),
    enabled: tab === "content" && Boolean(insightsCourseId),
  });

  const feedback = useQuery({
    queryKey: ["training-dashboard", "feedback", courseId],
    queryFn: () =>
      api<{
        tiles: Record<string, { open: number; resolved: number }>;
        avgFirstResponseHours: number | null;
        avgResolveHours: number | null;
        rows: { id: string; type: string; lessonTitle: string; courseId: string; lessonId: string; learnerName: string; excerpt: string; ageHours: number; status: string }[];
      }>(`/api/training/dashboard/feedback${courseId !== "all" ? `?courseId=${courseId}` : ""}`),
    enabled: tab === "feedback",
  });

  const remindOne = useMutation({
    mutationFn: (item: AttentionItem) =>
      api("/api/training/dashboard/reminder", {
        method: "POST",
        body: JSON.stringify({ userId: item.userId, courseId: item.courseId }),
      }),
    onSuccess: () => toast.success("Reminder sent"),
  });

  const extendDue = useMutation({
    mutationFn: (item: AttentionItem) => {
      const d = new Date();
      d.setDate(d.getDate() + 7);
      const dueDate = d.toISOString().slice(0, 10);
      return api("/api/training/dashboard/extend-due", {
        method: "POST",
        body: JSON.stringify({ userId: item.userId, courseId: item.courseId, dueDate }),
      });
    },
    onSuccess: () => {
      toast.success("Due date extended");
      void qc.invalidateQueries({ queryKey: ["training-dashboard"] });
    },
  });

  const resetQuiz = useMutation({
    mutationFn: (item: AttentionItem) =>
      api("/api/training/dashboard/reset-quiz", {
        method: "POST",
        body: JSON.stringify({ userId: item.userId, courseId: item.courseId }),
      }),
    onSuccess: () => {
      toast.success("Quiz reset");
      void qc.invalidateQueries({ queryKey: ["training-dashboard"] });
    },
  });

  const tableRows = (rows.data?.rows || []).map((r) => ({
    ...r,
    moduleSegments: (r.moduleSegments || []).map((s) => ({ title: s.title, pct: s.pct })),
  }));

  const tiles = summary.data;
  const attentionItems = attention.data?.items || [];

  return (
    <div className="mx-auto max-w-[1400px] space-y-6 p-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Training dashboard</h1>
          <p className="text-sm text-muted-foreground">
            Onboarding and refresher progress — assign courses, spot drop-off, and certify completion.
          </p>
        </div>
        <Button onClick={() => setAssignOpen(true)}>Assign course</Button>
      </header>

      <DashboardTiles tiles={tiles} />

      <section className="rounded-xl border p-4">
        <h2 className="text-sm font-semibold">Needs attention</h2>
        {!attentionItems.length ? (
          <p className="mt-3 text-sm text-muted-foreground">Everyone&apos;s on track 🎉</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {attentionItems.map((item, i) => (
              <li key={`${item.userId}-${item.courseId}-${item.reasonKey}-${i}`} className="flex flex-wrap items-center gap-2 text-sm">
                <span className="min-w-[8rem] font-medium">{item.learnerName}</span>
                <span className="max-w-[12rem] truncate text-muted-foreground">{item.courseTitle}</span>
                <span className="rounded-full bg-amber-500/12 px-2 py-0.5 text-[11px] font-medium text-amber-900">{item.reason}</span>
                <div className="ml-auto flex gap-1">
                  <Button size="sm" variant="outline" className="h-7 text-xs" disabled={remindOne.isPending} onClick={() => remindOne.mutate(item)}>Remind</Button>
                  <Button size="sm" variant="outline" className="h-7 text-xs" disabled={extendDue.isPending} onClick={() => extendDue.mutate(item)}>Extend due</Button>
                  <Button size="sm" variant="outline" className="h-7 text-xs" disabled={resetQuiz.isPending} onClick={() => resetQuiz.mutate(item)}>Reset quiz</Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="learners">Learners</TabsTrigger>
          <TabsTrigger value="content">Content insights</TabsTrigger>
          <TabsTrigger value="feedback">Feedback</TabsTrigger>
        </TabsList>

        <TabsContent value="learners" className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <FilterSelect label="Course" value={courseId} onChange={setCourseId} options={filters.data?.courses || []} allLabel="All courses" />
            <FilterSelect label="Agent" value={userId} onChange={setUserId} options={filters.data?.agents || []} allLabel="All agents" />
            <Select value={assignmentType} onValueChange={setAssignmentType}>
              <SelectTrigger className="h-9 w-[150px]"><SelectValue placeholder="Type" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All types</SelectItem>
                <SelectItem value="onboarding">Onboarding</SelectItem>
                <SelectItem value="refresher">Refresher</SelectItem>
              </SelectContent>
            </Select>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger className="h-9 w-[140px]"><SelectValue placeholder="Status" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="not_started">Not started</SelectItem>
                <SelectItem value="in_progress">In progress</SelectItem>
                <SelectItem value="completed">Completed</SelectItem>
                <SelectItem value="overdue">Overdue</SelectItem>
              </SelectContent>
            </Select>
            <Select value={due} onValueChange={setDue}>
              <SelectTrigger className="h-9 w-[150px]"><SelectValue placeholder="Due" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Any due date</SelectItem>
                <SelectItem value="this_week">Due this week</SelectItem>
                <SelectItem value="overdue">Overdue</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="overflow-x-auto rounded-xl border">
            <TrainingLearnersTable rows={tableRows} onRowClick={setDrawerRow} />
          </div>
        </TabsContent>

        <TabsContent value="content" className="space-y-3">
          <Select value={insightsCourseId || "pick"} onValueChange={(v) => setInsightsCourseId(v === "pick" ? "" : v)}>
            <SelectTrigger className="h-9 w-[260px]"><SelectValue placeholder="Course" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="pick">Select course</SelectItem>
              {(filters.data?.courses || []).map((c) => (
                <SelectItem key={c.id} value={c.id}>{c.title}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          {contentInsights.data ? (
            <div className="space-y-6">
              <div className="overflow-x-auto rounded-xl border">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-xs text-muted-foreground">
                      <th className="p-2">Lesson</th>
                      <th className="p-2 text-right">Started</th>
                      <th className="p-2 text-right">Completed</th>
                      <th className="p-2 text-right">Drop-off</th>
                      <th className="p-2 text-right">Avg time</th>
                      <th className="p-2 text-right">Comments</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(contentInsights.data.lessons as { lessonId: string; title: string; moduleTitle: string; started: number; completed: number; dropOffPct: number; avgTimeSeconds: number; comments: { doubts: number; problems: number; suggestions: number } }[]).map((l) => (
                      <tr key={l.lessonId || l.title + l.moduleTitle} className="border-b border-border/40">
                        <td className="max-w-[16rem] truncate whitespace-nowrap p-2">{l.moduleTitle} · {l.title}</td>
                        <td className="p-2 text-right tabular-nums">{l.started}</td>
                        <td className="p-2 text-right tabular-nums">{l.completed}</td>
                        <td className="p-2 text-right tabular-nums">{l.dropOffPct}%</td>
                        <td className="p-2 text-right tabular-nums">{Math.round(l.avgTimeSeconds / 60)}m</td>
                        <td className="whitespace-nowrap p-2 text-right text-xs tabular-nums">{l.comments.doubts}/{l.comments.problems}/{l.comments.suggestions}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {(contentInsights.data.hardestQuestions as { questionId: string; quizTitle: string; prompt: string; wrongPct: number; topWrongAnswer: string; lessonId: string | null }[]).length ? (
                <div>
                  <h3 className="mb-2 text-sm font-semibold">Hardest quiz questions</h3>
                  <div className="overflow-x-auto rounded-xl border">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b text-left text-xs text-muted-foreground">
                          <th className="p-2">Quiz</th>
                          <th className="p-2">Question</th>
                          <th className="p-2 text-right">% wrong</th>
                          <th className="p-2">Top wrong answer</th>
                          <th className="p-2">Lesson</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(contentInsights.data.hardestQuestions as { questionId: string; quizTitle: string; prompt: string; wrongPct: number; topWrongAnswer: string; lessonId: string | null }[]).map((q) => (
                          <tr key={q.questionId + q.quizTitle} className="border-b border-border/40">
                            <td className="max-w-[8rem] truncate whitespace-nowrap p-2">{q.quizTitle}</td>
                            <td className="max-w-[20rem] truncate p-2" title={q.prompt}>{q.prompt}</td>
                            <td className="whitespace-nowrap p-2 text-right tabular-nums text-red-700">{q.wrongPct}%</td>
                            <td className="max-w-[12rem] truncate p-2 text-muted-foreground">{q.topWrongAnswer}</td>
                            <td className="whitespace-nowrap p-2">
                              {q.lessonId && insightsCourseId ? (
                                <Link className="text-primary hover:underline" to={`/training/courses/${insightsCourseId}/lessons/${q.lessonId}`}>Open</Link>
                              ) : (
                                "—"
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
        </TabsContent>

        <TabsContent value="feedback" className="space-y-3">
          {feedback.data ? (
            <>
              <div className="grid grid-cols-3 gap-3">
                {(["doubts", "problems", "suggestions"] as const).map((k) => (
                  <div key={k} className="rounded-xl border px-3 py-2 text-sm">
                    <p className="text-xs capitalize text-muted-foreground">{k}</p>
                    <p className="font-semibold tabular-nums">{feedback.data!.tiles[k]?.open ?? 0} open · {feedback.data!.tiles[k]?.resolved ?? 0} resolved</p>
                  </div>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">
                Avg first response: {feedback.data.avgFirstResponseHours ?? "—"}h · Avg resolve: {feedback.data.avgResolveHours ?? "—"}h
              </p>
              <div className="overflow-x-auto rounded-xl border">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-xs text-muted-foreground">
                      <th className="p-2">Type</th>
                      <th className="p-2">Lesson</th>
                      <th className="p-2">Learner</th>
                      <th className="p-2">Excerpt</th>
                      <th className="p-2 text-right">Age</th>
                      <th className="p-2">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {feedback.data.rows.map((r) => (
                      <tr key={r.id} className="border-b border-border/40">
                        <td className="p-2"><TrainingFeedbackTypeChip type={r.type} /></td>
                        <td className="max-w-[10rem] truncate p-2">
                          <Link className="text-primary hover:underline" to={`/training/courses/${r.courseId}/lessons/${r.lessonId}`}>{r.lessonTitle}</Link>
                        </td>
                        <td className="whitespace-nowrap p-2">{r.learnerName}</td>
                        <td className="max-w-[14rem] truncate p-2 text-muted-foreground">{r.excerpt}</td>
                        <td className="whitespace-nowrap p-2 text-right tabular-nums">{r.ageHours}h</td>
                        <td className="whitespace-nowrap p-2">{r.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : null}
        </TabsContent>
      </Tabs>

      <TrainingDashboardLearnerSheet row={drawerRow} onClose={() => setDrawerRow(null)} />
      <AssignCourseDialog open={assignOpen} onOpenChange={setAssignOpen} courses={filters.data?.courses || []} onAssigned={() => void qc.invalidateQueries({ queryKey: ["training-dashboard"] })} />
    </div>
  );
}

function DashboardTiles({ tiles }: { tiles?: Summary }) {
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
      <Tile label="Assigned" value={tiles?.assigned ?? "—"} sub={tiles?.certified != null ? `Certified ${tiles.certified}` : undefined} />
      <Tile label="On track" value={tiles?.onTrack ?? "—"} />
      <Tile label="Behind" value={tiles?.behind ?? "—"} />
      <Tile label="Completed" value={tiles?.completed ?? "—"} />
    </div>
  );
}

function Tile({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <div className="rounded-xl border px-3 py-2">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-lg font-semibold tabular-nums">{value}</p>
      {sub ? <p className="text-[11px] text-muted-foreground">{sub}</p> : null}
    </div>
  );
}

function FilterSelect({
  label,
  value,
  onChange,
  options,
  allLabel,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { id: string; title?: string; name?: string }[];
  allLabel: string;
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="h-9 w-[180px]" aria-label={label}>
        <SelectValue placeholder={label} />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all">{allLabel}</SelectItem>
        {options.map((o) => (
          <SelectItem key={o.id} value={o.id}>{o.title || o.name}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function AssignCourseDialog({
  open,
  onOpenChange,
  courses,
  onAssigned,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  courses: { id: string; title: string }[];
  onAssigned: () => void;
}) {
  const [courseId, setCourseId] = useState("");
  const [assignmentType, setAssignmentType] = useState<"onboarding" | "refresher">("onboarding");
  const [dueDate, setDueDate] = useState("");
  const [allAgents, setAllAgents] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);

  const agents = useQuery({
    queryKey: ["training-dashboard", "assignable"],
    queryFn: () => api<{ agents: { id: string; name: string }[] }>("/api/training/dashboard/assignable-agents"),
    enabled: open,
  });

  const assign = useMutation({
    mutationFn: () =>
      api("/api/training/dashboard/assign", {
        method: "POST",
        body: JSON.stringify({
          courseId,
          userIds: allAgents ? [] : selected,
          allSupportAgents: allAgents,
          assignmentType,
          dueDate: dueDate || undefined,
          dueDateDays: dueDate ? undefined : 14,
        }),
      }),
    onSuccess: () => {
      toast.success("Course assigned");
      onAssigned();
      onOpenChange(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>Assign course</DialogTitle></DialogHeader>
        <div className="space-y-3 text-sm">
          <Select value={courseId || "pick"} onValueChange={(v) => setCourseId(v === "pick" ? "" : v)}>
            <SelectTrigger><SelectValue placeholder="Course" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="pick">Select course</SelectItem>
              {courses.map((c) => <SelectItem key={c.id} value={c.id}>{c.title}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={assignmentType} onValueChange={(v) => setAssignmentType(v as "onboarding" | "refresher")}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="onboarding">Onboarding</SelectItem>
              <SelectItem value="refresher">Refresher</SelectItem>
            </SelectContent>
          </Select>
          <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={allAgents} onChange={(e) => setAllAgents(e.target.checked)} />
            All support agents
          </label>
          {!allAgents ? (
            <select
              multiple
              className="h-32 w-full rounded-md border p-2 text-xs"
              value={selected}
              onChange={(e) => setSelected(Array.from(e.target.selectedOptions).map((o) => o.value))}
            >
              {(agents.data?.agents || []).map((a) => (
                <option key={a.id} value={a.id}>{a.name}</option>
              ))}
            </select>
          ) : null}
        </div>
        <DialogFooter>
          <Button disabled={!courseId || assign.isPending || (!allAgents && !selected.length)} onClick={() => assign.mutate()}>Assign</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}