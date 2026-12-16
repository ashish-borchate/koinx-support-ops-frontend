import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { MoreHorizontal } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/design/page-header";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { api } from "@/lib/api";

type ManageCourse = {
  id: string;
  title: string;
  isPublished: boolean;
  isHiddenFromLibrary: boolean;
  isArchived: boolean;
  externalId: string;
};

export function TrainingManageListPage() {
  const qc = useQueryClient();
  const [filter, setFilter] = useState<"active" | "draft" | "published" | "hidden" | "archived">("active");
  const { data } = useQuery({
    queryKey: ["training-manage", "courses", filter],
    queryFn: () => api<{ courses: ManageCourse[] }>(`/api/training/manage/courses?filter=${filter}`),
  });

  const action = useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) =>
      api(`/api/training/manage/courses/${id}/actions/${name}`, { method: "POST" }),
    onSuccess: () => {
      toast.success("Updated");
      void qc.invalidateQueries({ queryKey: ["training-manage"] });
      void qc.invalidateQueries({ queryKey: ["training"] });
    },
  });

  const filters: Array<{ id: typeof filter; label: string }> = [
    { id: "active", label: "Active" },
    { id: "draft", label: "Drafts" },
    { id: "published", label: "Published" },
    { id: "hidden", label: "Hidden" },
    { id: "archived", label: "Archived" },
  ];

  return (
    <div className="mx-auto max-w-3xl space-y-4 p-6">
      <PageHeader title="Course Manager" description="Publish, import, and configure training courses." />
      <div className="flex flex-wrap gap-2">
        {filters.map((f) => (
          <Button key={f.id} size="sm" variant={filter === f.id ? "default" : "outline"} onClick={() => setFilter(f.id)}>
            {f.label}
          </Button>
        ))}
      </div>
      {(data?.courses || []).map((c) => (
        <div key={c.id} className="flex items-center gap-2 rounded-xl border p-4">
          <Link to={`/training/manage/${c.id}`} className="min-w-0 flex-1 font-medium hover:underline">
            {c.title}
            <span className="ml-2 text-xs font-normal text-muted-foreground">#{c.id.slice(-6)}</span>
          </Link>
          {!c.isPublished ? (
            <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-xs text-amber-900">Draft</span>
          ) : null}
          {c.isHiddenFromLibrary ? <span className="text-xs text-muted-foreground">Hidden</span> : null}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="icon" variant="ghost">
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => action.mutate({ id: c.id, name: c.isPublished ? "unpublish" : "publish" })}>
                {c.isPublished ? "Unpublish" : "Publish"}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => action.mutate({ id: c.id, name: c.isHiddenFromLibrary ? "show" : "hide" })}>
                {c.isHiddenFromLibrary ? "Show in library" : "Hide from library"}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => action.mutate({ id: c.id, name: c.isArchived ? "unarchive" : "archive" })}>
                {c.isArchived ? "Restore" : "Archive"}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => action.mutate({ id: c.id, name: "duplicate" })}>Duplicate</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link to={`/training/manage/${c.id}`}>Open Course Manager</Link>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      ))}
    </div>
  );
}
