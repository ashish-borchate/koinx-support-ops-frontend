import type { PartialBlock } from "@blocknote/core";
import type { TrainingSchema } from "./schema";
import { stripEmptyBlocks } from "@/lib/training-content-utils";
import { parseTrainingVideoInput } from "./video-embed";

type TrainingBlock = PartialBlock<
  TrainingSchema["blockSchema"],
  TrainingSchema["inlineContentSchema"],
  TrainingSchema["styleSchema"]
>;

function blockText(block: TrainingBlock): string {
  const content = block.content;
  if (!content || !Array.isArray(content)) return "";
  return content
    .map((c) => {
      if (typeof c === "string") return c;
      if (c && typeof c === "object" && "text" in c) return String((c as { text: string }).text);
      return "";
    })
    .join("");
}

function youtubeUrlFromParagraph(block: TrainingBlock): string | null {
  if (block.type !== "paragraph" || !Array.isArray(block.content)) return null;
  const parts = block.content;
  if (parts.length === 1) {
    const p = parts[0];
    if (p && typeof p === "object" && "type" in p) {
      const t = (p as { type: string }).type;
      if (t === "link" && "href" in p) {
        const href = String((p as { href?: string }).href || "");
        if (parseTrainingVideoInput(href)) return href;
      }
    }
  }
  const text = blockText(block).trim();
  if (text && parseTrainingVideoInput(text)) return text;
  return null;
}

function embedYoutubeParagraphs(blocks: TrainingBlock[]): TrainingBlock[] {
  return blocks.map((b) => {
    const children = b.children as TrainingBlock[] | undefined;
    if (children?.length) {
      return { ...b, children: embedYoutubeParagraphs(children) };
    }
    const url = youtubeUrlFromParagraph(b);
    if (!url) return b;
    const parsed = parseTrainingVideoInput(url);
    if (!parsed) return b;
    return {
      id: b.id,
      type: "trainingVideo",
      props: {
        inputUrl: url,
        embedUrl: parsed.embedUrl,
        startSeconds: 0,
        caption: "",
      },
    } as TrainingBlock;
  });
}

function isSummaryDuplicate(block: TrainingBlock, summary60s: string): boolean {
  if (block.type !== "trainingCallout") return false;
  const t = blockText(block).trim();
  if (!t) return false;
  const norm = summary60s.trim();
  if (!norm) return t.toLowerCase().includes("in 60 seconds");
  return t.includes(norm) || t.toLowerCase().startsWith("in 60 seconds:");
}

function isMissingScreenshotWarning(block: TrainingBlock): boolean {
  if (block.type !== "trainingCallout") return false;
  const v = (block.props as { variant?: string })?.variant;
  const t = blockText(block);
  return v === "warning" && t.includes("Screenshot missing:");
}

export function prepareLearnerContent(raw: unknown, summary60s: string, showEditorWarnings: boolean): TrainingBlock[] {
  if (!Array.isArray(raw) || raw.length === 0) return [];
  const blocks = raw as TrainingBlock[];
  let skippedFirstSummary = false;
  const filtered = blocks.filter((b) => {
    if (!showEditorWarnings && isMissingScreenshotWarning(b)) return false;
    if (!skippedFirstSummary && isSummaryDuplicate(b, summary60s)) {
      skippedFirstSummary = true;
      return false;
    }
    return true;
  });
  const stripped = stripEmptyBlocks(filtered) as TrainingBlock[];
  if (showEditorWarnings) return stripped;
  return embedYoutubeParagraphs(stripped);
}