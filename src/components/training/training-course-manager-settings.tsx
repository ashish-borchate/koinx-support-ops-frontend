import { useEffect, useMemo, useState } from "react";
import { BookOpen, GraduationCap, Headphones, Layers, Shield, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ToggleSwitch } from "@/components/ui/toggle-switch";
import { cn } from "@/lib/utils";

const ROLE_OPTIONS = [
  { key: "agent", label: "Support Agent" },
  { key: "tech_agent", label: "Training Agent" },
  { key: "senior_agent", label: "Senior Agent" },
  { key: "supervisor", label: "Supervisor" },
  { key: "admin", label: "Admin" },
];

const COVER_SWATCHES = ["#0ea5e9", "#10b981", "#f59e0b", "#8b5cf6", "#ec4899", "#64748b"];

const COVER_ICONS = [
  { id: "graduation-cap", Icon: GraduationCap },
  { id: "book-open", Icon: BookOpen },
  { id: "layers", Icon: Layers },
  { id: "sparkles", Icon: Sparkles },
  { id: "shield", Icon: Shield },
  { id: "headphones", Icon: Headphones },
] as const;

type ManagerCourse = {
  id: string;
  title: string;
  description: string;
  coverColor: string;
  coverIcon: string;
  lockLessonsUntilPrevious: boolean;
  requireModuleQuizPass: boolean;
  moduleQuizPassMark: number;
  visibleRoleKeys: string[];
};

