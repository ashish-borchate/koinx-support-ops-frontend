import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { FileArchive, Loader2, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ApiError, api, apiFormDataImport, requestImportJobCancel, type ImportUploadControl } from "@/lib/api";
import { cn } from "@/lib/utils";
import { TrainingImportProgressPanel, type ImportProgressUi } from "@/components/training/training-import-progress";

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
    quiz: {
      externalId: string;
      action: ImportRowAction;
      id?: string;
      questionCount: number;
      quizEditUrl?: string;
      scope?: string;
      totalMarks?: number;
      imageCount?: number;
      parts?: { id: string; title: string; questionCount: number; writtenCount?: number; marks: number }[];
      cases?: { id: string; title: string; marks: number; questionCount: number }[];
    };
  }[];
  screenshots: { found: string[]; missing: string[] };
  videoSlots: string[];
  notInPackage: { kind: string; externalId: string; id: string; title?: string }[];
  replaceModuleCompare?: {
    identical: boolean;
    message: string;
    lessonCount: number;
    quizCount: number;
  };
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

function importStats(report: TrainingImportReport) {
  let lessons = 0;
  let quizzes = 0;
  for (const mod of report.modules) {
    if (mod.quiz?.action !== "skip") quizzes += 1;
    for (const sec of mod.sections) {
      if (sec.quiz?.action !== "skip") quizzes += 1;
      lessons += sec.lessons.length;
    }
  }
  return { lessons, quizzes, screenshots: report.screenshots.found.length };
}

