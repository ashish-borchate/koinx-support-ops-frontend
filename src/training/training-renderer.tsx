import "@blocknote/core/fonts/inter.css";
import "@blocknote/mantine/style.css";
import "./training-learner.css";
import { BlockNoteView } from "@blocknote/mantine";
import { useCreateBlockNote } from "@blocknote/react";
import type { PartialBlock } from "@blocknote/core";
import { useEffect, useMemo, useRef } from "react";
import { normalizeTrainingInitialContent } from "./normalize-content";
import { prepareLearnerContent } from "./prepare-learner-content";
import { trainingSchema, type TrainingSchema } from "./schema";
import { cn } from "@/lib/utils";

type TrainingBlock = PartialBlock<
  TrainingSchema["blockSchema"],
  TrainingSchema["inlineContentSchema"],
  TrainingSchema["styleSchema"]
>;

function blockKey(blocks: TrainingBlock[]) {
  return blocks.map((b) => b.id).filter(Boolean).join("-") || "empty";
}

function TrainingRendererInner({ blocks, compact }: { blocks: TrainingBlock[]; compact?: boolean }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const editor = useCreateBlockNote({
    schema: trainingSchema,
    initialContent: blocks,
  });

  const mountKey = blockKey(blocks);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const frames = root.querySelectorAll(".bn-toggle-frame");
    frames.forEach((f, i) => {
      f.setAttribute("data-first-toggle", i === 0 ? "true" : "false");
      const btn = f.querySelector(".bn-toggle-button");
      if (btn instanceof HTMLButtonElement && btn.getAttribute("aria-expanded") == null) {
        btn.setAttribute("aria-expanded", "false");
      }
    });
    const onClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      const title = target.closest('[data-content-type="toggleListItem"]');
      const frame = target.closest(".bn-toggle-frame");
      if ((!title && !frame) || !root.contains(target)) return;
      if (target.closest(".bn-toggle-button")) return;
      const f = frame || title?.closest(".bn-toggle-frame");
      const btn = f?.querySelector(".bn-toggle-button");
      if (btn instanceof HTMLButtonElement) btn.click();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      const target = e.target as HTMLElement;
      const title = target.closest('[data-content-type="toggleListItem"]');
      if (!title || !root.contains(title)) return;
      e.preventDefault();
      const frame = title.closest(".bn-toggle-frame");
      const btn = frame?.querySelector(".bn-toggle-button");
      if (btn instanceof HTMLButtonElement) btn.click();
    };
    root.addEventListener("click", onClick);
    root.addEventListener("keydown", onKey);
    return () => {
      root.removeEventListener("click", onClick);
      root.removeEventListener("keydown", onKey);
    };
  }, [mountKey]);

  return (
    <div ref={rootRef} className={cn("training-learner-read training-renderer", !compact && "px-0 py-0")}>
      <BlockNoteView editor={editor} editable={false} theme="light" />
    </div>
  );
}

export function TrainingRenderer({
  content,
  compact,
  summary60s = "",
  showEditorWarnings = false,
}: {
  content: unknown;
  compact?: boolean;
  summary60s?: string;
  showEditorWarnings?: boolean;
}) {
  const blocks = useMemo(() => {
    const normalized = normalizeTrainingInitialContent(content);
    if (showEditorWarnings) return normalized;
    return prepareLearnerContent(normalized, summary60s, showEditorWarnings);
  }, [content, summary60s, showEditorWarnings]);

  const key = blockKey(blocks);
  return <TrainingRendererInner key={key} blocks={blocks} compact={compact} />;
}