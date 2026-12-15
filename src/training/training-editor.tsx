import "@blocknote/core/fonts/inter.css";
import "@blocknote/mantine/style.css";
import { filterSuggestionItems, type PartialBlock } from "@blocknote/core";
import { BlockNoteView } from "@blocknote/mantine";
import { getDefaultReactSlashMenuItems, SuggestionMenuController, useCreateBlockNote } from "@blocknote/react";
import { useEffect, useMemo } from "react";
import { uploadMediaToR2 } from "./media-upload";
import { getTrainingSlashItems } from "./insert-items";
import { normalizeTrainingInitialContent } from "./normalize-content";
import { trainingSchema, type TrainingSchema } from "./schema";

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
    <div className="training-editor min-h-[320px] rounded-lg border bg-background">
      <BlockNoteView editor={editor} slashMenu={false}>
        <SuggestionMenuController
          triggerCharacter="/"
          getItems={async (query) => filterSuggestionItems([...getDefaultReactSlashMenuItems(editor), ...slashItems], query)}
        />
      </BlockNoteView>
    </div>
  );
}