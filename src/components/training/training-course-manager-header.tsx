import { Link } from "react-router-dom";
import { Copy, MoreHorizontal } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { TrainingCourseStatusChip, trainingCourseStatus } from "@/components/training/training-course-status-chip";

type ManagerCourse = {
  id: string;
  title: string;
  isPublished: boolean;
  isHiddenFromLibrary: boolean;
  isArchived: boolean;
  externalId: string;
};

export function TrainingCourseManagerHeader({
  course,
  onAction,
  onDelete,
}: {
  course: ManagerCourse;
  onAction: (name: string) => void;
  onDelete: () => void;
}) {
  const status = trainingCourseStatus(course);
  const slug = course.externalId || "—";
  const shortId = course.id.length > 8 ? `${course.id.slice(0, 4)}…${course.id.slice(-4)}` : course.id;

  function copyId() {
    void navigator.clipboard.writeText(course.id);
    toast.success("Copied course ID");
  }

  return (
    <header className="space-y-3">
      <Link to="/training/manage" className="inline-flex text-sm text-muted-foreground hover:text-primary">
        ← All courses
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">{course.title}</h1>
          <TrainingCourseStatusChip status={status} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline" size="sm" className="h-9">
            <Link to={`/training/import?courseId=${course.id}`}>Import package</Link>
          </Button>
          <Button asChild variant="secondary" size="sm" className="h-9">
            <Link to={`/training/courses/${course.id}/play`}>Preview as learner</Link>
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="icon" className="h-9 w-9" aria-label="More actions" title="More actions">
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => onAction(course.isPublished ? "unpublish" : "publish")}>
                {course.isPublished ? "Unpublish" : "Publish"}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => onAction(course.isHiddenFromLibrary ? "show" : "hide")}>
                {course.isHiddenFromLibrary ? "Show in library" : "Hide from library"}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => onAction("duplicate")}>Duplicate</DropdownMenuItem>
              <DropdownMenuItem onClick={() => onAction(course.isArchived ? "unarchive" : "archive")}>
                {course.isArchived ? "Restore" : "Archive"}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={onDelete}>
                Delete permanently…
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <span>
          ID {shortId} · {slug}
        </span>
        <Button type="button" variant="ghost" size="sm" className="h-7 px-2" onClick={copyId}>
          <Copy className="mr-1 size-3" />
          Copy
        </Button>
      </div>
    </header>
  );
}