import type { ReactNode } from "react";
import { AlertTriangle, Check, CirclePlay, Lightbulb, Video, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { TrainingRenderer } from "./training-renderer";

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

function SectionShell({ icon, title, children, variant }: { icon: ReactNode; title: string; children: ReactNode; variant: string }) {
  const styles: Record<string, string> = {
    remember: "border-emerald-500/30 bg-emerald-500/8",
    mistakes: "border-amber-500/35 bg-amber-500/10",
    deep: "border-border bg-card",
    watch: "border-border bg-card",
    default: "border-border bg-card",
  };
  return (
    <section className={cn("mt-10 rounded-2xl border p-6", styles[variant] || styles.default)}>
      {title ? (
        <div className="mb-4 flex items-center gap-3">
          <span className="flex size-6 items-center justify-center rounded-lg bg-primary/10 text-primary">{icon}</span>
          <h2 className="text-xl font-semibold leading-7">{title}</h2>
        </div>
      ) : null}
      {children}
    </section>
  );
}

function RememberList({ blocks }: { blocks: AnyBlock[] }) {
  return (
    <ul className="space-y-3">
      {blocks.map((b, i) => (
        <li key={b.id || i} className="flex gap-3 text-[17px] leading-7">
          <Check className="mt-1 size-5 shrink-0 text-emerald-600" aria-hidden />
          <div className="flex-1">
            <TrainingRenderer content={[b]} compact />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function TrainingLessonSections({ content }: { content: unknown }) {
  const blocks = (Array.isArray(content) ? content : []) as AnyBlock[];
  const sections = splitLessonSections(blocks);

  if (!sections.length) {
    return <TrainingRenderer content={blocks} compact />;
  }

  return (
    <div className="space-y-2">
      {sections.map((sec) => {
        const kind = normSectionKey(sec.title);
        if (kind === "watch") {
          const hasVideo = sec.blocks.some((b) => b.type === "trainingVideo" && (b.props as { embedUrl?: string })?.embedUrl);
          return (
            <SectionShell key={sec.key} variant="watch" title={sec.title || "Watch"} icon={<Video className="size-4" />}>
              {hasVideo ? (
                <TrainingRenderer content={sec.blocks} compact />
              ) : (
                <div className="flex aspect-video w-full flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-border bg-muted/30 text-muted-foreground">
                  <CirclePlay className="size-10 opacity-60" />
                  <p className="text-sm font-medium">Video coming soon</p>
                </div>
              )}
            </SectionShell>
          );
        }
        if (kind === "deep") {
          return (
            <SectionShell key={sec.key} variant="deep" title={sec.title || "Deep dive"} icon={<Lightbulb className="size-4" />}>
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
              <ul className="space-y-4">
                {sec.blocks.map((b, i) => (
                  <li key={b.id || i} className="flex gap-3 text-[17px] leading-7">
                    <X className="mt-1 size-5 shrink-0 text-amber-700" aria-hidden />
                    <div className="flex-1 [&_strong]:font-semibold">
                      <TrainingRenderer content={[b]} compact />
                    </div>
                  </li>
                ))}
              </ul>
            </SectionShell>
          );
        }
        return (
          <SectionShell key={sec.key} variant="default" title={sec.title} icon={<Lightbulb className="size-4" />}>
            <TrainingRenderer content={sec.blocks} compact />
          </SectionShell>
        );
      })}
    </div>
  );
}

export function TrainingKeyIdeaCard({ summary }: { summary: string }) {
  if (!summary.trim()) return null;
  return (
    <div className="mb-10 flex gap-4 rounded-2xl border border-sky-500/25 bg-sky-500/8 py-5 pl-5 pr-6 border-l-4 border-l-sky-500">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-lg" aria-hidden>
        💡
      </span>
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-sky-800 dark:text-sky-200">Key idea</p>
        <p className="mt-1 text-[17px] leading-7 text-foreground">{summary}</p>
      </div>
    </div>
  );
}