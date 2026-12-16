import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { MessageSquare, Flag, Trash2, Check } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { HubMentionTextarea, useMentionDraft } from "@/components/hub-mention-textarea";
import { renderMentionText } from "@/lib/mention-display";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { scrollToLessonHeading } from "@/lib/lesson-heading";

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

export function TrainingLessonCommentProvider({
  pageId,
  lessonRootSelector = ".training-learner-read",
  children,
  bottomActions,
}: {
  pageId: string;
  lessonRootSelector?: string;
  children: ReactNode;
  bottomActions?: ReactNode;
}) {
  const qc = useQueryClient();
  const { can, effective } = useAuth();
  const userId = effective?.id;
  const canResolve = can("training.edit");
  const [panelOpen, setPanelOpen] = useState(false);
  const [activeThread, setActiveThread] = useState<string | null>(null);
  const [sel, setSel] = useState<SelAnchor | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const draft = useMentionDraft();
  const rootRef = useRef<HTMLDivElement>(null);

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
      toast.success("Comment added");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const resolve = useMutation({
    mutationFn: ({ id, resolved }: { id: string; resolved: boolean }) =>
      api(`/api/training/page-comments/${id}/resolve`, { method: "PATCH", body: JSON.stringify({ resolved }) }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["training", "page-comments", pageId] }),
  });

  const del = useMutation({
    mutationFn: (id: string) => api(`/api/training/page-comments/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      setActiveThread(null);
      void qc.invalidateQueries({ queryKey: ["training", "page-comments", pageId] });
    },
  });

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

  useEffect(() => {
    const root = rootRef.current?.querySelector(lessonRootSelector);
    if (!root) return;
    for (const c of comments) {
      if (c.resolved || !c.anchorBlockId || c.anchorStart == null || c.anchorEnd == null) continue;
      if (c.detached) continue;
      const block = root.querySelector(`[data-id="${c.anchorBlockId}"]`);
      if (!block) continue;
    }
  }, [comments, lessonRootSelector]);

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

  const ctx = useMemo(
    () => ({
      openPanel: () => setPanelOpen(true),
      scrollToComment: (id: string) => {
        const c = comments.find((x) => x.id === id);
        if (c?.anchorHeadingId) scrollToLessonHeading(c.anchorHeadingId);
        setActiveThread(id);
      },
    }),
    [comments],
  );

  return (
    <LessonCommentsCtx.Provider value={ctx}>
      <div ref={rootRef} className="relative" onMouseUp={onMouseUp}>
        {children}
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
        {activeThread ? (
          <ThreadPopover
            thread={comments.find((c) => c.id === activeThread) ?? comments.find((c) => c.id === activeThread)}
            replies={replies.get(activeThread) ?? []}
            onClose={() => setActiveThread(null)}
            canResolve={canResolve}
            canDelete={(c) => c.authorId === userId || can("training.edit")}
            onResolve={(resolved) => resolve.mutate({ id: activeThread, resolved })}
            onDelete={(id) => del.mutate(id)}
            pageId={pageId}
            onReply={(body, mentions) =>
              post.mutate({
                body,
                mentions,
                parentCommentId: activeThread,
                anchorBlockId: comments.find((c) => c.id === activeThread)?.anchorBlockId ?? "",
                anchorQuote: comments.find((c) => c.id === activeThread)?.anchorQuote ?? "",
              })
            }
          />
        ) : null}
      </div>

      {bottomActions}

      <Sheet open={panelOpen} onOpenChange={setPanelOpen}>
        <SheetContent side="right" className="flex w-[min(100vw,400px)] flex-col p-0">
          <SheetHeader className="border-b px-4 py-3 text-left">
            <SheetTitle>Comments ({openCount} open)</SheetTitle>
          </SheetHeader>
          <CommentThreadList
            roots={roots}
            replies={replies}
            onSelect={(id: string) => {
              setPanelOpen(false);
              ctx.scrollToComment(id);
            }}
          />
        </SheetContent>
      </Sheet>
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
        placeholder="Add a comment…"
        className="min-h-[72px] text-sm"
      />
      <div className="mt-2 flex justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" className="h-7" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="button" size="sm" className="h-7" disabled={pending} onClick={onSubmit}>
          Post
        </Button>
      </div>
    </div>
  );
}

function ThreadPopover({
  pageId,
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
  if (!thread) return null;
  return (
    <aside className="fixed right-6 top-28 z-50 w-80 rounded-2xl border border-border bg-card p-3 shadow-xl">
      <div className="mb-2 flex items-start justify-between gap-2">
        <p className="text-xs font-medium">{thread.authorName}</p>
        <button type="button" className="text-xs text-muted-foreground hover:text-foreground" onClick={onClose}>
          Close
        </button>
      </div>
      <p className="text-sm">{renderMentionText(thread.body, thread.mentions)}</p>
      {thread.detached ? <p className="mt-1 text-[10px] text-amber-700">Detached from edited text</p> : null}
      <div className="mt-2 space-y-2 border-t pt-2">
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
        placeholder="Reply…"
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
  onSelect,
}: {
  roots: LessonCommentRow[];
  replies: Map<string, LessonCommentRow[]>;
  onSelect: (id: string) => void;
}) {
  return (
    <ul className="flex-1 space-y-2 overflow-y-auto px-4 py-3">
      {roots.map((c) => (
        <li key={c.id}>
          <button
            type="button"
            className={cn("w-full rounded-lg border border-border p-3 text-left text-sm hover:bg-muted/30", c.resolved && "opacity-60")}
            onClick={() => onSelect(c.id)}
          >
            <p className="text-xs font-medium">{c.authorName}</p>
            <p className="mt-1 line-clamp-2">{c.anchorQuote || c.anchorLabel || c.body}</p>
            {(replies.get(c.id)?.length ?? 0) > 0 ? (
              <p className="mt-1 text-[10px] text-muted-foreground">{replies.get(c.id)!.length} replies</p>
            ) : null}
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