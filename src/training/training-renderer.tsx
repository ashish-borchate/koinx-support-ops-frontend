import "@blocknote/core/fonts/inter.css";
import "@blocknote/mantine/style.css";
import { BlockNoteView } from "@blocknote/mantine";
import { useCreateBlockNote } from "@blocknote/react";
import type { PartialBlock } from "@blocknote/core";
import { normalizeTrainingInitialContent } from "./normalize-content";
import { trainingSchema, type TrainingSchema } from "./schema";

export function TrainingRenderer({ content }: { content: unknown }) {
  const blocks = normalizeTrainingInitialContent(content);
  const editor = useCreateBlockNote({
    schema: trainingSchema,
    initialContent: blocks as PartialBlock<
      TrainingSchema["blockSchema"],
      TrainingSchema["inlineContentSchema"],
      TrainingSchema["styleSchema"]
    >[],
  });

  return (
    <div className="training-renderer rounded-lg border bg-card/40 px-2 py-3">
      <BlockNoteView editor={editor} editable={false} theme="light" />
    </div>
  );
}