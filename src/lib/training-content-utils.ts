type BlockLike = { type?: string; content?: unknown; children?: BlockLike[]; props?: Record<string, unknown> };

export function blockPlainText(block: BlockLike): string {
  const content = block.content;
  if (!content || !Array.isArray(content)) return "";
  return content
    .map((c) => {
      if (typeof c === "string") return c;
      if (c && typeof c === "object" && "text" in c) return String((c as { text: string }).text);
      return "";
    })
    .join("")
    .trim();
}

function isEmptyBlock(block: BlockLike): boolean {
  const t = block.type;
  if (t === "paragraph") return !blockPlainText(block);
  if (t === "heading") return !blockPlainText(block);
  return false;
}

export function stripEmptyBlocks(blocks: unknown[]): unknown[] {
  if (!Array.isArray(blocks)) return [];
  const trimmed = (blocks as BlockLike[]).filter((b) => !isEmptyBlock(b));
  const out: BlockLike[] = [];
  let lastWasEmpty = false;
  for (const b of trimmed) {
    const empty = isEmptyBlock(b);
    if (empty && lastWasEmpty) continue;
    out.push(b);
    lastWasEmpty = empty;
  }
  while (out.length && isEmptyBlock(out[0]!)) out.shift();
  while (out.length && isEmptyBlock(out[out.length - 1]!)) out.pop();
  return out;
}

export type LessonHeading = { id: string; level: number; text: string };

export function extractLessonHeadings(blocks: unknown[]): LessonHeading[] {
  const headings: LessonHeading[] = [];
  if (!Array.isArray(blocks)) return headings;
  for (const raw of blocks) {
    const b = raw as BlockLike;
    if (b.type !== "heading") continue;
    const level = Number(b.props?.level) || 1;
    const text = blockPlainText(b);
    if (!text) continue;
    const id = String((b as { id?: string }).id || text.toLowerCase().replace(/\s+/g, "-"));
    headings.push({ id, level, text });
  }
  return headings;
}

export function pluralize(n: number, one: string, many: string) {
  return n === 1 ? `1 ${one}` : `${n} ${many}`;
}