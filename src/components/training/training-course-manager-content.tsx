import { useEffect, useState } from "react";
import { ChevronDown, ChevronRight, ChevronUp, GripVertical, MoreHorizontal } from "lucide-react";
import { Link } from "react-router-dom";
import { HubIconButton } from "@/components/design/hub-icon-button";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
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
import { formatWhen } from "@/lib/format";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

export type ModuleImportMeta = {
  packageId: string;
  sourceFilename: string;
  importedAt: string;
  packageGeneratedAt: string;
  importHistory: { importedAt: string; sourceFilename: string; packageId: string; packageGeneratedAt: string }[];
};

export type ContentOutline = {
  id: string;
  title: string;
  externalId?: string;
  progressionMode: string;
  isPublished?: boolean;
  importMeta?: ModuleImportMeta | null;
  stats?: { lessonCount: number; quizCount: number };
  sections: { id: string; title: string; lessons: { id: string; title: string }[] }[];
}[];

type DragKind = { kind: "modules" | "sections" | "lessons"; parentId?: string; id: string };

type DeletePreview = {
  title: string;
  lessonCount: number;
  quizCount: number;
  learnersWithProgress: number;
};

export function TrainingCourseManagerContent({
  courseId,
  outline,
  onSaveOrder,
  saving,
  readOnly,
  onRename,
  onProgression,
  onPublish,
  onDelete,
  onReplaceImport,
  onFetchDeletePreview,
}: {
  courseId: string;
  outline: ContentOutline;
  onSaveOrder: (draft: ContentOutline) => Promise<void>;
  saving?: boolean;
  readOnly?: boolean;
  onRename: (kind: "module" | "section" | "lesson", id: string, title: string) => Promise<void>;
  onProgression: (moduleId: string, mode: "inherit" | "locked" | "free") => Promise<void>;
  onPublish: (moduleId: string, isPublished: boolean) => Promise<void>;
  onDelete: (kind: "module" | "section" | "lesson", id: string, confirmTitle: string) => Promise<void>;
  onReplaceImport: (moduleId: string) => void;
  onFetchDeletePreview: (kind: "module" | "section" | "lesson", id: string) => Promise<DeletePreview>;
}) {
  const [draft, setDraft] = useState(outline);
  const [dirty, setDirty] = useState(false);
  const [drag, setDrag] = useState<DragKind | null>(null);
  const [renameState, setRenameState] = useState<{ kind: "module" | "section" | "lesson"; id: string; title: string } | null>(
    null,
  );
  const [expandedModules, setExpandedModules] = useState<Record<string, boolean>>({});

  const [deleteState, setDeleteState] = useState<{
    kind: "module" | "section" | "lesson";
    id: string;
    preview: DeletePreview | null;
    confirm: string;
  } | null>(null);

  useEffect(() => {
    setDraft(outline);
    setDirty(false);
  }, [outline]);

  function moveModule(index: number, dir: -1 | 1) {
    const j = index + dir;
    if (j < 0 || j >= draft.length) return;
    const next = [...draft];
    [next[index], next[j]] = [next[j]!, next[index]!];
    setDraft(next);
    setDirty(true);
  }

  function moveSection(modId: string, index: number, dir: -1 | 1) {
    setDraft((prev) =>
      prev.map((mod) => {
        if (mod.id !== modId) return mod;
        const j = index + dir;
        if (j < 0 || j >= mod.sections.length) return mod;
        const sections = [...mod.sections];
        [sections[index], sections[j]] = [sections[j]!, sections[index]!];
        return { ...mod, sections };
      }),
    );
    setDirty(true);
  }

  function moveLesson(modId: string, secId: string, index: number, dir: -1 | 1) {
    setDraft((prev) =>
      prev.map((mod) => {
        if (mod.id !== modId) return mod;
        return {
          ...mod,
          sections: mod.sections.map((sec) => {
            if (sec.id !== secId) return sec;
            const j = index + dir;
            if (j < 0 || j >= sec.lessons.length) return sec;
            const lessons = [...sec.lessons];
            [lessons[index], lessons[j]] = [lessons[j]!, lessons[index]!];
            return { ...sec, lessons };
          }),
        };
      }),
    );
    setDirty(true);
  }

  function onDrop(target: DragKind, beforeId: string) {
    if (!drag || drag.kind !== target.kind) return;
    if (drag.id === beforeId) return;
    if (drag.kind === "modules") {
      const ids = draft.map((m) => m.id);
      const from = ids.indexOf(drag.id);
      const to = ids.indexOf(beforeId);
      if (from < 0 || to < 0) return;
      const next = [...draft];
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item!);
      setDraft(next);
      setDirty(true);
    }
    if (drag.kind === "sections" && drag.parentId === target.parentId) {
      setDraft((prev) =>
        prev.map((mod) => {
          if (mod.id !== drag.parentId) return mod;
          const ids = mod.sections.map((s) => s.id);
          const from = ids.indexOf(drag.id);
          const to = ids.indexOf(beforeId);
          if (from < 0 || to < 0) return mod;
          const sections = [...mod.sections];
          const [item] = sections.splice(from, 1);
          sections.splice(to, 0, item!);
          return { ...mod, sections };
        }),
      );
      setDirty(true);
    }
    if (drag.kind === "lessons" && drag.parentId === target.parentId) {
      const secId = target.parentId!;
      setDraft((prev) =>
        prev.map((mod) => ({
          ...mod,
          sections: mod.sections.map((sec) => {
            if (sec.id !== secId) return sec;
            const ids = sec.lessons.map((l) => l.id);
            const from = ids.indexOf(drag.id);
            const to = ids.indexOf(beforeId);
            if (from < 0 || to < 0) return sec;
            const lessons = [...sec.lessons];
            const [item] = lessons.splice(from, 1);
            lessons.splice(to, 0, item!);
            return { ...sec, lessons };
          }),
        })),
      );
      setDirty(true);
    }
    setDrag(null);
  }

  async function openDelete(kind: "module" | "section" | "lesson", id: string) {
    const preview = await onFetchDeletePreview(kind, id);
    setDeleteState({ kind, id, preview, confirm: "" });
  }

  return (
    <div className="relative space-y-4 pb-16">
      {draft.map((mod, mi) => (
        <div
          key={mod.id}
          className="group rounded-xl border border-border bg-card"
          onDragOver={(e) => e.preventDefault()}
          onDrop={() => onDrop({ kind: "modules", id: mod.id }, mod.id)}
        >
          <div className="border-b border-border/60 px-3 py-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md hover:bg-muted"
                aria-expanded={expandedModules[mod.id] === true}
                onClick={() => setExpandedModules((prev) => ({ ...prev, [mod.id]: !prev[mod.id] }))}
              >
                {expandedModules[mod.id] === true ?
                  <ChevronDown className="size-4" />
                : <ChevronRight className="size-4" />}
              </button>
              <span
                draggable={!readOnly}
                onDragStart={() => setDrag({ kind: "modules", id: mod.id })}
                className="cursor-grab text-muted-foreground opacity-0 group-hover:opacity-100 focus:opacity-100"
                title="Drag module"
              >
                <GripVertical className="size-4" />
              </span>
              <button
                type="button"
                className="min-w-0 flex-1 text-left"
                onClick={() => setExpandedModules((prev) => ({ ...prev, [mod.id]: !prev[mod.id] }))}
              >
                <p className="flex flex-wrap items-center gap-2 font-semibold">
                  {mod.title}
                  {mod.isPublished === false ? (
                    <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:text-amber-200">
                      Draft
                    </span>
                  ) : null}
                </p>
                <ModuleImportLine meta={mod.importMeta} stats={mod.stats} />
              </button>
              {!readOnly ? (
                <ModuleActions
                  isPublished={mod.isPublished !== false}
                  progressionMode={mod.progressionMode}
                  canMoveUp={mi > 0}
                  canMoveDown={mi < draft.length - 1}
                  onMoveUp={() => moveModule(mi, -1)}
                  onMoveDown={() => moveModule(mi, 1)}
                  onRename={() => setRenameState({ kind: "module", id: mod.id, title: mod.title })}
                  onReplace={() => onReplaceImport(mod.id)}
                  onDownloadPackage={
                    mod.importMeta ?
                      () =>
                        void api<{ downloadUrl: string }>(
                          `/api/training/manage/courses/${courseId}/modules/${mod.id}/import-package`,
                        ).then((r) => {
                          window.open(r.downloadUrl, "_blank", "noopener");
                        })
                    : undefined
                  }
                  onProgression={(mode) => void onProgression(mod.id, mode)}
                  onPublish={(pub) => void onPublish(mod.id, pub)}
                  onDelete={() => void openDelete("module", mod.id)}
                />
              ) : null}
            </div>
          </div>
          {expandedModules[mod.id] === true ?
            mod.sections.map((sec, si) => (
            <div
              key={sec.id}
              className="group/section border-t border-border/40 px-3 py-2"
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => onDrop({ kind: "sections", parentId: mod.id, id: sec.id }, sec.id)}
            >
              <div className="mb-2 flex items-center gap-2">
                <span
                  draggable={!readOnly}
                  onDragStart={() => setDrag({ kind: "sections", parentId: mod.id, id: sec.id })}
                  className="cursor-grab text-muted-foreground opacity-0 group-hover/section:opacity-100"
                >
                  <GripVertical className="size-4" />
                </span>
                <p className="text-sm font-medium">{sec.title}</p>
                {!readOnly ? (
                  <SectionLessonMenu
                    canMoveUp={si > 0}
                    canMoveDown={si < mod.sections.length - 1}
                    onMoveUp={() => moveSection(mod.id, si, -1)}
                    onMoveDown={() => moveSection(mod.id, si, 1)}
                    onRename={() => setRenameState({ kind: "section", id: sec.id, title: sec.title })}
                    onDelete={() => void openDelete("section", sec.id)}
                  />
                ) : null}
              </div>
              <ul className="space-y-1 pl-6">
                {sec.lessons.map((les, li) => (
                  <li
                    key={les.id}
                    className="group/lesson flex items-center gap-2 rounded-md py-1 hover:bg-muted/30"
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => onDrop({ kind: "lessons", parentId: sec.id, id: les.id }, les.id)}
                  >
                    <span
                      draggable={!readOnly}
                      onDragStart={() => setDrag({ kind: "lessons", parentId: sec.id, id: les.id })}
                      className="cursor-grab text-muted-foreground opacity-0 group-hover/lesson:opacity-100"
                    >
                      <GripVertical className="size-4" />
                    </span>
                    <Link
                      className="min-w-0 flex-1 truncate text-sm text-primary hover:underline"
                      to={`/training/courses/${courseId}/lessons/${les.id}`}
                    >
                      {les.title}
                    </Link>
                    {!readOnly ? (
                      <div className="flex items-center gap-1 opacity-0 transition-opacity group-hover/lesson:opacity-100">
                        <HubIconButton
                          label="Move lesson up"
                          variant="ghost"
                          className="h-7 w-7"
                          onClick={() => moveLesson(mod.id, sec.id, li, -1)}
                          disabled={li === 0}
                        >
                          <ChevronUp className="h-3 w-3" />
                        </HubIconButton>
                        <HubIconButton
                          label="Move lesson down"
                          variant="ghost"
                          className="h-7 w-7"
                          onClick={() => moveLesson(mod.id, sec.id, li, 1)}
                          disabled={li >= sec.lessons.length - 1}
                        >
                          <ChevronDown className="h-3 w-3" />
                        </HubIconButton>
                        <SectionLessonMenu
                          compact
                          onRename={() => setRenameState({ kind: "lesson", id: les.id, title: les.title })}
                          onDelete={() => void openDelete("lesson", les.id)}
                        />
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          ))
          : null}
        </div>
      ))}

      {dirty ? (
        <div className="sticky bottom-4 z-30 flex items-center justify-between rounded-xl border border-border bg-background/95 px-4 py-3 shadow-lg backdrop-blur">
          <p className="text-sm text-muted-foreground">Order changed — save to write a version entry.</p>
          <SaveOrderButtons
            saving={saving}
            onDiscard={() => {
              setDraft(outline);
              setDirty(false);
            }}
            onSave={async () => {
              await onSaveOrder(draft);
              setDirty(false);
            }}
          />
        </div>
      ) : null}

      <Dialog open={Boolean(renameState)} onOpenChange={(open) => !open && setRenameState(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rename</DialogTitle>
          </DialogHeader>
          <Input
            value={renameState?.title || ""}
            onChange={(e) => renameState && setRenameState({ ...renameState, title: e.target.value })}
          />
          <DialogFooter>
            <Button
              onClick={() => {
                if (!renameState) return;
                void onRename(renameState.kind, renameState.id, renameState.title).then(() => setRenameState(null));
              }}
            >
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(deleteState)} onOpenChange={(open) => !open && setDeleteState(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete {deleteState?.kind}</DialogTitle>
            <DialogDescription>
              {deleteState?.preview ? (
                <>
                  <span className="block font-medium text-foreground">{deleteState.preview.title}</span>
                  <span className="mt-1 block">
                    {deleteState.preview.lessonCount} lessons, {deleteState.preview.quizCount} quizzes,{" "}
                    {deleteState.preview.learnersWithProgress} learners have progress. Type the name to confirm.
                  </span>
                </>
              ) : (
                "Loading…"
              )}
            </DialogDescription>
          </DialogHeader>
          <Input
            value={deleteState?.confirm || ""}
            onChange={(e) => deleteState && setDeleteState({ ...deleteState, confirm: e.target.value })}
            placeholder={deleteState?.preview?.title}
          />
          <DialogFooter>
            <Button
              variant="destructive"
              disabled={!deleteState?.preview || deleteState.confirm.trim() !== deleteState.preview.title.trim()}
              onClick={() => {
                if (!deleteState?.preview) return;
                void onDelete(deleteState.kind, deleteState.id, deleteState.confirm).then(() => setDeleteState(null));
              }}
            >
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ModuleImportLine({
  meta,
  stats,
}: {
  meta?: ModuleImportMeta | null;
  stats?: { lessonCount: number; quizCount: number };
}) {
  if (!meta?.importedAt && !meta?.sourceFilename) return null;
  const imported = meta.importedAt ? formatWhen(meta.importedAt) : "—";
  const generated = meta.packageGeneratedAt ? formatWhen(meta.packageGeneratedAt) : "—";
  const file = meta.sourceFilename || meta.packageId || "package";
  const lessons = stats?.lessonCount ?? 0;
  const quizzes = stats?.quizCount ?? 0;
  const quizLabel = quizzes === 1 ? "1 quiz" : `${quizzes} quizzes`;
  const line = `Imported ${imported} · ${file} · package generated ${generated} · ${lessons} lessons · ${quizLabel}`;
  const tooltip = (meta.importHistory || [])
    .slice(0, 3)
    .map((h) => `${formatWhen(h.importedAt)} · ${h.sourceFilename || h.packageId}`)
    .join("\n");
  return (
    <p className="truncate text-xs text-muted-foreground" title={tooltip || undefined}>
      {line}
    </p>
  );
}

function progressionLabel(mode: string) {
  if (mode === "locked") return "Locked";
  if (mode === "free") return "Unlocked";
  return "Inherit course default";
}

function ModuleActions({
  isPublished,
  progressionMode,
  canMoveUp,
  canMoveDown,
  onMoveUp,
  onMoveDown,
  onRename,
  onReplace,
  onDownloadPackage,
  onProgression,
  onPublish,
  onDelete,
}: {
  isPublished: boolean;
  progressionMode: string;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onRename: () => void;
  onReplace: () => void;
  onDownloadPackage?: () => void;
  onProgression: (mode: "inherit" | "locked" | "free") => void;
  onPublish: (isPublished: boolean) => void;
  onDelete: () => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="ghost" size="icon" className="h-8 w-8 shrink-0" aria-label="Module actions">
          <MoreHorizontal className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuItem onClick={onReplace}>Replace with new package…</DropdownMenuItem>
        {onDownloadPackage ?
          <DropdownMenuItem onClick={onDownloadPackage}>Download imported package</DropdownMenuItem>
        : null}
        <DropdownMenuItem onClick={onRename}>Rename</DropdownMenuItem>
        <DropdownMenuItem onClick={() => onPublish(!isPublished)}>
          {isPublished ? "Unpublish module" : "Publish module"}
        </DropdownMenuItem>
        <DropdownMenuItem disabled={!canMoveUp} onClick={onMoveUp}>
          Move up
        </DropdownMenuItem>
        <DropdownMenuItem disabled={!canMoveDown} onClick={onMoveDown}>
          Move down
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>Lock setting ({progressionLabel(progressionMode)})</DropdownMenuSubTrigger>
          <DropdownMenuSubContent>
            <DropdownMenuItem onClick={() => onProgression("inherit")}>Inherit course default</DropdownMenuItem>
            <DropdownMenuItem onClick={() => onProgression("locked")}>Locked</DropdownMenuItem>
            <DropdownMenuItem onClick={() => onProgression("free")}>Unlocked</DropdownMenuItem>
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        <DropdownMenuSeparator />
        <DropdownMenuItem className="text-red-600 focus:text-red-600" onClick={onDelete}>
          Delete module
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function SectionLessonMenu({
  canMoveUp,
  canMoveDown,
  onMoveUp,
  onMoveDown,
  onRename,
  onDelete,
  compact,
}: {
  canMoveUp?: boolean;
  canMoveDown?: boolean;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  onRename: () => void;
  onDelete: () => void;
  compact?: boolean;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className={cn("shrink-0", compact ? "h-7 w-7" : "ml-auto h-8 w-8")}
          aria-label="Actions"
        >
          <MoreHorizontal className={compact ? "h-3.5 w-3.5" : "size-4"} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {!compact ? (
          <>
            <DropdownMenuItem disabled={!canMoveUp} onClick={onMoveUp}>
              Move up
            </DropdownMenuItem>
            <DropdownMenuItem disabled={!canMoveDown} onClick={onMoveDown}>
              Move down
            </DropdownMenuItem>
            <DropdownMenuSeparator />
          </>
        ) : null}
        <DropdownMenuItem onClick={onRename}>Rename</DropdownMenuItem>
        <DropdownMenuItem className="text-red-600 focus:text-red-600" onClick={onDelete}>
          Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function SaveOrderButtons({
  saving,
  onDiscard,
  onSave,
}: {
  saving?: boolean;
  onDiscard: () => void;
  onSave: () => void;
}) {
  return (
    <div className="flex gap-2">
      <Button type="button" variant="outline" size="sm" onClick={onDiscard} disabled={saving}>
        Discard
      </Button>
      <Button type="button" size="sm" onClick={() => void onSave()} disabled={saving}>
        Save order
      </Button>
    </div>
  );
}