import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { MessageSquare, Flag, Trash2, Check, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { HubMentionTextarea, useMentionDraft } from "@/components/hub-mention-textarea";
import { renderMentionText } from "@/lib/mention-display";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { scrollToLessonHeading } from "@/lib/lesson-heading";
import {
  applyCommentAnchors,
  clearCommentAnchors,
  commentsByBlockId,
  flashCommentAnchor,
} from "@/lib/lesson-comment-anchors";

export type LessonCommentRow = {
  id: string;
  body: string;
  anchorHeadingId: string;
  anchorLabel: string;
  anchorBlockId: string;
  anchorStart: number | null;
  anchorEnd: number | null;
  anchorQuote: string;
  parentCommentId: string | null;
  detached: boolean;
  authorId: string;
  authorName: string;
  resolved: boolean;
  createdAt: string;
  mentions: { userId: string; displayNameSnapshot: string }[];
};

type SelAnchor = {
  blockId: string;
  start: number;
  end: number;
  quote: string;
  rect: DOMRect;
};

type ThreadAnchor = { commentId: string; rect: DOMRect };

const LessonCommentsCtx = createContext<{
  openPanel: () => void;
  scrollToComment: (id: string) => void;
} | null>(null);

export function useLessonCommentsUi() {
  return useContext(LessonCommentsCtx);
}

function blockIdFromNode(node: Node | null): string | null {
  let el = node instanceof HTMLElement ? node : node?.parentElement;
  while (el) {
    const outer = el.closest("[data-id]") as HTMLElement | null;
    if (outer?.dataset.id) return outer.dataset.id;
    el = el.parentElement;
  }
  return null;
}

function offsetInBlock(blockId: string, range: Range): { start: number; end: number } | null {
  const block = document.querySelector(`[data-id="${blockId}"]`);
  if (!block) return null;
  const pre = document.createRange();
  pre.selectNodeContents(block);
  pre.setEnd(range.startContainer, range.startOffset);
  const start = pre.toString().length;
  pre.setEnd(range.endContainer, range.endOffset);
  const end = pre.toString().length;
  return { start, end };
}

function formatCommentTime(iso: string) {
  try {
    return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(
      new Date(iso),
    );
  } catch {
    return "";
  }
}

function authorInitial(name: string) {
  return (name.trim()[0] || "?").toUpperCase();
}

export function TrainingLessonCommentProvider({
  pageId,
  lessonRootSelector = ".training-learner-read",
  children,
}: {
  pageId: string;
  lessonRootSelector?: string;
  children: ReactNode;
}) {
  const qc = useQueryClient();
  const { can, effective } = useAuth();
  const userId = effective?.id;
  const canResolve = can("training.edit");
  const [panelOpen, setPanelOpen] = useState(false);
  const [showResolved, setShowResolved] = useState(false);
  const [threadAnchor, setThreadAnchor] = useState<ThreadAnchor | null>(null);
  const [sel, setSel] = useState<SelAnchor | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const [marginBubbles, setMarginBubbles] = useState<{ blockId: string; top: number; count: number }[]>([]);
  const draft = useMentionDraft();
  const rootRef = useRef<HTMLDivElement>(null);
  const railRef = useRef<HTMLDivElement>(null);

  const list = useQuery({
    queryKey: ["training", "page-comments", pageId],
    queryFn: () => api<{ comments: LessonCommentRow[] }>(`/api/training/pages/${pageId}/comments`),
    enabled: Boolean(pageId),
  });

  const comments = list.data?.comments ?? [];
  const roots = useMemo(() => comments.filter((c) => !c.parentCommentId), [comments]);
  const replies = useMemo(() => {
    const map = new Map<string, LessonCommentRow[]>();
    for (const c of comments) {
      if (!c.parentCommentId) continue;
      const arr = map.get(c.parentCommentId) ?? [];
      arr.push(c);
      map.set(c.parentCommentId, arr);
    }
    return map;
  }, [comments]);

  const post = useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      api(`/api/training/pages/${pageId}/comments`, { method: "POST", body: JSON.stringify(payload) }),
    onSuccess: () => {
      draft.reset();
      setComposerOpen(false);
      setSel(null);
      void qc.invalidateQueries({ queryKey: ["training", "page-comments", pageId] });
      toast.success("Comment added", { id: "training-comment-post" });
    },
    onError: (e: Error) => toast.error(e.message, { id: "training-comment-post" }),
  });

  const resolve = useMutation({
    mutationFn: ({ id, resolved }: { id: string; resolved: boolean }) =>
      api(`/api/training/page-comments/${id}/resolve`, { method: "PATCH", body: JSON.stringify({ resolved }) }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["training", "page-comments", pageId] }),
  });

  const del = useMutation({
    mutationFn: (id: string) => api(`/api/training/page-comments/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      setThreadAnchor(null);
      void qc.invalidateQueries({ queryKey: ["training", "page-comments", pageId] });
    },
  });

  const openThreadAt = useCallback((commentId: string, rect?: DOMRect) => {
    if (rect) setThreadAnchor({ commentId, rect });
    else {
      const mark = document.querySelector(`mark.training-comment-anchor[data-comment-id="${commentId}"]`);
      const r = mark?.getBoundingClientRect();
      if (r) setThreadAnchor({ commentId, rect: r });
      else setThreadAnchor({ commentId, rect: new DOMRect(window.innerWidth / 2, 120, 0, 0) });
    }
  }, []);

  const commentsKey = useMemo(() => `${comments.length}:${showResolved}:${comments.map((c) => c.id).join(",")}`, [comments, showResolved]);

  const updateMarginBubbles = useCallback(() => {
    const root = rootRef.current?.querySelector(lessonRootSelector);
    const rail = railRef.current;
    if (!root || !rail) return;
    const byBlock = commentsByBlockId(comments, showResolved);
    const railRect = rail.getBoundingClientRect();
    const next: { blockId: string; top: number; count: number }[] = [];
    for (const [blockId, count] of byBlock) {
      const block = root.querySelector(`[data-id="${blockId}"]`);
      if (!block) continue;
      const br = block.getBoundingClientRect();
      next.push({ blockId, top: br.top - railRect.top + 4, count });
    }
    setMarginBubbles((prev) => {
      if (
        prev.length === next.length &&
        prev.every(
          (p, i) =>
            p.blockId === next[i]?.blockId &&
            p.count === next[i]?.count &&
            Math.abs(p.top - (next[i]?.top ?? 0)) < 2,
        )
      ) {
        return prev;
      }
      return next;
    });
  }, [comments, lessonRootSelector, showResolved]);

  useLayoutEffect(() => {
    const root = rootRef.current?.querySelector(lessonRootSelector);
    if (!root) return;
    applyCommentAnchors(root, comments, { showResolved });
    updateMarginBubbles();
    return () => clearCommentAnchors(root);
  }, [commentsKey, lessonRootSelector, comments, showResolved, updateMarginBubbles]);

  useLayoutEffect(() => {
    const root = rootRef.current?.querySelector(lessonRootSelector);
    if (!root) return;
    const onMarkClick = (e: Event) => {
      const t = e.target as HTMLElement;
      const mark = t.closest("mark.training-comment-anchor") as HTMLElement | null;
      if (!mark?.dataset.commentId) return;
      e.preventDefault();
      e.stopPropagation();
      openThreadAt(mark.dataset.commentId, mark.getBoundingClientRect());
    };
    root.addEventListener("click", onMarkClick);
    return () => root.removeEventListener("click", onMarkClick);
  }, [lessonRootSelector, openThreadAt]);

  useEffect(() => {
    let raf = 0;
    const schedule = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => updateMarginBubbles());
    };
    window.addEventListener("resize", schedule);
    const root = rootRef.current?.querySelector(lessonRootSelector);
    const main = root?.closest("main");
    main?.addEventListener("scroll", schedule, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", schedule);
      main?.removeEventListener("scroll", schedule);
    };
  }, [lessonRootSelector, updateMarginBubbles]);

  const onMouseUp = useCallback(() => {
    if (composerOpen) return;
    const root = rootRef.current?.querySelector(lessonRootSelector);
    const selection = window.getSelection();
    if (!root || !selection || selection.isCollapsed) {
      setSel(null);
      return;
    }
    const range = selection.getRangeAt(0);
    if (!root.contains(range.commonAncestorContainer)) {
      setSel(null);
      return;
    }
    const quote = selection.toString().trim();
    if (quote.length < 2) {
      setSel(null);
      return;
    }
    const blockId = blockIdFromNode(range.commonAncestorContainer);
    if (!blockId) {
      setSel(null);
      return;
    }
    const off = offsetInBlock(blockId, range);
    if (!off) return;
    const rect = range.getBoundingClientRect();
    setSel({ blockId, start: off.start, end: off.end, quote, rect });
  }, [composerOpen, lessonRootSelector]);

  const submitInline = () => {
    const payload = draft.buildPayload(1);
    if (!payload || !sel) return;
    post.mutate({
      body: payload.message,
      mentions: payload.mentions,
      anchorBlockId: sel.blockId,
      anchorStart: sel.start,
      anchorEnd: sel.end,
      anchorQuote: sel.quote,
    });
  };

  const openCount = roots.filter((c) => !c.resolved).length;
  const activeThreadId = threadAnchor?.commentId ?? null;

  const ctx = useMemo(
    () => ({
      openPanel: () => setPanelOpen(true),
      scrollToComment: (id: string) => {
        const c = comments.find((x) => x.id === id);
        if (c?.anchorHeadingId) scrollToLessonHeading(c.anchorHeadingId);
        setPanelOpen(false);
        window.setTimeout(() => {
          flashCommentAnchor(id);
          openThreadAt(id);
        }, 200);
      },
    }),
    [comments, openThreadAt],
  );

  return (
    <LessonCommentsCtx.Provider value={ctx}>
      <div ref={rootRef} className="relative" onMouseUp={onMouseUp}>
        <div ref={railRef} className="relative pr-10">
          {children}
          <div className="pointer-events-none absolute right-0 top-0 h-full w-8" aria-hidden>
            {marginBubbles.map((b) => (
              <button
                key={b.blockId}
                type="button"
                style={{ top: b.top }}
                className="pointer-events-auto absolute right-0 flex size-7 items-center justify-center rounded-full border border-border bg-background text-xs shadow-sm hover:bg-muted/40"
                title={`${b.count} comment${b.count === 1 ? "" : "s"}`}
                onClick={() => {
                  const match = roots.find((r) => r.anchorBlockId === b.blockId);
                  if (match) ctx.scrollToComment(match.id);
                }}
              >
                💬
                <span className="sr-only">{b.count}</span>
              </button>
            ))}
          </div>
        </div>
        {sel && !composerOpen ? (
          <SelectionToolbar
            rect={sel.rect}
            onComment={() => {
              setComposerOpen(true);
              draft.reset();
            }}
          />
        ) : null}
        {sel && composerOpen ? (
          <InlineComposer
            pageId={pageId}
            rect={sel.rect}
            quote={sel.quote}
            draft={draft}
            onCancel={() => {
              setComposerOpen(false);
              setSel(null);
            }}
            onSubmit={submitInline}
            pending={post.isPending}
          />
        ) : null}
        {activeThreadId ? (
          <ThreadPopover
            pageId={pageId}
            anchor={threadAnchor}
            thread={comments.find((c) => c.id === activeThreadId)}
            replies={replies.get(activeThreadId) ?? []}
            onClose={() => setThreadAnchor(null)}
            canResolve={canResolve}
            canDelete={(c) => c.authorId === userId || can("training.edit")}
            onResolve={(resolved) => resolve.mutate({ id: activeThreadId, resolved })}
            onDelete={(id) => del.mutate(id)}
            onReply={(body, mentions) =>
              post.mutate({
                body,
                mentions,
                parentCommentId: activeThreadId,
                anchorBlockId: comments.find((c) => c.id === activeThreadId)?.anchorBlockId ?? "",
                anchorQuote: comments.find((c) => c.id === activeThreadId)?.anchorQuote ?? "",
              })
            }
          />
        ) : null}
      </div>

      {panelOpen ? (
        <aside className="fixed right-0 top-0 z-[60] flex h-svh w-[min(100vw,400px)] flex-col border-l border-border bg-background shadow-xl">
          <div className="flex items-center justify-between border-b px-4 py-3">
            <p className="text-sm font-semibold">Comments ({openCount} open)</p>
            <div className="flex items-center gap-2">
              <label className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <input type="checkbox" checked={showResolved} onChange={(e) => setShowResolved(e.target.checked)} />
                Show resolved
              </label>
              <Button type="button" variant="ghost" size="sm" className="h-8" onClick={() => setPanelOpen(false)}>
                Close
              </Button>
            </div>
          </div>
          <CommentThreadList roots={roots} replies={replies} showResolved={showResolved} onSelect={ctx.scrollToComment} />
        </aside>
      ) : null}
    </LessonCommentsCtx.Provider>
  );
}

function SelectionToolbar({ rect, onComment }: { rect: DOMRect; onComment: () => void }) {
  return (
    <div
      className="fixed z-50 flex -translate-x-1/2 -translate-y-full rounded-lg border border-border bg-card px-1 py-0.5 shadow-md"
      style={{ left: rect.left + rect.width / 2, top: rect.top - 8 }}
    >
      <Button type="button" variant="ghost" size="sm" className="h-7 gap-1 px-2 text-xs" onClick={onComment}>
        <MessageSquare className="size-3.5" />
        Comment
      </Button>
    </div>
  );
}

function InlineComposer({
  pageId,
  rect,
  quote,
  draft,
  onCancel,
  onSubmit,
  pending,
}: {
  pageId: string;
  rect: DOMRect;
  quote: string;
  draft: ReturnType<typeof useMentionDraft>;
  onCancel: () => void;
  onSubmit: () => void;
  pending: boolean;
}) {
  return (
    <div
      className="fixed z-50 w-72 rounded-xl border border-border bg-card p-3 shadow-lg"
      style={{ left: Math.min(rect.right, window.innerWidth - 300), top: rect.bottom + 8 }}
    >
      <p className="mb-2 line-clamp-2 border-l-2 border-amber-400/80 pl-2 text-[11px] text-muted-foreground">{quote}</p>
      <HubMentionTextarea
        scope="training_page"
        recordId={pageId}
        value={draft.value}
        onValueChange={draft.setValue}
        mentionRefs={draft.mentionRefs}
        onMentionRefsChange={draft.setMentionRefs}
        placeholder="Add a comment… Use @ to mention"
        className="min-h-[72px] text-sm"
      />
      <div className="mt-2 flex justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" className="h-7" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="button" size="sm" className="h-7" disabled={pending} onClick={onSubmit}>
          {pending ? <Loader2 className="size-3.5 animate-spin" /> : "Post"}
        </Button>
      </div>
    </div>
  );
}

function ThreadPopover({
  pageId,
  anchor,
  thread,
  replies,
  onClose,
  canResolve,
  canDelete,
  onResolve,
  onDelete,
  onReply,
}: {
  pageId: string;
  anchor: ThreadAnchor | null;
  thread?: LessonCommentRow;
  replies: LessonCommentRow[];
  onClose: () => void;
  canResolve: boolean;
  canDelete: (c: LessonCommentRow) => boolean;
  onResolve: (resolved: boolean) => void;
  onDelete: (id: string) => void;
  onReply: (body: string, mentions: { userId: string }[]) => void;
}) {
  const draft = useMentionDraft();
  if (!thread || !anchor) return null;
  const left = Math.min(anchor.rect.right + 12, window.innerWidth - 340);
  const top = Math.max(72, anchor.rect.top);
  return (
    <aside
      className="fixed z-[70] w-80 rounded-2xl border border-border bg-card p-3 shadow-xl"
      style={{ left, top }}
    >
      <div className="mb-2 flex items-start justify-between gap-2">
        <p className="text-xs font-medium">{thread.authorName}</p>
        <button type="button" className="text-xs text-muted-foreground hover:text-foreground" onClick={onClose}>
          Close
        </button>
      </div>
      {thread.anchorQuote ? (
        <p className="mb-2 line-clamp-3 border-l-2 border-muted-foreground/40 pl-2 text-[11px] text-muted-foreground">
          {thread.anchorQuote}
        </p>
      ) : null}
      <p className="text-sm">{renderMentionText(thread.body, thread.mentions)}</p>
      {thread.detached ? <p className="mt-1 text-[10px] text-amber-700">Detached from edited text</p> : null}
      <div className="mt-2 max-h-40 space-y-2 overflow-y-auto border-t pt-2">
        {replies.map((r) => (
          <div key={r.id} className="text-xs">
            <span className="font-medium">{r.authorName}: </span>
            {renderMentionText(r.body, r.mentions)}
          </div>
        ))}
      </div>
      <HubMentionTextarea
        scope="training_page"
        recordId={pageId}
        value={draft.value}
        onValueChange={draft.setValue}
        mentionRefs={draft.mentionRefs}
        onMentionRefsChange={draft.setMentionRefs}
        className="mt-2 min-h-[60px] text-xs"
        placeholder="Reply… @mention"
      />
      <div className="mt-2 flex gap-1">
        <Button
          type="button"
          size="sm"
          className="h-7 text-xs"
          onClick={() => {
            const p = draft.buildPayload(1);
            if (p) onReply(p.message, p.mentions);
            draft.reset();
          }}
        >
          Reply
        </Button>
        {canResolve ? (
          <Button type="button" variant="outline" size="sm" className="h-7 px-2" onClick={() => onResolve(!thread.resolved)}>
            <Check className="size-3.5" />
          </Button>
        ) : null}
        {canDelete(thread) ? (
          <Button type="button" variant="ghost" size="sm" className="h-7 px-2" onClick={() => onDelete(thread.id)}>
            <Trash2 className="size-3.5" />
          </Button>
        ) : null}
      </div>
    </aside>
  );
}

function CommentThreadList({
  roots,
  replies,
  showResolved,
  onSelect,
}: {
  roots: LessonCommentRow[];
  replies: Map<string, LessonCommentRow[]>;
  showResolved: boolean;
  onSelect: (id: string) => void;
}) {
  const visible = roots.filter((c) => showResolved || !c.resolved);
  return (
    <ul className="flex-1 space-y-2 overflow-y-auto px-4 py-3">
      {visible.map((c) => (
        <li key={c.id}>
          <button
            type="button"
            className={cn("w-full rounded-lg border border-border p-3 text-left text-sm hover:bg-muted/30", c.resolved && "opacity-70")}
            onClick={() => onSelect(c.id)}
          >
            {c.anchorQuote ? (
              <p className="line-clamp-2 border-l-2 border-muted-foreground/50 pl-2 text-[11px] text-muted-foreground">
                {c.anchorQuote}
              </p>
            ) : null}
            <p className="mt-2 line-clamp-3 text-sm">{renderMentionText(c.body, c.mentions)}</p>
            <div className="mt-2 flex items-center gap-2 text-[11px] text-muted-foreground">
              <span className="flex size-6 items-center justify-center rounded-full bg-primary/15 text-[10px] font-semibold text-primary">
                {authorInitial(c.authorName)}
              </span>
              <span className="font-medium text-foreground">{c.authorName}</span>
              <span>·</span>
              <span>{formatCommentTime(c.createdAt)}</span>
              {(replies.get(c.id)?.length ?? 0) > 0 ? (
                <span className="ml-auto">{replies.get(c.id)!.length} replies</span>
              ) : null}
            </div>
          </button>
        </li>
      ))}
    </ul>
  );
}

export function LessonCommentsBottomButton({ pageId }: { pageId: string }) {
  const ui = useLessonCommentsUi();
  const list = useQuery({
    queryKey: ["training", "page-comments", pageId],
    queryFn: () => api<{ comments: LessonCommentRow[] }>(`/api/training/pages/${pageId}/comments`),
    enabled: Boolean(pageId),
  });
  const openCount = (list.data?.comments ?? []).filter((c) => !c.resolved && !c.parentCommentId).length;
  return (
    <Button type="button" variant="outline" size="sm" className="h-8 gap-1.5 px-2 text-xs" onClick={() => ui?.openPanel()}>
      <MessageSquare className="size-3.5" />
      Comments
      {openCount > 0 ? <span className="rounded-full bg-primary/15 px-1.5 text-[10px] font-semibold text-primary">{openCount}</span> : null}
    </Button>
  );
}

export function LessonReportButton({ onClick }: { onClick: () => void }) {
  return (
    <Button type="button" variant="ghost" size="sm" className="h-8 w-8 px-0" title="Report issue" onClick={onClick}>
      <Flag className="size-3.5" />
    </Button>
  );
}