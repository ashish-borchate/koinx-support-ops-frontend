import type { LessonHeading } from "@/lib/training-content-utils";
import { blockPlainText } from "@/lib/training-content-utils";

export function lessonHeadingDomId(text: string) {
  return text.toLowerCase().replace(/\s+/g, "-");
}

export function scrollToLessonHeading(id: string) {
  const el = document.querySelector(`[data-lesson-heading="${id}"]`);
  if (!el) return;
  const top = el.getBoundingClientRect().top + window.scrollY - 96;
  window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
}

type BlockLike = { type?: string; props?: Record<string, unknown>; children?: BlockLike[] };

function calloutText(block: BlockLike): string {
  return blockPlainText(block);
}

function collectCallouts(blocks: unknown[], out: { text: string; variant: string }[]) {
  if (!Array.isArray(blocks)) return;
  for (const raw of blocks) {
    const b = raw as BlockLike;
    if (b.type === "trainingCallout") {
      const text = calloutText(b);
      if (text) out.push({ text, variant: String(b.props?.variant || "info") });
    }
    if (b.children?.length) collectCallouts(b.children, out);
  }
}

function firstKeyIdeaFromContent(content: unknown): string {
  const callouts: { text: string; variant: string }[] = [];
  if (Array.isArray(content)) collectCallouts(content, callouts);
  const strip = (t: string) => t.replace(/^in\s*60\s*seconds:\s*/i, "").trim() || t;
  for (const c of callouts) {
    if (/in\s*60\s*seconds/i.test(c.text)) return strip(c.text);
  }
  for (const c of callouts) {
    if (c.variant === "info" || c.variant === "warning") return strip(c.text);
  }
  return callouts[0] ? strip(callouts[0].text) : "";
}

/** Key idea card: published body callout first (stays in sync after edit), then legacy `summary60s` field. */
export function keyIdeaDisplaySummary(summary60s: string, content: unknown): string {
  return firstKeyIdeaFromContent(content) || summary60s.trim();
}

export function extractLessonSectionHeadings(blocks: unknown[]): LessonHeading[] {
  const headings: LessonHeading[] = [];
  if (!Array.isArray(blocks)) return headings;
  for (const raw of blocks) {
    const b = raw as BlockLike;
    if (b.type !== "heading") continue;
    const level = Number(b.props?.level) || 1;
    if (level !== 2) continue;
    const text = blockPlainText(b);
    if (!text) continue;
    headings.push({ id: lessonHeadingDomId(text), level, text });
  }
  return headings;
}