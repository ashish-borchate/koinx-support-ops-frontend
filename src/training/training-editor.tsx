import "@blocknote/core/fonts/inter.css";
import "@blocknote/mantine/style.css";
import { filterSuggestionItems, type PartialBlock } from "@blocknote/core";
import { BlockNoteView } from "@blocknote/mantine";
import { getDefaultReactSlashMenuItems, SideMenuController, SuggestionMenuController, useCreateBlockNote } from "@blocknote/react";
import { useEffect, useMemo } from "react";
import { uploadMediaToR2 } from "./media-upload";
import { getTrainingSlashItems } from "./insert-items";
import { normalizeTrainingInitialContent } from "./normalize-content";
import { trainingSchema, type TrainingSchema } from "./schema";
import "./training-learner.css";

type TrainingEditorProps = {
  initialContent: unknown;
  onChange: (json: unknown) => void;
};

export function TrainingEditor({ initialContent, onChange }: TrainingEditorProps) {
  const blocks = normalizeTrainingInitialContent(initialContent);
  const editor = useCreateBlockNote({
    schema: trainingSchema,
    initialContent: blocks as PartialBlock<
      TrainingSchema["blockSchema"],
      TrainingSchema["inlineContentSchema"],
      TrainingSchema["styleSchema"]
    >[],
    uploadFile: async (file) => {
      const { publicUrl } = await uploadMediaToR2(file, "training");
      return publicUrl;
    },
  });

  useEffect(() => {
    return editor.onChange(() => {
      onChange(editor.document);
    });
  }, [editor, onChange]);

  const slashItems = useMemo(() => getTrainingSlashItems(editor), [editor]);

  return (
    <div className="training-editor training-learner-read min-h-[320px]">
      <p className="mb-2 text-xs text-muted-foreground">
        Hover between blocks for <span className="font-medium text-foreground">+</span>, or type <kbd className="rounded border px-1">/</kbd> for the insert menu.
      </p>
      <BlockNoteView editor={editor} slashMenu={false} theme="light">
        <SideMenuController />
        <SuggestionMenuController
          triggerCharacter="/"
          getItems={async (query) => filterSuggestionItems([...getDefaultReactSlashMenuItems(editor), ...slashItems], query)}
        />
      </BlockNoteView>
    </div>
  );
}