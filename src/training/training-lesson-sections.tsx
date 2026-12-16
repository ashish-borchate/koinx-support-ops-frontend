import type { ReactNode } from "react";
import { AlertTriangle, Check, CirclePlay, Lightbulb, Plus, Video, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { TrainingRenderer } from "./training-renderer";
import { blockPlainText } from "@/lib/training-content-utils";

type AnyBlock = { id?: string; type: string; props?: Record<string, unknown>; content?: unknown; children?: AnyBlock[] };

function headingLabel(block: AnyBlock): string | null {
  if (block.type !== "heading") return null;
  const lvl = Number((block.props as { level?: number })?.level) || 1;
  if (lvl !== 2) return null;
  if (!Array.isArray(block.content)) return null;
  return block.content
    .map((c) => (c && typeof c === "object" && "text" in c ? String((c as { text: string }).text) : ""))
    .join("")
    .trim();
}

function splitLessonSections(blocks: AnyBlock[]) {
  const sections: { key: string; title: string; blocks: AnyBlock[] }[] = [];
  let current: { key: string; title: string; blocks: AnyBlock[] } | null = null;
  for (const b of blocks) {
    const h = headingLabel(b);
    if (h) {
      const key = h.toLowerCase();
      current = { key, title: h, blocks: [] };
      sections.push(current);
      continue;
    }
    if (!current) {
      current = { key: "intro", title: "", blocks: [] };
      sections.push(current);
    }
    current.blocks.push(b);
  }
  return sections;
}

function normSectionKey(title: string) {
  const t = title.toLowerCase();
  if (t.includes("watch")) return "watch";
  if (t.includes("deep")) return "deep";
  if (t.includes("remember")) return "remember";
  if (t.includes("mistake")) return "mistakes";
  return "default";
}

function SectionShell({
  icon,
  title,
  children,
  variant,
  bare,
}: {
  icon: ReactNode;
  title: string;
  children: ReactNode;
  variant: string;
  bare?: boolean;
}) {
  const styles: Record<string, string> = {
    remember: "border-emerald-500/30 bg-emerald-500/8",
    mistakes: "border-amber-500/35 bg-amber-500/10",
    deep: "border-border bg-card",
    watch: "border-border bg-card",
    default: "border-border bg-card",
  };
  const heading = title ? (
    <div className={cn("flex items-center gap-2.5", bare ? "mb-3" : "mb-3")}>
      <span className="flex size-6 items-center justify-center rounded-md bg-primary/10 text-primary">{icon}</span>
      <h2 className="text-xl font-semibold leading-7" data-lesson-heading={title.toLowerCase().replace(/\s+/g, "-")}>
        {title}
      </h2>
    </div>
  ) : null;

  if (bare) {
    return (
      <section className="mt-4">
        {heading}
        {children}
      </section>
    );
  }

  return (
    <section className={cn("mt-4 rounded-xl border p-4", styles[variant] || styles.default)}>
      {heading}
      {children}
    </section>
  );
}

function blockDisplayText(b: AnyBlock): string {
  if (b.type === "bulletListItem" || b.type === "numberedListItem" || b.type === "paragraph") {
    return blockPlainText(b);
  }
  return blockPlainText(b);
}

function RememberList({ blocks }: { blocks: AnyBlock[] }) {
  return (
    <ul className="space-y-2.5">
      {blocks.map((b, i) => {
        const text = blockDisplayText(b);
        if (!text) return null;
        return (
          <li key={b.id || i} className="flex gap-3 text-[17px] leading-7">
            <Check className="mt-1 size-5 shrink-0 text-emerald-600" aria-hidden />
            <span className="flex-1">{text}</span>
          </li>
        );
      })}
    </ul>
  );
}

function SectionInsertBar({ onInsert }: { onInsert: () => void }) {
  return (
    <div className="group relative my-1 flex h-6 items-center justify-center">
      <div className="absolute inset-x-0 top-1/2 h-px bg-border opacity-0 transition-opacity group-hover:opacity-100" />
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="relative z-[1] h-7 gap-1 rounded-full bg-card px-2.5 text-xs opacity-50 shadow-sm transition-opacity group-hover:opacity-100 focus:opacity-100"
        onClick={onInsert}
      >
        <Plus className="size-3.5" />
        Add block
      </Button>
    </div>
  );
}

export function TrainingLessonSections({
  content,
  hideEmptyWatch = true,
  canEditContent,
  onRequestEdit,
}: {
  content: unknown;
  hideEmptyWatch?: boolean;
  canEditContent?: boolean;
  onRequestEdit?: () => void;
}) {
  const blocks = (Array.isArray(content) ? content : []) as AnyBlock[];
  const sections = splitLessonSections(blocks);
  const insertBar =
    canEditContent && onRequestEdit ? <SectionInsertBar onInsert={onRequestEdit} /> : null;

  if (!sections.length) {
    return (
      <div>
        {insertBar}
        <TrainingRenderer content={blocks} compact />
        {insertBar}
      </div>
    );
  }

  return (
    <div className="training-lesson-flow space-y-2">
      {insertBar}
      {sections.map((sec, si) => {
        const kind = normSectionKey(sec.title);
        const sectionNode = (() => {
        if (kind === "watch") {
          const hasVideo = sec.blocks.some((b) => b.type === "trainingVideo" && (b.props as { embedUrl?: string })?.embedUrl);
          if (!hasVideo && hideEmptyWatch) return null;
          return (
            <SectionShell key={sec.key} variant="watch" title={hasVideo ? sec.title || "Watch" : ""} icon={<Video className="size-4" />}>
              {hasVideo ? (
                <TrainingRenderer content={sec.blocks} compact />
              ) : (
                <div className="flex h-16 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-muted/20 text-[13px] text-muted-foreground">
                  <CirclePlay className="size-4 opacity-60" />
                  Video coming soon
                </div>
              )}
            </SectionShell>
          );
        }
        if (kind === "deep") {
          return (
            <SectionShell key={sec.key} variant="deep" bare title={sec.title || "Deep dive"} icon={<Lightbulb className="size-4" />}>
              <TrainingRenderer content={sec.blocks} compact />
            </SectionShell>
          );
        }
        if (kind === "remember") {
          return (
            <SectionShell key={sec.key} variant="remember" title={sec.title || "Remember"} icon={<Check className="size-4" />}>
              <RememberList blocks={sec.blocks} />
            </SectionShell>
          );
        }
        if (kind === "mistakes") {
          return (
            <SectionShell key={sec.key} variant="mistakes" title={sec.title || "Common mistakes"} icon={<AlertTriangle className="size-4" />}>
              <ul className="space-y-2.5">
                {sec.blocks.map((b, i) => {
                  const text = blockDisplayText(b);
                  if (!text) return null;
                  return (
                    <li key={b.id || i} className="flex gap-3 text-[17px] leading-7">
                      <X className="mt-1 size-5 shrink-0 text-amber-700" aria-hidden />
                      <span className="flex-1 font-medium">{text}</span>
                    </li>
                  );
                })}
              </ul>
            </SectionShell>
          );
        }
        return (
          <SectionShell key={sec.key} variant="default" title={sec.title} icon={<Lightbulb className="size-4" />}>
            <TrainingRenderer content={sec.blocks} compact />
          </SectionShell>
        );
        })();
        return (
          <div key={sec.key}>
            {sectionNode}
            {si < sections.length - 1 ? insertBar : null}
          </div>
        );
      })}
      {insertBar}
    </div>
  );
}

export function TrainingKeyIdeaCard({ summary }: { summary: string }) {
  if (!summary.trim()) return null;
  return (
    <div className="mb-4 rounded-xl border border-sky-500/25 bg-card p-3">
      <div className="flex gap-3 rounded-lg border border-sky-500/20 bg-sky-500/8 px-4 py-3.5 border-l-4 border-l-sky-500">
        <span className="flex size-5 shrink-0 items-center justify-center text-[20px] leading-6" aria-hidden>
          💡
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-wide text-sky-800">Key idea</p>
          <p className="mt-0.5 text-[15px] leading-6 text-[#121826]">{summary}</p>
        </div>
      </div>
    </div>
  );
}