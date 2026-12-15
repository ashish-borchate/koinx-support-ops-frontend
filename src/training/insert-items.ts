import type { BlockNoteEditor, PartialBlock } from "@blocknote/core";
import type { TrainingSchema } from "./schema";

type Editor = BlockNoteEditor<
  TrainingSchema["blockSchema"],
  TrainingSchema["inlineContentSchema"],
  TrainingSchema["styleSchema"]
>;

function insertAfter(editor: Editor, block: PartialBlock<TrainingSchema["blockSchema"]>) {
  editor.insertBlocks([block], editor.getTextCursorPosition().block, "after");
}

export function getTrainingSlashItems(editor: Editor) {
  return [
    {
      title: "Callout",
      onItemClick: () => insertAfter(editor, { type: "trainingCallout", props: { variant: "info", emoji: "💡" } }),
    },
    {
      title: "Training image (R2)",
      onItemClick: () => insertAfter(editor, { type: "trainingImage" }),
    },
    {
      title: "YouTube / Loom video",
      onItemClick: () => insertAfter(editor, { type: "trainingVideo" }),
    },
    {
      title: "Mindmap",
      onItemClick: () => insertAfter(editor, { type: "trainingMindmap" }),
    },
    {
      title: "PDF / file",
      onItemClick: () => insertAfter(editor, { type: "trainingFile" }),
    },
  ];
}