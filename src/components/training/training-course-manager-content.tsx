import { useEffect, useState } from "react";
import { ChevronDown, ChevronUp, GripVertical } from "lucide-react";
import { Link } from "react-router-dom";
import { HubIconButton } from "@/components/design/hub-icon-button";
import { Button } from "@/components/ui/button";
export type ContentOutline = {
  id: string;
  title: string;
  progressionMode: string;
  sections: { id: string; title: string; lessons: { id: string; title: string }[] }[];
}[];

type DragKind = { kind: "modules" | "sections" | "lessons"; parentId?: string; id: string };

export function TrainingCourseManagerContent({
  courseId,
  outline,
  onSaveOrder,
  saving,
}: {
  courseId: string;
  outline: ContentOutline;
  onSaveOrder: (draft: ContentOutline) => Promise<void>;
  saving?: boolean;
}) {
  const [draft, setDraft] = useState(outline);
  const [dirty, setDirty] = useState(false);
  const [drag, setDrag] = useState<DragKind | null>(null);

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

  return (
    <div className="relative space-y-4 pb-16">
      {draft.map((mod, mi) => (
        <div
          key={mod.id}
          className="group rounded-xl border border-border bg-card"
          onDragOver={(e) => e.preventDefault()}
          onDrop={() => onDrop({ kind: "modules", id: mod.id }, mod.id)}
        >
          <div className="flex items-center gap-2 border-b border-border/60 px-3 py-2">
            <span
              draggable
              onDragStart={() => setDrag({ kind: "modules", id: mod.id })}
              className="cursor-grab text-muted-foreground opacity-0 group-hover:opacity-100 focus:opacity-100"
              title="Drag module"
            >
              <GripVertical className="size-4" />
            </span>
            <p className="min-w-0 flex-1 font-semibold">{mod.title}</p>
            <span className="text-xs text-muted-foreground">{mod.progressionMode}</span>
            <HubIconButton label="Move module up" variant="ghost" className="h-8 w-8" onClick={() => moveModule(mi, -1)}>
              <ChevronUp className="size-4" />
            </HubIconButton>
            <HubIconButton label="Move module down" variant="ghost" className="h-8 w-8" onClick={() => moveModule(mi, 1)}>
              <ChevronDown className="size-4" />
            </HubIconButton>
          </div>
          {mod.sections.map((sec, si) => (
            <div
              key={sec.id}
              className="group/section border-t border-border/40 px-3 py-2"
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => onDrop({ kind: "sections", parentId: mod.id, id: sec.id }, sec.id)}
            >
              <div className="mb-2 flex items-center gap-2">
                <span
                  draggable
                  onDragStart={() => setDrag({ kind: "sections", parentId: mod.id, id: sec.id })}
                  className="cursor-grab text-muted-foreground opacity-0 group-hover/section:opacity-100"
                >
                  <GripVertical className="size-4" />
                </span>
                <p className="text-sm font-medium">{sec.title}</p>
                <div className="ml-auto flex gap-1">
                  <HubIconButton label="Move section up" variant="ghost" className="h-7 w-7" onClick={() => moveSection(mod.id, si, -1)}>
                    <ChevronUp className="h-3 w-3" />
                  </HubIconButton>
                  <HubIconButton label="Move section down" variant="ghost" className="h-7 w-7" onClick={() => moveSection(mod.id, si, 1)}>
                    <ChevronDown className="h-3 w-3" />
                  </HubIconButton>
                </div>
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
                      draggable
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
                    <HubIconButton label="Move lesson up" variant="ghost" className="h-7 w-7" onClick={() => moveLesson(mod.id, sec.id, li, -1)}>
                      <ChevronUp className="h-3 w-3" />
                    </HubIconButton>
                    <HubIconButton label="Move lesson down" variant="ghost" className="h-7 w-7" onClick={() => moveLesson(mod.id, sec.id, li, 1)}>
                      <ChevronDown className="h-3 w-3" />
                    </HubIconButton>
                  </li>
                ))}
              </ul>
            </div>
          ))}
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
    </div>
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