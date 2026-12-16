import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { MoreHorizontal } from "lucide-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";

type CourseAdminTarget = {
  id: string;
  title: string;
  isPublished: boolean;
  isHiddenFromLibrary: boolean;
  isArchived: boolean;
};

export function TrainingCourseAdminMenu({
  course,
  size = "icon",
}: {
  course: CourseAdminTarget;
  size?: "icon" | "sm";
}) {
  const qc = useQueryClient();
  const nav = useNavigate();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState("");

  const action = useMutation({
    mutationFn: (name: string) =>
      api(`/api/training/manage/courses/${course.id}/actions/${name}`, { method: "POST" }),
    onSuccess: () => {
      toast.success("Updated");
      void qc.invalidateQueries({ queryKey: ["training-manage"] });
      void qc.invalidateQueries({ queryKey: ["training"] });
    },
  });

  const permanentDelete = useMutation({
    mutationFn: () =>
      api(`/api/training/manage/courses/${course.id}/delete-permanent`, {
        method: "POST",
        body: JSON.stringify({ confirmTitle: deleteConfirm }),
      }),
    onSuccess: () => {
      toast.success("Course deleted");
      setDeleteOpen(false);
      void qc.invalidateQueries({ queryKey: ["training"] });
      nav("/training/manage");
    },
  });

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            size={size === "icon" ? "icon" : "sm"}
            variant="ghost"
            className={size === "icon" ? "h-8 w-8" : "h-8 px-2"}
            aria-label="Course actions"
            onClick={(e) => e.preventDefault()}
          >
            <MoreHorizontal className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
          <DropdownMenuItem asChild>
            <Link to={`/training/manage/${course.id}`}>Edit course</Link>
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => action.mutate(course.isPublished ? "unpublish" : "publish")}>
            {course.isPublished ? "Unpublish" : "Publish"}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => action.mutate(course.isHiddenFromLibrary ? "show" : "hide")}>
            {course.isHiddenFromLibrary ? "Show in library" : "Hide from library"}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => action.mutate("duplicate")}>Duplicate</DropdownMenuItem>
          <DropdownMenuItem onClick={() => action.mutate(course.isArchived ? "unarchive" : "archive")}>
            {course.isArchived ? "Restore" : "Archive"}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            className="text-destructive focus:text-destructive"
            onClick={() => {
              setDeleteConfirm("");
              setDeleteOpen(true);
            }}
          >
            Delete…
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete course permanently?</DialogTitle>
            <DialogDescription>
              Type <strong>{course.title}</strong> to confirm.
            </DialogDescription>
          </DialogHeader>
          <Input value={deleteConfirm} onChange={(e) => setDeleteConfirm(e.target.value)} placeholder="Course title" />
          <DialogFooter>
            <Button
              variant="destructive"
              disabled={deleteConfirm !== course.title || permanentDelete.isPending}
              onClick={() => permanentDelete.mutate()}
            >
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}