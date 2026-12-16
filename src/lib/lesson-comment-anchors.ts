import type { LessonCommentRow } from "@/components/training/training-lesson-inline-comments";

const MARK_CLASS = "training-comment-anchor";

function textOffsetsToRange(block: Element, start: number, end: number): Range | null {
  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  let pos = 0;
  let startNode: Text | null = null;
  let startOff = 0;
  let endNode: Text | null = null;
  let endOff = 0;
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    const len = node.data.length;
    if (!startNode && pos + len > start) {
      startNode = node;
      startOff = start - pos;
    }
    if (pos + len >= end) {
      endNode = node;
      endOff = end - pos;
      break;
    }
    pos += len;
  }
  if (!startNode || !endNode) return null;
  const range = document.createRange();
  range.setStart(startNode, Math.max(0, startOff));
  range.setEnd(endNode, Math.max(0, endOff));
  return range;
}

function wrapRange(range: Range, commentId: string, title?: string) {
  try {
    const mark = document.createElement("mark");
    mark.className = MARK_CLASS;
    mark.dataset.commentId = commentId;
    if (title) mark.title = title;
    mark.setAttribute("role", "button");
    mark.tabIndex = 0;
    range.surroundContents(mark);
    return mark;
  } catch {
    const text = range.toString();
    if (!text) return null;
    const mark = document.createElement("mark");
    mark.className = MARK_CLASS;
    mark.dataset.commentId = commentId;
    if (title) mark.title = title;
    mark.setAttribute("role", "button");
    mark.tabIndex = 0;
    mark.textContent = text;
    range.deleteContents();
    range.insertNode(mark);
    return mark;
  }
}

export function clearCommentAnchors(root: Element) {
  root.querySelectorAll(`mark.${MARK_CLASS}`).forEach((mark) => {
    const parent = mark.parentNode;
    if (!parent) return;
    parent.replaceChild(document.createTextNode(mark.textContent || ""), mark);
    parent.normalize();
  });
}

export function applyCommentAnchors(
  root: Element,
  comments: LessonCommentRow[],
  opts: { showResolved: boolean },
) {
  clearCommentAnchors(root);
  for (const c of comments) {
    if (c.detached) continue;
    if (c.resolved && !opts.showResolved) continue;
    if (!c.anchorBlockId || c.anchorStart == null || c.anchorEnd == null) continue;
    const block = root.querySelector(`[data-id="${c.anchorBlockId}"]`);
    if (!block) continue;
    const range = textOffsetsToRange(block, c.anchorStart, c.anchorEnd);
    if (!range || !range.toString().trim()) continue;
    const mark = wrapRange(range, c.id, c.anchorQuote || c.body.slice(0, 120));
    if (mark && c.resolved) mark.classList.add("is-resolved");
  }
}

export function flashCommentAnchor(commentId: string) {
  const el = document.querySelector(`mark.${MARK_CLASS}[data-comment-id="${commentId}"]`);
  if (!el) return;
  el.scrollIntoView({ behavior: "smooth", block: "center" });
  el.classList.add("training-comment-flash");
  window.setTimeout(() => el.classList.remove("training-comment-flash"), 2000);
}

export function commentsByBlockId(comments: LessonCommentRow[], showResolved: boolean) {
  const map = new Map<string, number>();
  for (const c of comments) {
    if (c.parentCommentId) continue;
    if (c.detached) continue;
    if (c.resolved && !showResolved) continue;
    if (!c.anchorBlockId) continue;
    map.set(c.anchorBlockId, (map.get(c.anchorBlockId) || 0) + 1);
  }
  return map;
}