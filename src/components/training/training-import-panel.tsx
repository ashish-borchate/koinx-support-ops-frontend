import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { FileArchive, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api, apiFormData } from "@/lib/api";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

type ImportRowAction = "create" | "update" | "skip";

export type TrainingImportReport = {
  ok: boolean;
  errors: { path: string; message: string }[];
  warnings: string[];
  packageId: string;
  course: { externalId: string; title: string; action: ImportRowAction; id?: string };
  modules: {
    externalId: string;
    title: string;
    action: ImportRowAction;
    sections: {
      externalId: string;
      title: string;
      action: ImportRowAction;
      lessons: {
        externalId: string;
        title: string;
        action: ImportRowAction;
        id?: string;
        lessonUrl?: string;
        questionCount: number;
      }[];
      quiz: { externalId: string; action: ImportRowAction; id?: string; questionCount: number; quizEditUrl?: string };
    }[];
    quiz: { externalId: string; action: ImportRowAction; id?: string; questionCount: number; quizEditUrl?: string };
  }[];
  screenshots: { found: string[]; missing: string[] };
  videoSlots: string[];
  notInPackage: { kind: string; externalId: string; id: string; title?: string }[];
};

function ActionBadge({ action }: { action: ImportRowAction }) {
  const cls =
    action === "create"
      ? "bg-emerald-500/15 text-emerald-700"
      : action === "update"
        ? "bg-sky-500/15 text-sky-700"
        : "bg-muted text-muted-foreground";
  return <span className={cn("rounded px-1.5 py-0.5 text-[10px] font-bold uppercase", cls)}>{action}</span>;
}

function buildForm(
  files: File[],
  opts: {
    overwritePublished: boolean;
    removeMissingFromPackage?: boolean;
    targetCourseId?: string;
    replaceModuleId?: string;
  },
) {
  const form = new FormData();
  form.append("overwritePublished", opts.overwritePublished ? "true" : "false");
  if (opts.removeMissingFromPackage) form.append("removeMissingFromPackage", "true");
  if (opts.targetCourseId) form.append("targetCourseId", opts.targetCourseId);
  if (opts.replaceModuleId) form.append("replaceModuleId", opts.replaceModuleId);
  const zip = files.find((f) => f.name.toLowerCase().endsWith(".zip"));
  const json = files.find((f) => f.name.toLowerCase().endsWith(".json"));
  if (zip) {
    form.append("zip", zip, zip.name);
    return form;
  }
  if (!json) throw new Error("Add course-package.json or a .zip");
  form.append("package", json, json.name);
  for (const f of files) {
    if (f === json) continue;
    if (/\.(png|jpe?g|webp)$/i.test(f.name)) form.append("images", f, f.name);
  }
  return form;
}

