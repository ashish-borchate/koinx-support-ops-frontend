import { Check, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ImportJobPollState } from "@/lib/api";

export type ImportProgressUi = {
  uploadPercent: number;
  job?: Pick<ImportJobPollState, "phase" | "message" | "current" | "total"> | null;
};

type StepId = "upload" | "unzip" | "screenshots" | "converting" | "saving" | "done";

const STEPS: { id: StepId; label: string }[] = [
  { id: "upload", label: "Uploading file" },
  { id: "unzip", label: "Unzipping" },
  { id: "screenshots", label: "Screenshots" },
  { id: "converting", label: "Converting lessons" },
  { id: "saving", label: "Saving" },
  { id: "done", label: "Done" },
];

function stepIndex(id: StepId) {
  return STEPS.findIndex((s) => s.id === id);
}

function phaseToActive(phase: string | undefined): StepId {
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
    case "error":
      return "saving";
    default:
      return "unzip";
  }
}

export function TrainingImportProgressPanel({ progress, failedStep }: { progress: ImportProgressUi; failedStep?: string }) {
  const uploadDone = progress.uploadPercent >= 100;
  const active = uploadDone ? phaseToActive(progress.job?.phase) : "upload";
  const activeIdx = stepIndex(active);

  return (
    <div className="rounded-xl border border-border bg-card p-4 text-sm">
      <p className="mb-3 font-medium text-foreground">Import progress</p>
      <ol className="space-y-2">
        {STEPS.map((step, i) => {
          const done = i < activeIdx || (step.id === "upload" && uploadDone) || (step.id === "done" && progress.job?.phase === "done");
          const isActive = step.id === active && !(step.id === "done" && progress.job?.phase === "done");
          const errored = Boolean(failedStep) && step.id === (failedStep === "unknown" ? active : failedStepMap(failedStep!));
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
              <StepIcon done={done && !errored} active={isActive && !errored} error={errored} />
              <span className={cn("min-w-0 flex-1", done && !errored && "text-muted-foreground")}>
                {step.label}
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
  return "saving";
}

function StepIcon({ done, active, error }: { done: boolean; active: boolean; error: boolean }) {
  if (error) return <span className="flex size-5 items-center justify-center rounded-full bg-rose-500 text-xs text-white">!</span>;
  if (done) return <Check className="size-5 shrink-0 text-emerald-600" />;
  if (active) return <Loader2 className="size-5 shrink-0 animate-spin text-primary" />;
  return <span className="size-5 shrink-0 rounded-full border border-muted-foreground/30" />;
}