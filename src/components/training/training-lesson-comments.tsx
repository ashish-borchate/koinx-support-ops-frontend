import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { MessageSquarePlus, Check } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { HubMentionTextarea, useMentionDraft } from "@/components/hub-mention-textarea";
import { renderMentionText } from "@/lib/mention-display";
import type { LessonHeading } from "@/lib/training-content-utils";
import { scrollToLessonHeading } from "@/lib/lesson-heading";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { TrainingFeedbackTypeChip } from "@/components/training/training-pace-chip";

type CommentRow = {
  id: string;
  body: string;
  anchorHeadingId: string;
  anchorLabel: string;
  authorName: string;
  resolved: boolean;
  feedbackType?: string;
  workflowStatus?: string;
  createdAt: string;
  mentions: { userId: string; displayNameSnapshot: string }[];
};

export function TrainingLessonComments({
  pageId,
  headings,
}: {
  pageId: string;
  headings: LessonHeading[];
}) {
  const qc = useQueryClient();
  const { can } = useAuth();
  const canResolve = can("training.edit");
  const [open, setOpen] = useState(false);
  const [anchorId, setAnchorId] = useState("");
  const [feedbackType, setFeedbackType] = useState<"doubt" | "problem" | "suggestion">("doubt");
  const draft = useMentionDraft();

  const list = useQuery({
    queryKey: ["training", "page-comments", pageId],
    queryFn: () => api<{ comments: CommentRow[] }>(`/api/training/pages/${pageId}/comments`),
    enabled: Boolean(pageId),
  });

  const post = useMutation({
    mutationFn: (payload: {
      body: string;
      feedbackType: string;
      mentions: { userId: string }[];
      anchorHeadingId: string;
      anchorLabel: string;
    }) => api(`/api/training/pages/${pageId}/comments`, { method: "POST", body: JSON.stringify(payload) }),
    onSuccess: () => {
      draft.reset();
      setAnchorId("");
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

  const comments = list.data?.comments ?? [];
  const openCount = comments.filter((c) => !c.resolved).length;

  function submit() {
    const payload = draft.buildPayload(1);
    if (!payload) return;
    const heading = headings.find((h) => h.id === anchorId);
    post.mutate({
      body: payload.message,
      feedbackType,
      mentions: payload.mentions,
      anchorHeadingId: anchorId,
      anchorLabel: heading?.text || "",
    });
  }

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button type="button" variant="outline" size="sm" className="h-8 gap-1.5 px-2 text-xs">
          <MessageSquarePlus className="size-3.5" />
          Comments
          {openCount > 0 ? <span className="rounded-full bg-primary/15 px-1.5 text-[10px] font-semibold text-primary">{openCount}</span> : null}
        </Button>
      </SheetTrigger>
      <SheetContent side="right" className="flex w-[min(100vw,380px)] flex-col p-0">
        <SheetHeader className="border-b border-border px-4 py-3 text-left">
          <SheetTitle className="text-base">Lesson comments</SheetTitle>
          <p className="text-xs text-muted-foreground">Use @ to mention teammates. Separate from Report issue.</p>
        </SheetHeader>
        <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3">
          {list.isLoading ? <p className="text-sm text-muted-foreground">Loading…</p> : null}
          {!list.isLoading && !comments.length ? (
            <p className="text-sm text-muted-foreground">No comments yet. Add a note on a section below.</p>
          ) : null}
          {comments.map((c) => (
            <div key={c.id} className={cn("rounded-lg border border-border p-3 text-sm", c.resolved && "opacity-60")}>
              <div className="mb-1 flex items-start justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-xs font-medium text-foreground">{c.authorName}</p>
                  {c.feedbackType ? <TrainingFeedbackTypeChip type={c.feedbackType} /> : null}
                </div>
                {canResolve ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-6 px-1"
                    title={c.resolved ? "Reopen" : "Resolve"}
                    onClick={() => resolve.mutate({ id: c.id, resolved: !c.resolved })}
                  >
                    <Check className={cn("size-3.5", c.resolved && "text-emerald-600")} />
                  </Button>
                ) : null}
              </div>
              {c.anchorLabel ? (
                <button
                  type="button"
                  className="mb-1 text-[11px] font-medium text-primary hover:underline"
                  onClick={() => {
                    if (c.anchorHeadingId) scrollToLessonHeading(c.anchorHeadingId);
                    setOpen(false);
                  }}
                >
                  ↳ {c.anchorLabel}
                </button>
              ) : null}
              <p className="leading-relaxed text-foreground">{renderMentionText(c.body, c.mentions)}</p>
            </div>
          ))}
        </div>
        <div className="border-t border-border p-4">
          {headings.length ? (
            <label className="mb-2 block text-xs text-muted-foreground">
              Section (optional)
              <select
                className="mt-1 w-full rounded-md border border-input bg-background px-2 py-1.5 text-sm"
                value={anchorId}
                onChange={(e) => setAnchorId(e.target.value)}
              >
                <option value="">Whole lesson</option>
                {headings.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.text}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <div className="mb-2 flex flex-wrap gap-1.5">
            {(["doubt", "problem", "suggestion"] as const).map((t) => (
              <button
                key={t}
                type="button"
                className={cn("rounded-full border px-2 py-0.5 text-[11px]", feedbackType === t && "border-primary bg-primary/10")}
                onClick={() => setFeedbackType(t)}
              >
                {t === "doubt" ? "❓ Doubt" : t === "problem" ? "🐞 Problem" : "💡 Suggestion"}
              </button>
            ))}
          </div>
          <HubMentionTextarea
            scope="training_page"
            recordId={pageId}
            value={draft.value}
            onValueChange={draft.setValue}
            mentionRefs={draft.mentionRefs}
            onMentionRefsChange={draft.setMentionRefs}
            placeholder="Add a comment… Use @name to notify someone."
            className="min-h-[88px] text-sm"
          />
          <Button type="button" size="sm" className="mt-2 w-full" disabled={post.isPending} onClick={submit}>
            Post comment
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}