export function TrainingImportPanel({
  previewPath,
  commitPath,
  disabled,
  showRemoveMissing,
  targetCourseId,
  defaultCourseId,
  lockTargetCourse,
  outline,
  onCommitted,
}: {
  previewPath: string;
  commitPath: string;
  disabled?: boolean;
  showRemoveMissing?: boolean;
  targetCourseId?: string;
  defaultCourseId?: string;
  lockTargetCourse?: boolean;
  outline?: { id: string; title: string }[];
  onCommitted?: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [overwritePublished, setOverwritePublished] = useState(false);
  const [removeMissing, setRemoveMissing] = useState(false);
  const [report, setReport] = useState<TrainingImportReport | null>(null);
  const [selectedCourseId, setSelectedCourseId] = useState(defaultCourseId || targetCourseId || "__new__");
  const [importMode, setImportMode] = useState<"append" | "replace">("append");
  const [replaceModuleId, setReplaceModuleId] = useState<string>("");

  const coursesQuery = useQuery({
    queryKey: ["training-manage", "courses", "import-picker"],
    queryFn: () => api<{ courses: { id: string; title: string }[] }>("/api/training/manage/courses?filter=active"),
    enabled: !lockTargetCourse,
  });

  useEffect(() => {
    if (defaultCourseId) setSelectedCourseId(defaultCourseId);
  }, [defaultCourseId]);

  const resolvedTarget =
    lockTargetCourse ? defaultCourseId || targetCourseId : selectedCourseId === "__new__" ? undefined : selectedCourseId;

  const formOpts = {
    overwritePublished,
    removeMissingFromPackage: removeMissing,
    targetCourseId: resolvedTarget,
    replaceModuleId: importMode === "replace" && replaceModuleId ? replaceModuleId : undefined,
  };

  const preview = useMutation({
    mutationFn: async () => {
      const form = buildForm(files, formOpts);
      return apiFormData<TrainingImportReport>(previewPath, form);
    },
    onSuccess: (r) => {
      setReport(r);
      if (r.errors.length) toast.error("Fix validation errors before importing");
      else toast.success("Preview ready");
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Preview failed"),
  });

  const commit = useMutation({
    mutationFn: async () => {
      const form = buildForm(files, formOpts);
      return apiFormData<TrainingImportReport>(commitPath, form);
    },
    onSuccess: (r) => {
      setReport(r);
      if (r.ok) {
        toast.success("Package imported");
        onCommitted?.();
      } else toast.error("Import failed");
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Import failed"),
  });

  const onFiles = useCallback((list: FileList | null) => {
    if (!list?.length) return;
    setFiles((prev) => [...prev, ...Array.from(list)]);
    setReport(null);
  }, []);

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      onFiles(e.dataTransfer.files);
    },
    [onFiles],
  );

  const hasErrors = Boolean(report?.errors.length);
  const canCommit = Boolean(report && report.ok && !hasErrors && !disabled);
  const hasFiles = files.length > 0;

  return (
    <div className="space-y-4">
      {!lockTargetCourse ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <p className="mb-1 text-xs font-medium text-muted-foreground">Target course</p>
            <Select value={selectedCourseId} onValueChange={setSelectedCourseId}>
              <SelectTrigger className="h-10">
                <SelectValue placeholder="Select course" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__new__">Create new course</SelectItem>
                {(coursesQuery.data?.courses || []).map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      ) : null}

      {resolvedTarget && outline?.length ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <p className="mb-1 text-xs font-medium text-muted-foreground">Add as</p>
            <Select value={importMode} onValueChange={(v) => setImportMode(v as "append" | "replace")}>
              <SelectTrigger className="h-10">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="append">New module at end</SelectItem>
                <SelectItem value="replace">Replace module</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {importMode === "replace" ? (
            <div>
              <p className="mb-1 text-xs font-medium text-muted-foreground">Module to replace</p>
              <Select value={replaceModuleId} onValueChange={setReplaceModuleId}>
                <SelectTrigger className="h-10">
                  <SelectValue placeholder="Choose module" />
                </SelectTrigger>
                <SelectContent>
                  {outline.map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {m.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : null}
        </div>
      ) : null}
      <div
        role="button"
        tabIndex={0}
        onDragOver={(e) => e.preventDefault()}
        onDrop={onDrop}
        onClick={() => !disabled && inputRef.current?.click()}
        onKeyDown={(e) => e.key === "Enter" && !disabled && inputRef.current?.click()}
        className={cn(
          "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-muted/20 px-6 py-10 text-center hover:bg-muted/40",
          disabled && "pointer-events-none opacity-60",
        )}
      >
        <Upload className="h-7 w-7 text-muted-foreground" />
        <p className="text-sm font-medium">Drop a .zip or course-package.json (+ images)</p>
        <input
          ref={inputRef}
          type="file"
          className="hidden"
          multiple
          accept=".zip,.json,image/png,image/jpeg,image/webp"
          onChange={(e) => onFiles(e.target.files)}
        />
      </div>

      {files.length > 0 ? (
        <ul className="space-y-1 rounded-lg border bg-card p-3 text-sm">
          {files.map((f) => (
            <li key={`${f.name}-${f.size}`} className="flex items-center gap-2">
              <FileArchive className="h-4 w-4 shrink-0 text-muted-foreground" />
              {f.name}
            </li>
          ))}
        </ul>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={overwritePublished}
            onChange={(e) => setOverwritePublished(e.target.checked)}
            disabled={disabled}
          />
          Overwrite published items
        </label>
        {showRemoveMissing ? (
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={removeMissing}
              onChange={(e) => setRemoveMissing(e.target.checked)}
              disabled={disabled}
            />
            Remove content not in package
          </label>
        ) : null}
        <Button
          variant={hasFiles ? "secondary" : "outline"}
          className={cn(!hasFiles && "opacity-50")}
          disabled={!hasFiles || disabled || preview.isPending}
          onClick={() => preview.mutate()}
        >
          Preview
        </Button>
        <Button
          variant="default"
          className={cn(!canCommit && "opacity-50")}
          disabled={!canCommit || commit.isPending}
          onClick={() => commit.mutate()}
        >
          Import
        </Button>
      </div>

      {report ? <TrainingImportReportView report={report} /> : null}
    </div>
  );
}

export function TrainingImportReportView({ report }: { report: TrainingImportReport }) {
  const [notInOpen, setNotInOpen] = useState(false);
  return (
    <div className="space-y-4 rounded-xl border bg-card p-4 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold">Package</span>
        <code className="text-xs">{report.packageId || "—"}</code>
        {report.course.title ? (
          <>
            <ActionBadge action={report.course.action} />
            <span>{report.course.title}</span>
          </>
        ) : null}
      </div>

      {report.errors.length ? (
        <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-3">
          <p className="font-semibold text-rose-800">Validation errors</p>
          <ul className="mt-2 list-disc pl-5 text-xs">
            {report.errors.map((err, i) => (
              <li key={i}>
                <code>{err.path}</code>: {err.message}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {report.warnings.length ? (
        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs">
          <p className="font-semibold">Warnings</p>
          <ul className="mt-1 list-disc pl-5">
            {report.warnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <p className="text-xs text-muted-foreground">
        Screenshots found: {report.screenshots.found.length} · missing: {report.screenshots.missing.length}
      </p>

      <div>
        {report.modules.map((mod) => (
          <div key={mod.externalId} className="mt-3 border-l-2 pl-3">
            <div className="flex items-center gap-2 font-medium">
              <ActionBadge action={mod.action} />
              {mod.title}
            </div>
            {mod.sections.map((sec) => (
              <div key={sec.externalId} className="ml-3 mt-2 border-l pl-3">
                <div className="flex items-center gap-2 text-sm">
                  <ActionBadge action={sec.action} />
                  {sec.title}
                </div>
                <ul className="mt-1 space-y-1 text-xs">
                  {sec.lessons.map((les) => (
                    <li key={les.externalId} className="flex flex-wrap items-center gap-2">
                      <ActionBadge action={les.action} />
                      {les.lessonUrl ? (
                        <Link className="text-primary hover:underline" to={les.lessonUrl}>
                          {les.title}
                        </Link>
                      ) : (
                        les.title
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        ))}
      </div>

      {report.notInPackage.length ? (
        <details className="text-xs text-muted-foreground" open={notInOpen} onToggle={(e) => setNotInOpen(e.currentTarget.open)}>
          <summary className="cursor-pointer font-semibold text-foreground">
            In course but not in this package ({report.notInPackage.length})
          </summary>
          <p className="mt-1 text-[11px]">These stay as they are unless you tick Remove content not in package.</p>
          <ul className="mt-1 list-disc pl-5">
            {report.notInPackage.map((row) => (
              <li key={`${row.kind}-${row.externalId}`}>
                {row.kind} {row.externalId} {row.title ? `(${row.title})` : ""}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}