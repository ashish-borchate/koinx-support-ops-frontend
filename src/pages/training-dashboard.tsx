import { useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  TrainingLearnersTable,
  type TrainingLearnerRow,
} from "@/components/training/training-learners-table";
import { TrainingEnrollmentStatusChip } from "@/components/training/training-enrollment-status-chip";
import { TrainingProgressBar } from "@/components/training/training-progress-bar";
import { api } from "@/lib/api";
import { formatCalendarDate } from "@/lib/format";

type Summary = {
  assigned: number;
  inProgress: number;
  completed: number;
  overdue: number;
  avgQuizScore: number | null;
  avgCompletionPct: number;
};

export function TrainingDashboardPage() {
  const [courseId, setCourseId] = useState<string>("all");
  const [userId, setUserId] = useState<string>("all");
  const [status, setStatus] = useState<string>("all");
  const [due, setDue] = useState<string>("all");
  const [drawerRow, setDrawerRow] = useState<TrainingLearnerRow | null>(null);

  const filters = useQuery({
    queryKey: ["training-dashboard", "filters"],
    queryFn: () => api<{ courses: { id: string; title: string }[]; agents: { id: string; name: string }[] }>("/api/training/dashboard/filters"),
  });

  const queryKey = useMemo(
    () => ["training-dashboard", courseId, userId, status, due],
    [courseId, userId, status, due],
  );

  const summary = useQuery({
    queryKey: ["training-dashboard", "summary"],
    queryFn: () => api<Summary>("/api/training/dashboard/summary"),
  });

  const rows = useQuery({
    queryKey,
    queryFn: () => {
      const params = new URLSearchParams();
      if (courseId !== "all") params.set("courseId", courseId);
      if (userId !== "all") params.set("userId", userId);
      if (status !== "all") params.set("status", status);
      if (due !== "all") params.set("due", due);
      const qs = params.toString();
      return api<{ rows: TrainingLearnerRow[] }>(`/api/training/dashboard/rows${qs ? `?${qs}` : ""}`);
    },
  });

  const drawer = useQuery({
    queryKey: ["training-dashboard", "drawer", drawerRow?.courseId, drawerRow?.userId],
    queryFn: () =>
      api<{
        enrollment: { status: string; progressPct: number; dueDate: string; totalTimeSeconds: number };
        moduleProgress: { title: string; pct: number; lessonCompleted: number; lessonTotal: number }[];
        quizAttempts: { id: string; score: number | null; passed: boolean; createdAt: string; title: string }[];
      }>(
        `/api/training/dashboard/drawer?courseId=${drawerRow!.courseId}&userId=${drawerRow!.userId}`,
      ),
    enabled: Boolean(drawerRow),
  });

  const reminder = useMutation({
    mutationFn: () =>
      api("/api/training/dashboard/reminder", {
        method: "POST",
        body: JSON.stringify({ userId: drawerRow!.userId, courseId: drawerRow!.courseId }),
      }),
    onSuccess: () => toast.success("Reminder sent"),
  });

  const tiles = summary.data;

  return (
    <div className="mx-auto max-w-[1400px] space-y-6 p-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Training dashboard</h1>
        <p className="text-sm text-muted-foreground">Learner progress across assigned courses.</p>
      </header>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        <Tile label="Learners assigned" value={tiles?.assigned ?? "—"} />
        <Tile label="In progress" value={tiles?.inProgress ?? "—"} />
        <Tile label="Completed" value={tiles?.completed ?? "—"} />
        <Tile label="Overdue" value={tiles?.overdue ?? "—"} />
        <Tile label="Avg quiz score" value={tiles?.avgQuizScore != null ? `${tiles.avgQuizScore}%` : "—"} />
        <Tile label="Avg completion %" value={tiles?.avgCompletionPct != null ? `${tiles.avgCompletionPct}%` : "—"} />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <FilterSelect label="Course" value={courseId} onChange={setCourseId} options={filters.data?.courses || []} allLabel="All courses" />
        <FilterSelect label="Agent" value={userId} onChange={setUserId} options={filters.data?.agents || []} allLabel="All agents" />
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="h-9 w-[140px]">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            <SelectItem value="not_started">Not started</SelectItem>
            <SelectItem value="in_progress">In progress</SelectItem>
            <SelectItem value="completed">Completed</SelectItem>
            <SelectItem value="overdue">Overdue</SelectItem>
          </SelectContent>
        </Select>
        <Select value={due} onValueChange={setDue}>
          <SelectTrigger className="h-9 w-[160px]">
            <SelectValue placeholder="Due" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Any due date</SelectItem>
            <SelectItem value="this_week">Due this week</SelectItem>
            <SelectItem value="overdue">Overdue</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="overflow-x-auto rounded-xl border">
        <TrainingLearnersTable rows={rows.data?.rows || []} onRowClick={setDrawerRow} />
      </div>

      <Sheet open={Boolean(drawerRow)} onOpenChange={(open) => !open && setDrawerRow(null)}>
        <SheetContent className="w-full sm:max-w-md">
          <SheetHeader>
            <SheetTitle>{drawerRow?.learnerName}</SheetTitle>
            <p className="text-sm text-muted-foreground">{drawerRow?.courseTitle}</p>
          </SheetHeader>
          {drawer.data ? (
            <div className="mt-4 space-y-4 text-sm">
              <div className="flex items-center justify-between">
                <TrainingEnrollmentStatusChip status={drawer.data.enrollment.status} />
                <span className="text-muted-foreground">Due {formatCalendarDate(drawer.data.enrollment.dueDate)}</span>
              </div>
              <TrainingProgressBar pct={drawer.data.enrollment.progressPct} />
              <p className="text-xs text-muted-foreground">
                Time spent: {Math.round(drawer.data.enrollment.totalTimeSeconds / 60)} min
              </p>
              <div>
                <p className="mb-2 font-medium">Modules</p>
                <ul className="space-y-2">
                  {drawer.data.moduleProgress.map((m) => (
                    <li key={m.title}>
                      <div className="flex justify-between text-xs">
                        <span className="truncate pr-2">{m.title}</span>
                        <span>
                          {m.lessonCompleted}/{m.lessonTotal}
                        </span>
                      </div>
                      <TrainingProgressBar pct={m.pct} className="mt-1 h-1" />
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="mb-2 font-medium">Quiz attempts</p>
                <ul className="max-h-40 space-y-1 overflow-y-auto text-xs text-muted-foreground">
                  {drawer.data.quizAttempts.map((a) => (
                    <li key={a.id}>
                      {a.title} · {a.score ?? "—"}% · {a.passed ? "Pass" : "Fail"}
                    </li>
                  ))}
                </ul>
              </div>
              <Button
                className="w-full"
                disabled={reminder.isPending}
                onClick={() => reminder.mutate()}
              >
                Send reminder
              </Button>
            </div>
          ) : null}
        </SheetContent>
      </Sheet>
    </div>
  );
}

function Tile({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-xl border px-3 py-2">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-lg font-semibold tabular-nums">{value}</p>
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
          <SelectItem key={o.id} value={o.id}>
            {o.title || o.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
