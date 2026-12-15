import "@blocknote/core/fonts/inter.css";
import "@blocknote/mantine/style.css";
import "./training-learner.css";
import { BlockNoteView } from "@blocknote/mantine";
import { useCreateBlockNote } from "@blocknote/react";
import type { PartialBlock } from "@blocknote/core";
import { useMemo } from "react";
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
  const editor = useCreateBlockNote({
    schema: trainingSchema,
    initialContent: blocks,
  });

  return (
    <div className={cn("training-learner-read training-renderer rounded-2xl", !compact && "border border-border bg-white px-1 py-2")}>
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