export function TrainingCourseManagerSettings({
  course,
  outline,
  onSave,
  saving,
}: {
  course: ManagerCourse;
  outline: { id: string; progressionMode: string }[];
  onSave: (body: Record<string, unknown>) => void;
  saving?: boolean;
}) {
  const [title, setTitle] = useState(course.title);
  const [description, setDescription] = useState(course.description);
  const [coverColor, setCoverColor] = useState(course.coverColor || "#0ea5e9");
  const [coverIcon, setCoverIcon] = useState(course.coverIcon || "graduation-cap");
  const [lockLessons, setLockLessons] = useState(course.lockLessonsUntilPrevious);
  const [requireQuiz, setRequireQuiz] = useState(course.requireModuleQuizPass);
  const [passMark, setPassMark] = useState(String(course.moduleQuizPassMark));
  const [roles, setRoles] = useState<string[]>(course.visibleRoleKeys);

  useEffect(() => {
    setTitle(course.title);
    setDescription(course.description);
    setCoverColor(course.coverColor || "#0ea5e9");
    setCoverIcon(course.coverIcon || "graduation-cap");
    setLockLessons(course.lockLessonsUntilPrevious);
    setRequireQuiz(course.requireModuleQuizPass);
    setPassMark(String(course.moduleQuizPassMark));
    setRoles(course.visibleRoleKeys);
  }, [course]);

  const dirty = useMemo(() => {
    return (
      title !== course.title ||
      description !== course.description ||
      coverColor !== (course.coverColor || "#0ea5e9") ||
      coverIcon !== (course.coverIcon || "graduation-cap") ||
      lockLessons !== course.lockLessonsUntilPrevious ||
      requireQuiz !== course.requireModuleQuizPass ||
      passMark !== String(course.moduleQuizPassMark) ||
      JSON.stringify([...roles].sort()) !== JSON.stringify([...course.visibleRoleKeys].sort())
    );
  }, [course, coverColor, coverIcon, description, lockLessons, passMark, requireQuiz, roles, title]);

  function reset() {
    setTitle(course.title);
    setDescription(course.description);
    setCoverColor(course.coverColor || "#0ea5e9");
    setCoverIcon(course.coverIcon || "graduation-cap");
    setLockLessons(course.lockLessonsUntilPrevious);
    setRequireQuiz(course.requireModuleQuizPass);
    setPassMark(String(course.moduleQuizPassMark));
    setRoles(course.visibleRoleKeys);
  }

  function save() {
    onSave({
      title,
      description,
      coverColor,
      coverIcon,
      lockLessonsUntilPrevious: lockLessons,
      requireModuleQuizPass: requireQuiz,
      moduleQuizPassMark: Number(passMark),
      visibleRoleKeys: roles,
      moduleProgression: outline.map((m) => ({
        moduleId: m.id,
        progressionMode: m.progressionMode || "inherit",
      })),
    });
  }

  return (
    <div className="relative pb-20">
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="space-y-4 rounded-xl border border-border bg-card p-5">
          <h2 className="text-sm font-semibold">Details</h2>
          <div>
            <Label htmlFor="course-title">Title</Label>
            <Input id="course-title" value={title} onChange={(e) => setTitle(e.target.value)} className="mt-1" />
          </div>
          <div>
            <Label htmlFor="course-desc">Description</Label>
            <Textarea
              id="course-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1 min-h-[120px]"
            />
          </div>
          <div>
            <Label>Cover colour</Label>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {COVER_SWATCHES.map((c) => (
                <button
                  key={c}
                  type="button"
                  className={cn(
                    "size-8 rounded-md border-2",
                    coverColor === c ? "border-foreground" : "border-transparent",
                  )}
                  style={{ backgroundColor: c }}
                  onClick={() => setCoverColor(c)}
                  aria-label={`Colour ${c}`}
                />
              ))}
              <Input
                value={coverColor}
                onChange={(e) => setCoverColor(e.target.value)}
                className="h-8 w-28 font-mono text-xs"
                aria-label="Hex colour"
              />
            </div>
          </div>
          <div>
            <Label>Cover icon</Label>
            <div className="mt-2 grid grid-cols-6 gap-2">
              {COVER_ICONS.map(({ id, Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setCoverIcon(id)}
                  className={cn(
                    "flex h-10 items-center justify-center rounded-lg border",
                    coverIcon === id ? "border-primary bg-primary/10 text-primary" : "border-border hover:bg-muted/40",
                  )}
                >
                  <Icon className="size-5" />
                </button>
              ))}
            </div>
          </div>
        </section>

        <div className="space-y-6">
          <section className="space-y-4 rounded-xl border border-border bg-card p-5">
            <h2 className="text-sm font-semibold">Progression</h2>
            <label className="flex items-center justify-between gap-3 py-1">
              <span className="text-sm">Lock lessons until previous is complete</span>
              <ToggleSwitch checked={lockLessons} onCheckedChange={setLockLessons} />
            </label>
            <label className="flex items-center justify-between gap-3 py-1">
              <span className="text-sm">Require module quiz pass to unlock next module</span>
              <ToggleSwitch checked={requireQuiz} onCheckedChange={setRequireQuiz} />
            </label>
            {requireQuiz ? (
              <div className="flex items-center gap-2">
                <Label htmlFor="pass-mark" className="shrink-0">
                  Pass mark
                </Label>
                <Input
                  id="pass-mark"
                  type="number"
                  min={1}
                  max={100}
                  value={passMark}
                  onChange={(e) => setPassMark(e.target.value)}
                  className="h-9 w-20"
                />
                <span className="text-sm text-muted-foreground">%</span>
              </div>
            ) : null}
          </section>

          <section className="space-y-3 rounded-xl border border-border bg-card p-5">
            <h2 className="text-sm font-semibold">Visibility</h2>
            <p className="text-xs text-muted-foreground">None selected = everyone can see this course in the library.</p>
            <ul className="space-y-1">
              {ROLE_OPTIONS.map((r) => {
                const on = roles.includes(r.key);
                return (
                  <li key={r.key}>
                    <button
                      type="button"
                      className="flex w-full items-center justify-between rounded-md px-2 py-2 text-left text-sm hover:bg-muted/40"
                      onClick={() =>
                        setRoles((prev) => (on ? prev.filter((x) => x !== r.key) : [...prev, r.key]))
                      }
                    >
                      {r.label}
                      <span
                        className={cn(
                          "flex size-5 items-center justify-center rounded border text-[11px]",
                          on ? "border-primary bg-primary text-primary-foreground" : "border-border",
                        )}
                      >
                        {on ? "✓" : ""}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      </div>

      <div className="fixed bottom-0 left-0 right-0 z-40 border-t border-border bg-background/95 px-6 py-3 backdrop-blur md:pl-[calc(var(--training-rail-width,0px)+1.5rem)]">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-end gap-2">
          {dirty ? <span className="mr-auto size-2 rounded-full bg-amber-500" title="Unsaved changes" /> : null}
          <Button type="button" variant="outline" disabled={!dirty || saving} onClick={reset}>
            Cancel
          </Button>
          <Button type="button" disabled={!dirty || saving} onClick={save}>
            Save changes
          </Button>
        </div>
      </div>
    </div>
  );
}