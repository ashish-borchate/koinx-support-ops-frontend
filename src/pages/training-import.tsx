import { useCallback, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { FileArchive, Upload } from "lucide-react";
import { PageHeader } from "@/components/design/page-header";
import { Button } from "@/components/ui/button";
import { apiFormData } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

type ImportRowAction = "create" | "update" | "skip";

type ImportReport = {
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

function buildForm(files: File[], overwritePublished: boolean) {
  const form = new FormData();
  form.append("overwritePublished", overwritePublished ? "true" : "false");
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

export function TrainingImportPage() {
  const { can, readOnly } = useAuth();
  const inputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [overwritePublished, setOverwritePublished] = useState(false);
  const [report, setReport] = useState<ImportReport | null>(null);

  const canImport = can("training.manage") && !readOnly;

  const preview = useMutation({
    mutationFn: async () => {
      const form = buildForm(files, overwritePublished);
      return apiFormData<ImportReport>("/api/training/import/preview", form);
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
      const form = buildForm(files, overwritePublished);
      return apiFormData<ImportReport>("/api/training/import/commit", form);
    },
    onSuccess: (r) => {
      setReport(r);
      if (r.ok) toast.success("Package imported");
      else toast.error("Import failed");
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

  if (!can("training.manage")) {
    return (
      <div className="p-6 text-sm text-muted-foreground">
        You need <code>training.manage</code> to import course packages.
      </div>
    );
  }

  const hasErrors = Boolean(report?.errors.length);
  const canCommit = Boolean(report && report.ok && !hasErrors && canImport);

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-6">
      <PageHeader
        title="Import course package"
        description="Upload a module zip or course-package.json with screenshots. Preview validates the package before commit."
        action={
          <Button asChild variant="outline" size="sm">
            <Link to="/training">← Training</Link>
          </Button>
        }
      />

      <div
        role="button"
        tabIndex={0}
        onDragOver={(e) => e.preventDefault()}
        onDrop={onDrop}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => e.key === "Enter" && inputRef.current?.click()}
        className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-border bg-muted/20 px-6 py-12 text-center hover:bg-muted/40"
      >
        <Upload className="h-8 w-8 text-muted-foreground" />
        <p className="text-sm font-medium">Drop a .zip or course-package.json (+ images)</p>
        <p className="text-xs text-muted-foreground">Zip ≤ 25 MB · images png/jpg/webp ≤ 5 MB each</p>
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
        <ul className="space-y-1 rounded-xl border bg-card p-3 text-sm">
          {files.map((f) => (
            <li key={`${f.name}-${f.size}`} className="flex items-center gap-2">
              <FileArchive className="h-4 w-4 shrink-0 text-muted-foreground" />
              {f.name} <span className="text-xs text-muted-foreground">({Math.round(f.size / 1024)} KB)</span>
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
            disabled={!canImport}
          />
          Overwrite published items
        </label>
        <Button disabled={!files.length || !canImport || preview.isPending} onClick={() => preview.mutate()}>
          Preview
        </Button>
        <Button variant="default" disabled={!canCommit || commit.isPending} onClick={() => commit.mutate()}>
          Import
        </Button>
      </div>

      {report ? (
        <div className="space-y-4 rounded-2xl border bg-card p-4 text-sm">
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
            {report.screenshots.missing.length ? ` (${report.screenshots.missing.join(", ")})` : ""}
          </p>
          {report.videoSlots.length ? (
            <p className="text-xs text-muted-foreground">Video slots (skipped): {report.videoSlots.length}</p>
          ) : null}

          <div>
            {report.modules.map((mod) => (
              <div key={mod.externalId} className="mt-3 border-l-2 pl-3">
                <div className="flex items-center gap-2 font-medium">
                  <ActionBadge action={mod.action} />
                  {mod.title}
                  <span className="text-xs text-muted-foreground">({mod.externalId})</span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  Module quiz · {mod.quiz.questionCount} questions <ActionBadge action={mod.quiz.action} />
                  {mod.quiz.quizEditUrl ? (
                    <>
                      {" "}
                      <Link className="text-primary hover:underline" to={mod.quiz.quizEditUrl}>
                        Edit quiz
                      </Link>
                    </>
                  ) : null}
                </p>
                {mod.sections.map((sec) => (
                  <div key={sec.externalId} className="ml-3 mt-2 border-l pl-3">
                    <div className="flex items-center gap-2 text-sm">
                      <ActionBadge action={sec.action} />
                      {sec.title}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Section quiz · {sec.quiz.questionCount} q <ActionBadge action={sec.quiz.action} />
                      {sec.quiz.quizEditUrl ? (
                        <Link className="ml-2 text-primary hover:underline" to={sec.quiz.quizEditUrl}>
                          Edit
                        </Link>
                      ) : null}
                    </p>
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
                          <span className="text-muted-foreground">· quick check {les.questionCount} q</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            ))}
          </div>

          {report.notInPackage.length ? (
            <div className="text-xs text-muted-foreground">
              <p className="font-semibold text-foreground">Previously imported, not in this package</p>
              <ul className="mt-1 list-disc pl-5">
                {report.notInPackage.map((row) => (
                  <li key={`${row.kind}-${row.externalId}`}>
                    {row.kind} {row.externalId} {row.title ? `(${row.title})` : ""}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}