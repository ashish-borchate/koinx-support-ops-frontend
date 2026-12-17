import { TrainingEnrollmentStatusChip } from "@/components/training/training-enrollment-status-chip";
import { TrainingProgressBar } from "@/components/training/training-progress-bar";
import { formatCalendarDate, formatWhen } from "@/lib/format";
import { cn } from "@/lib/utils";

export type TrainingLearnerRow = {
  enrollmentId: string;
  userId: string;
  learnerName: string;
  learnerEmail?: string;
  courseId: string;
  courseTitle: string;
  progressPct: number;
  currentLabel: string;
  quizAvg: number | null;
  lastActiveAt: string;
  dueDate: string;
  status: string;
};

export function TrainingLearnersTable({
  rows,
  showCourseColumn = true,
  onRowClick,
}: {
  rows: TrainingLearnerRow[];
  showCourseColumn?: boolean;
  onRowClick?: (row: TrainingLearnerRow) => void;
}) {
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="border-b text-left text-xs text-muted-foreground">
          <th className="py-2 pr-2 font-medium">Learner</th>
          {showCourseColumn ? <th className="py-2 pr-2 font-medium">Course</th> : null}
          <th className="py-2 pr-2 font-medium">Progress</th>
          <th className="py-2 pr-2 font-medium">Current</th>
          <th className="py-2 pr-2 font-medium">Quiz avg</th>
          <th className="py-2 pr-2 font-medium">Last active</th>
          <th className="py-2 pr-2 font-medium">Due</th>
          <th className="py-2 font-medium">Status</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => {
          const overdue = row.status === "overdue";
          return (
            <tr
              key={row.enrollmentId}
              className={cn("border-b border-border/40", onRowClick && "cursor-pointer hover:bg-muted/40")}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
            >
              <td className="py-2.5 pr-2">
                <div className="flex items-center gap-2">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                    {(row.learnerName || "?").slice(0, 1).toUpperCase()}
                  </span>
                  <span className="min-w-0 truncate font-medium">{row.learnerName}</span>
                </div>
              </td>
              {showCourseColumn ? (
                <td className="max-w-[12rem] truncate py-2.5 pr-2 text-muted-foreground">{row.courseTitle}</td>
              ) : null}
              <td className="min-w-[8rem] py-2.5 pr-2">
                <div className="flex items-center gap-2">
                  <TrainingProgressBar pct={row.progressPct} className="h-1.5 flex-1" />
                  <span className="text-xs tabular-nums">{row.progressPct}%</span>
                </div>
              </td>
              <td className="max-w-[14rem] truncate py-2.5 pr-2 text-muted-foreground">{row.currentLabel}</td>
              <td className="py-2.5 pr-2 tabular-nums">{row.quizAvg != null ? `${row.quizAvg}%` : "—"}</td>
              <td className="py-2.5 pr-2 text-muted-foreground">{formatRelativeActive(row.lastActiveAt)}</td>
              <td className={cn("py-2.5 pr-2", overdue && "font-medium text-red-600")}>
                {formatCalendarDate(row.dueDate || null)}
              </td>
              <td className="py-2.5">
                <TrainingEnrollmentStatusChip status={row.status} />
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function formatRelativeActive(iso: string) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const mins = Math.round((Date.now() - d.getTime()) / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 48) return `${hours}h ago`;
  return formatWhen(iso);
}