import { Check, Loader2, Minus } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ImportJobPollState } from "@/lib/api";

export type ImportProgressUi = {
  uploadPercent: number;
  job?: Pick<ImportJobPollState, "phase" | "message" | "current" | "total"> | null;
  cancelled?: boolean;
};

type StepId = "upload" | "unzip" | "screenshots" | "converting" | "saving" | "done" | "previewReady";

const IMPORT_STEPS: { id: StepId; label: string }[] = [
  { id: "upload", label: "Uploading file" },
  { id: "unzip", label: "Unzipping" },
  { id: "screenshots", label: "Screenshots" },
  { id: "converting", label: "Converting lessons" },
  { id: "saving", label: "Saving" },
  { id: "done", label: "Done" },
];

const PREVIEW_STEPS: { id: StepId; label: string }[] = [
  { id: "upload", label: "Uploading file" },
  { id: "unzip", label: "Unzipping" },
  { id: "screenshots", label: "Screenshots" },
  { id: "converting", label: "Converting lessons" },
  { id: "previewReady", label: "Preview ready" },
];

function stepIndex(steps: { id: StepId; label: string }[], id: StepId) {
  return steps.findIndex((s) => s.id === id);
}

function phaseToActive(phase: string | undefined, failedStep?: string): StepId {
  if (phase === "error" && failedStep) {
    return failedStepMap(failedStep);
  }
  if (phase === "cancelled") return "done";
  switch (phase) {
    case "queued":
    case "unzipping":
      return "unzip";
    case "screenshots":
      return "screenshots";
    case "converting":
      return "converting";
    case "saving":
      return "saving";
    case "done":
      return "done";
    default:
      return "unzip";
  }
}

export function TrainingImportProgressPanel({
  progress,
  failedStep,
  cancelled,
  mode = "import",
}: {
  progress: ImportProgressUi;
  failedStep?: string;
  cancelled?: boolean;
  mode?: "preview" | "import";
}) {
  const STEPS = mode === "preview" ? PREVIEW_STEPS : IMPORT_STEPS;
  const uploadDone = progress.uploadPercent >= 100;
  const isError = Boolean(failedStep) && !cancelled;
  const isCancelled = Boolean(cancelled || progress.cancelled || progress.job?.phase === "cancelled");
  const activeRaw = uploadDone ? phaseToActive(progress.job?.phase, failedStep) : "upload";
  const active: StepId =
    mode === "preview" && progress.job?.phase === "done" ? "previewReady" : activeRaw;
  const activeIdx = stepIndex(STEPS, active);
  const failIdx = isError && failedStep ? stepIndex(STEPS, failedStepMap(failedStep)) : -1;

  return (
    <div className="rounded-xl border border-border bg-card p-4 text-sm">
      <p className="mb-3 font-medium text-foreground">
        {mode === "preview" ? "Preview progress" : "Import progress"}
      </p>
      <ol className="space-y-2">
        {STEPS.map((step, i) => {
          const errored = isError && step.id === failedStepMap(failedStep!);
          const skipped = isError && failIdx >= 0 && i > failIdx && step.id !== "done";
          const skippedCancelled = isCancelled && step.id === "done" && progress.job?.phase !== "done";
          const done =
            !errored &&
            !skipped &&
            !skippedCancelled &&
            (i < activeIdx ||
              (step.id === "upload" && uploadDone) ||
              (step.id === "done" && progress.job?.phase === "done") ||
              (step.id === "previewReady" && mode === "preview" && progress.job?.phase === "done"));
          const isActive =
            !isError &&
            !isCancelled &&
            step.id === active &&
            !(step.id === "done" && progress.job?.phase === "done");
          let detail = "";
          if (step.id === "upload" && (isActive || !uploadDone)) {
            detail = `${progress.uploadPercent}%`;
          } else if (step.id === "screenshots" && progress.job?.phase === "screenshots") {
            detail = progress.job.total ? `${progress.job.current ?? 0}/${progress.job.total}` : "";
          } else if (step.id === "converting" && progress.job?.phase === "converting") {
            detail = progress.job.total ? `${progress.job.current ?? 0}/${progress.job.total}` : "";
          } else if (isActive && progress.job?.message) {
            detail = progress.job.message;
          }
          return (
            <li key={step.id} className="flex items-center gap-2 text-[13px]">
              <StepIcon done={done && !errored} active={isActive && !errored} error={errored} skipped={skipped || skippedCancelled} />
              <span
                className={cn(
                  "min-w-0 flex-1",
                  (done || skipped || skippedCancelled) && !errored && "text-muted-foreground",
                )}
              >
                {step.label}
                {skipped || skippedCancelled ? (
                  <span className="ml-1 text-muted-foreground">· skipped</span>
                ) : null}
                {detail ? <span className="ml-1 text-muted-foreground">· {detail}</span> : null}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function failedStepMap(serverStep: string): StepId {
  if (serverStep === "unzipping") return "unzip";
  if (serverStep === "screenshots") return "screenshots";
  if (serverStep === "converting") return "converting";
  if (serverStep === "saving") return "saving";
  return "converting";
}

function StepIcon({
  done,
  active,
  error,
  skipped,
}: {
  done: boolean;
  active: boolean;
  error: boolean;
  skipped?: boolean;
}) {
  if (error) return <span className="flex size-5 items-center justify-center rounded-full bg-rose-500 text-xs text-white">!</span>;
  if (skipped) return <Minus className="size-5 shrink-0 text-muted-foreground/60" />;
  if (done) return <Check className="size-5 shrink-0 text-emerald-600" />;
  if (active) return <Loader2 className="size-5 shrink-0 animate-spin text-primary" />;
  return <span className="size-5 shrink-0 rounded-full border border-muted-foreground/30" />;
}