function applyTargetFromReport(
  report: TrainingImportReport,
  courses: { id: string; externalId?: string }[],
  setSelectedCourseId: (id: string) => void,
) {
  const match = courses.find((c) => c.externalId && c.externalId === report.course.externalId);
  if (match) setSelectedCourseId(match.id);
  else if (report.course.id) setSelectedCourseId(report.course.id);
  else if (report.course.action === "create") setSelectedCourseId("__new__");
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
  defaultReplaceModuleId,
  defaultImportMode,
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
  defaultReplaceModuleId?: string;
  defaultImportMode?: "append" | "replace";
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [overwritePublished, setOverwritePublished] = useState(false);
  const [removeMissing, setRemoveMissing] = useState(false);
  const [report, setReport] = useState<TrainingImportReport | null>(null);
  const [selectedCourseId, setSelectedCourseId] = useState(defaultCourseId || targetCourseId || "__new__");
  const [importMode, setImportMode] = useState<"append" | "replace">(defaultImportMode || "append");
  const [replaceModuleId, setReplaceModuleId] = useState<string>(defaultReplaceModuleId || "");
  const [progress, setProgress] = useState<ImportProgressUi>({ uploadPercent: 0, job: null });
  const [failedStep, setFailedStep] = useState<string | undefined>();
  const [banner, setBanner] = useState<
    | { kind: "success"; message: string; courseId?: string }
    | { kind: "error"; message: string; step?: string }
    | { kind: "cancelled"; message: string }
    | null
  >(null);
  const importControlRef = useRef<ImportUploadControl>({});
  const abortRef = useRef<AbortController | null>(null);
  const [importCancelled, setImportCancelled] = useState(false);
  const [progressMode, setProgressMode] = useState<"preview" | "import">("import");
  const [importCommitted, setImportCommitted] = useState(false);
  const [pulseImportOnce, setPulseImportOnce] = useState(false);

  const coursesQuery = useQuery({
    queryKey: ["training-manage", "courses", "import-picker"],
    queryFn: () =>
      api<{ courses: { id: string; title: string; externalId?: string }[] }>("/api/training/manage/courses?filter=active"),
    enabled: !lockTargetCourse,
  });

  useEffect(() => {
    if (defaultCourseId) setSelectedCourseId(defaultCourseId);
  }, [defaultCourseId]);

  useEffect(() => {
    if (defaultReplaceModuleId) {
      setReplaceModuleId(defaultReplaceModuleId);
      setImportMode("replace");
    }
  }, [defaultReplaceModuleId]);

  const resolvedTarget =
    lockTargetCourse ? defaultCourseId || targetCourseId : selectedCourseId === "__new__" ? undefined : selectedCourseId;

  const formOpts = {
    overwritePublished,
    removeMissingFromPackage: removeMissing,
    targetCourseId: resolvedTarget,
    replaceModuleId: importMode === "replace" && replaceModuleId ? replaceModuleId : undefined,
  };

  const courses = coursesQuery.data?.courses || [];

  const resetImportRun = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    importControlRef.current = {};
  }, []);

  const preview = useMutation({
    mutationFn: async () => {
      setProgressMode("preview");
      setImportCommitted(false);
      setPulseImportOnce(false);
      setBanner(null);
      setImportCancelled(false);
      setFailedStep(undefined);
      resetImportRun();
      const ac = new AbortController();
      abortRef.current = ac;
      setProgress({ uploadPercent: 0, job: null });
      const form = buildForm(files, formOpts);
      return apiFormDataImport<TrainingImportReport>(previewPath, form, {
        signal: ac.signal,
        importControlRef,
        onUploadProgress: (pct) => setProgress((p) => ({ ...p, uploadPercent: pct })),
        onJobUpdate: (job) => setProgress({ uploadPercent: 100, job }),
      });
    },
    onSuccess: (r) => {
      setReport(r);
      setProgress((p) => ({ ...p, job: { phase: "done", message: "Preview ready" } }));
      setPulseImportOnce(true);
      window.setTimeout(() => setPulseImportOnce(false), 4000);
      if (!lockTargetCourse) applyTargetFromReport(r, courses, setSelectedCourseId);
      if (r.errors.length) setBanner({ kind: "error", message: "Fix validation errors before importing.", step: "converting" });
    },
    onError: (e) => {
      if (e instanceof ApiError && e.payload?.cancelled) {
        setImportCancelled(true);
        setFailedStep(undefined);
        setProgress((p) => ({ ...p, job: { phase: "cancelled", message: "Import cancelled" }, cancelled: true }));
        setBanner({ kind: "cancelled", message: "Import cancelled" });
        return;
      }
      const step = e instanceof ApiError ? String(e.payload?.failedStep || "") : undefined;
      setFailedStep(step || "converting");
      setBanner({ kind: "error", message: e instanceof Error ? e.message : "Preview failed", step });
    },
  });

  const commit = useMutation({
    mutationFn: async () => {
      setProgressMode("import");
      setBanner(null);
      setImportCancelled(false);
      setFailedStep(undefined);
      resetImportRun();
      const ac = new AbortController();
      abortRef.current = ac;
      setProgress({ uploadPercent: 0, job: null });
      const form = buildForm(files, formOpts);
      return apiFormDataImport<TrainingImportReport>(commitPath, form, {
        signal: ac.signal,
        importControlRef,
        onUploadProgress: (pct) => setProgress((p) => ({ ...p, uploadPercent: pct })),
        onJobUpdate: (job) => setProgress({ uploadPercent: 100, job }),
      });
    },
    onSuccess: (r) => {
      setReport(r);
      setImportCommitted(true);
      setProgress((p) => ({ ...p, job: { phase: "done", message: "Done" } }));
      if (r.ok) {
        const stats = importStats(r);
        const modTitle = r.modules[0]?.title || r.course.title;
        setBanner({
          kind: "success",
          message: `Imported ${modTitle}: ${stats.lessons} lessons, ${stats.quizzes} quizzes`,
          courseId: r.course.id,
        });
        onCommitted?.();
      } else {
        setBanner({ kind: "error", message: r.errors[0]?.message || "Import failed", step: "saving" });
        setFailedStep("saving");
      }
    },
    onError: (e) => {
      if (e instanceof ApiError && e.payload?.cancelled) {
        setImportCancelled(true);
        setFailedStep(undefined);
        setProgress((p) => ({ ...p, job: { phase: "cancelled", message: "Import cancelled" }, cancelled: true }));
        setBanner({ kind: "cancelled", message: "Import cancelled" });
        return;
      }
      const step = e instanceof ApiError ? String(e.payload?.failedStep || "saving") : "saving";
      setFailedStep(step);
      setBanner({ kind: "error", message: e instanceof Error ? e.message : "Import failed", step });
    },
  });

  const cancelImport = useCallback(async () => {
    importControlRef.current.abortUpload?.();
    const jobId = importControlRef.current.jobId;
    if (jobId) {
      try {
        await requestImportJobCancel(jobId);
      } catch {
        /* ignore */
      }
    }
    abortRef.current?.abort();
    preview.reset();
    commit.reset();
    setImportCancelled(true);
    setFailedStep(undefined);
    setProgress((p) => ({ ...p, job: { phase: "cancelled", message: "Import cancelled" }, cancelled: true }));
    setBanner({ kind: "cancelled", message: "Import cancelled" });
  }, [commit, preview]);

  const removeFile = useCallback((index: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== index));
    setReport(null);
    setBanner(null);
    setFailedStep(undefined);
    setProgress({ uploadPercent: 0, job: null });
  }, []);

  const clearAllFiles = useCallback(() => {
    setFiles([]);
    setReport(null);
    setBanner(null);
    setFailedStep(undefined);
    setProgress({ uploadPercent: 0, job: null });
  }, []);

  const onFiles = useCallback((list: FileList | null) => {
    if (!list?.length) return;
    setFiles((prev) => [...prev, ...Array.from(list)]);
    setReport(null);
    setBanner(null);
    setFailedStep(undefined);
    setProgress({ uploadPercent: 0, job: null });
  }, []);

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      onFiles(e.dataTransfer.files);
    },
    [onFiles],
  );

  const hasErrors = Boolean(report?.errors.length);
  const busy = preview.isPending || commit.isPending;
  const pkgMatch = report ? courses.find((c) => c.externalId && c.externalId === report.course.externalId) : undefined;
  const targetConflict = Boolean(
    report &&
      !lockTargetCourse &&
      ((selectedCourseId === "__new__" && pkgMatch) ||
        (resolvedTarget && report.course.id && resolvedTarget !== report.course.id) ||
        (resolvedTarget && pkgMatch && resolvedTarget !== pkgMatch.id)),
  );
  const identicalReplace = Boolean(report?.replaceModuleCompare?.identical);
  const canCommit = Boolean(
    report && report.ok && !hasErrors && !disabled && !targetConflict && !busy && !identicalReplace,
  );
  const hasFiles = files.length > 0;
  const controlsDisabled = disabled || busy;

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
        onClick={() => !controlsDisabled && inputRef.current?.click()}
        onKeyDown={(e) => e.key === "Enter" && !controlsDisabled && inputRef.current?.click()}
        className={cn(
          "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-muted/20 px-6 py-10 text-center hover:bg-muted/40",
          controlsDisabled && "pointer-events-none opacity-60",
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
        <div className="rounded-lg border bg-card p-3 text-sm">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted-foreground">{files.length} file(s)</span>
            <button
              type="button"
              className="text-xs text-primary hover:underline disabled:pointer-events-none disabled:opacity-50"
              disabled={controlsDisabled}
              onClick={clearAllFiles}
            >
              Clear all
            </button>
          </div>
          <ul className="space-y-1">
            {files.map((f, i) => (
              <li key={`${f.name}-${f.size}-${i}`} className="flex items-center gap-2">
                <FileArchive className="h-4 w-4 shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1 truncate">{f.name}</span>
                <button
                  type="button"
                  aria-label={`Remove ${f.name}`}
                  className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-50"
                  disabled={controlsDisabled}
                  onClick={() => removeFile(i)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={overwritePublished}
            onChange={(e) => setOverwritePublished(e.target.checked)}
            disabled={controlsDisabled}
          />
          Overwrite published items
        </label>
        {showRemoveMissing ? (
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={removeMissing}
              onChange={(e) => setRemoveMissing(e.target.checked)}
              disabled={controlsDisabled}
            />
            Remove content not in package
          </label>
        ) : null}
        <Button
          variant={hasFiles ? "secondary" : "outline"}
          className={cn(!hasFiles && "opacity-50")}
          disabled={!hasFiles || controlsDisabled}
          onClick={() => preview.mutate()}
        >
          {preview.isPending ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
          {preview.isPending ? "Previewing…" : "Preview"}
        </Button>
        {preview.isPending ? (
          <Button type="button" variant="outline" onClick={() => void cancelImport()}>
            Cancel
          </Button>
        ) : null}
        <Button
          variant="default"
          className={cn(!canCommit && "opacity-50", pulseImportOnce && canCommit && "animate-pulse ring-2 ring-primary/40")}
          disabled={!canCommit}
          onClick={() => commit.mutate()}
        >
          {commit.isPending ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
          {commit.isPending ? "Importing…" : "Import"}
        </Button>
        {commit.isPending ? (
          <Button type="button" variant="outline" onClick={() => void cancelImport()}>
            Cancel
          </Button>
        ) : null}
      </div>

      {targetConflict ? (
        <div className="rounded-lg border border-amber-500/50 bg-amber-500/10 p-3 text-sm text-amber-950">
          <p className="font-semibold">Import target mismatch</p>
          <p className="mt-1 text-xs">
            This package belongs to course <strong>{report?.course.title}</strong> ({report?.course.externalId}). Choose that
            course in the target dropdown before importing.
          </p>
        </div>
      ) : null}

      {busy || progress.uploadPercent > 0 || progress.job ? (
        <TrainingImportProgressPanel
          progress={progress}
          failedStep={failedStep}
          cancelled={importCancelled}
          mode={progressMode}
        />
      ) : null}

      {report && !importCommitted && !preview.isPending && !hasErrors && report.ok ? (
        <div className="rounded-lg border border-sky-500/40 bg-sky-500/10 px-4 py-3 text-sm text-sky-950">
          Preview only — nothing imported yet. Review the changes below, then click Import.
        </div>
      ) : null}

      {banner?.kind === "success" ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-900">
          <p className="font-medium">{banner.message}</p>
          {banner.courseId ? (
            <Button asChild size="sm" variant="secondary">
              <Link to={`/training/manage/courses/${banner.courseId}`}>Open course</Link>
            </Button>
          ) : null}
        </div>
      ) : null}
      {banner?.kind === "error" ? (
        <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-900">
          <p className="font-semibold">Import failed{banner.step ? ` at ${banner.step}` : ""}</p>
          <p className="mt-1">{banner.message}</p>
        </div>
      ) : null}
      {banner?.kind === "cancelled" ? (
        <div className="rounded-lg border border-border bg-muted/50 px-4 py-3 text-sm text-muted-foreground">
          <p className="font-medium">{banner.message}</p>
        </div>
      ) : null}

      {report?.replaceModuleCompare ? (
        <div
          className={cn(
            "rounded-lg border px-4 py-3 text-sm",
            report.replaceModuleCompare.identical ? "border-border bg-muted/50 text-muted-foreground" : "border-sky-500/40 bg-sky-500/10",
          )}
        >
          <p className="font-medium">{report.replaceModuleCompare.message}</p>
        </div>
      ) : null}

      {report ? <TrainingImportReportView report={report} imported={importCommitted} /> : null}
    </div>
  );
}

export function TrainingImportReportView({ report, imported }: { report: TrainingImportReport; imported?: boolean }) {
  const [notInOpen, setNotInOpen] = useState(false);
  return (
    <div className="space-y-4 rounded-xl border bg-card p-4 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold">Package</span>
        <code className="text-xs">{report.packageId || "—"}</code>
        <span
          className={cn(
            "rounded px-2 py-0.5 text-[10px] font-bold uppercase",
            imported ? "bg-emerald-500/15 text-emerald-800" : "bg-sky-500/15 text-sky-800",
          )}
        >
          {imported ? "IMPORTED" : `PREVIEW · will ${report.course.action.toUpperCase()}`}
        </span>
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
            {mod.quiz?.scope === "final" && mod.quiz.parts?.length ? (
              <div className="ml-3 mt-2 rounded-lg border border-violet-500/30 bg-violet-500/5 p-3 text-xs">
                <p className="font-semibold">
                  Final assessment · {mod.quiz.totalMarks ?? 100} marks · {mod.quiz.imageCount ?? 0} exam images
                </p>
                <ul className="mt-2 space-y-1">
                  {mod.quiz.parts.map((p) => (
                    <li key={p.id}>
                      {p.title}: {p.questionCount} questions, {p.marks} marks
                      {p.writtenCount ? ` (${p.writtenCount} written)` : ""}
                    </li>
                  ))}
                </ul>
                {mod.quiz.cases?.length ? (
                  <p className="mt-2 text-muted-foreground">{mod.quiz.cases.length} case studies</p>
                ) : null}
              </div>
            ) : null}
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