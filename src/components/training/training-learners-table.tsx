import { useMemo, useState } from "react";
import { TrainingPaceChip } from "@/components/training/training-pace-chip";
import { TrainingModuleProgressBar, type ModuleSegment } from "@/components/training/training-module-progress-bar";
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
  moduleSegments?: (ModuleSegment | { title: string; pct: number })[];
  currentLabel: string;
  quizAvg: number | null;
  quizFailHints?: number;
  lastActiveAt: string;
  dueDate: string;
  status: string;
  pace?: string;
  assignmentType?: string;
  certificationState?: string | null;
  totalTimeSeconds?: number;
};

type SortKey = "learnerName" | "courseTitle" | "progressPct" | "quizAvg" | "lastActiveAt" | "dueDate";

export function TrainingLearnersTable({
  rows,
  showCourseColumn = true,
  onRowClick,
}: {
  rows: TrainingLearnerRow[];
  showCourseColumn?: boolean;
  onRowClick?: (row: TrainingLearnerRow) => void;
}) {
  const [sortKey, setSortKey] = useState<SortKey>("learnerName");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  const sorted = useMemo(() => {
    const copy = [...rows];
    copy.sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      if (sortKey === "lastActiveAt" || sortKey === "dueDate") {
        const at = av ? new Date(String(av)).getTime() : 0;
        const bt = bv ? new Date(String(bv)).getTime() : 0;
        return sortDir === "asc" ? at - bt : bt - at;
      }
      if (typeof av === "number" && typeof bv === "number") return sortDir === "asc" ? av - bv : bv - av;
      return sortDir === "asc"
        ? String(av || "").localeCompare(String(bv || ""))
        : String(bv || "").localeCompare(String(av || ""));
    });
    return copy;
  }, [rows, sortKey, sortDir]);

  function head(label: string, key?: SortKey) {
    if (!key) return <th className="whitespace-nowrap py-2 pr-2 font-medium">{label}</th>;
    const active = sortKey === key;
    return (
      <th className="whitespace-nowrap py-2 pr-2 font-medium">
        <button
          type="button"
          className={cn("hover:text-foreground", active && "text-foreground")}
          onClick={() => {
            if (sortKey === key) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
            else {
              setSortKey(key);
              setSortDir("asc");
            }
          }}
        >
          {label}
          {active ? (sortDir === "asc" ? " ↑" : " ↓") : ""}
        </button>
      </th>
    );
  }

  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="border-b text-left text-xs text-muted-foreground">
          {head("Learner", "learnerName")}
          {showCourseColumn ? head("Course", "courseTitle") : null}
          {head("Progress", "progressPct")}
          <th className="whitespace-nowrap py-2 pr-2 font-medium">Current lesson</th>
          <th className="whitespace-nowrap py-2 pr-2 font-medium">Pace</th>
          {head("Quiz avg", "quizAvg")}
          <th className="whitespace-nowrap py-2 pr-2 font-medium">Time spent</th>
          {head("Last active", "lastActiveAt")}
          {head("Due", "dueDate")}
          <th className="whitespace-nowrap py-2 font-medium">Certified</th>
        </tr>
      </thead>
      <tbody>
        {sorted.map((row) => {
          const overdue = row.pace === "overdue" || row.status === "overdue";
          return (
            <tr
              key={row.enrollmentId}
              className={cn("border-b border-border/40", onRowClick && "cursor-pointer hover:bg-muted/40")}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
            >
              <td className="max-w-[9rem] truncate whitespace-nowrap py-2.5 pr-2 font-medium">{row.learnerName}</td>
              {showCourseColumn ? (
                <td className="max-w-[10rem] truncate whitespace-nowrap py-2.5 pr-2 text-muted-foreground">{row.courseTitle}</td>
              ) : null}
              <td className="min-w-[10rem] py-2.5 pr-2">
                <div className="flex items-center gap-2 whitespace-nowrap">
                  <TrainingModuleProgressBar segments={row.moduleSegments || []} />
                  <span className="text-xs tabular-nums">{row.progressPct}%</span>
                </div>
              </td>
              <td className="max-w-[12rem] truncate whitespace-nowrap py-2.5 pr-2 text-muted-foreground">{row.currentLabel}</td>
              <td className="py-2.5 pr-2">{row.pace ? <TrainingPaceChip pace={row.pace} /> : null}</td>
              <td className="whitespace-nowrap py-2.5 pr-2 text-right tabular-nums">
                {row.quizAvg != null ? `${row.quizAvg}%` : "—"}
                {row.quizFailHints && row.quizFailHints >= 2 ? (
                  <span className="ml-1 text-[11px] text-red-600">{row.quizFailHints} fails</span>
                ) : null}
              </td>
              <td className="whitespace-nowrap py-2.5 pr-2 text-right tabular-nums text-muted-foreground">
                {row.totalTimeSeconds != null ? `${Math.round(row.totalTimeSeconds / 60)}m` : "—"}
              </td>
              <td className="whitespace-nowrap py-2.5 pr-2 text-muted-foreground">{formatRelativeActive(row.lastActiveAt)}</td>
              <td className={cn("whitespace-nowrap py-2.5 pr-2 tabular-nums", overdue && "font-medium text-red-600")}>
                {formatCalendarDate(row.dueDate || null)}
              </td>
              <td className="whitespace-nowrap py-2.5 text-center">{row.certificationState === "certified" ? "✓" : "—"}</td>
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