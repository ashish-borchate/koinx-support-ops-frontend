import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronRight } from "lucide-react";
import { ErrorBlock, LoadingBlock } from "@/components/bits";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

type CheckpointDef = { key: string; title: string; guidance: string; maxPoints: number };
type CategoryDef = { key: string; label: string; checkpoints: CheckpointDef[] };
type RubricResponse = {
  configVersion: number;
  effectiveAt: string;
  checklistEngineVersion: string;
  categoryMaximums: Record<string, number>;
  categories: CategoryDef[];
};

export function QaChecklistReferenceContent({ compact = false }: { compact?: boolean }) {
  const rubricQuery = useQuery({
    queryKey: ["qa-checklist-rubric"],
    queryFn: () => api<RubricResponse>("/api/qa/checklist/v1/rubric"),
  });
  const [expanded, setExpanded] = useState<string | null>(null);

  const categories = rubricQuery.data?.categories ?? [];
  const categoryMaximums = rubricQuery.data?.categoryMaximums ?? {};

  const enriched = useMemo(() => {
    return categories.map((cat) => {
      const max = categoryMaximums[cat.key] ?? 0;
      const allocated = cat.checkpoints.reduce((s, cp) => s + (cp.maxPoints || 0), 0);
      return { ...cat, max, allocated: Math.round(allocated * 100) / 100 };
    });
  }, [categories, categoryMaximums]);

  if (rubricQuery.isLoading) return <LoadingBlock label="Loading checklist…" />;
  if (rubricQuery.isError) return <ErrorBlock message="Could not load checklist." />;

  if (!compact) {
    return (
      <div className="space-y-4 text-sm text-muted-foreground">
        <p>
          Overall score = sum of checkpoint points (40 / 30 / 10 / 20). v{rubricQuery.data?.configVersion}
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          {enriched.map((cat) => (
            <CategoryCard
              key={cat.key}
              cat={cat}
              open={expanded === cat.key}
              onToggle={() => setExpanded((k) => (k === cat.key ? null : cat.key))}
            />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">
        v{rubricQuery.data?.configVersion} · click a category for full checkpoints
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        {enriched.map((cat) => (
          <CategoryCard
            key={cat.key}
            cat={cat}
            open={expanded === cat.key}
            onToggle={() => setExpanded((k) => (k === cat.key ? null : cat.key))}
          />
        ))}
      </div>
    </div>
  );
}

function CategoryCard({
  cat,
  open,
  onToggle,
}: {
  cat: CategoryDef & { max: number; allocated: number };
  open: boolean;
  onToggle: () => void;
}) {
  const maxBar = Math.max(cat.max, 1);
  return (
    <div className="rounded-lg border border-border/70 bg-card/80 text-left">
      <button type="button" className="w-full px-3 py-2.5" onClick={onToggle}>
        <div className="flex items-start gap-2">
          {open ? (
            <ChevronDown className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          ) : (
            <ChevronRight className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          )}
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-sm font-medium text-foreground">{cat.label}</span>
              <span className="text-xs tabular-nums text-muted-foreground">{cat.max} pts</span>
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground">{cat.checkpoints.length} checkpoints</p>
            <WeightBar cat={cat} maxBar={maxBar} />
          </div>
        </div>
      </button>
      {open ? (
        <ul className="border-t border-border/50 px-3 pb-3 pt-1 text-xs">
          {cat.checkpoints.map((cp) => (
            <li key={cp.key} className="border-b border-border/30 py-2 last:border-0">
              <div className="flex justify-between gap-2 font-medium text-foreground">
                <span className="min-w-0">{cp.title}</span>
                <span className="shrink-0 tabular-nums">{cp.maxPoints}</span>
              </div>
              {cp.guidance ? <p className="mt-0.5 text-muted-foreground">{cp.guidance}</p> : null}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function WeightBar({ cat, maxBar }: { cat: { checkpoints: CheckpointDef[]; max: number }; maxBar: number }) {
  return (
    <div className="mt-2 flex h-1.5 w-full overflow-hidden rounded-full bg-muted">
      {cat.checkpoints.map((cp) => (
        <div
          key={cp.key}
          className={cn("h-full bg-primary/70")}
          style={{ width: `${(cp.maxPoints / maxBar) * 100}%` }}
          title={`${cp.title}: ${cp.maxPoints}`}
        />
      ))}
    </div>
  );
}