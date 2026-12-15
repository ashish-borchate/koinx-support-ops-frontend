import type { PartialBlock } from "@blocknote/core";
import type { TrainingSchema } from "./schema";

type TrainingBlock = PartialBlock<
  TrainingSchema["blockSchema"],
  TrainingSchema["inlineContentSchema"],
  TrainingSchema["styleSchema"]
>;

export const DEFAULT_TRAINING_BLOCKS: TrainingBlock[] = [
  {
    type: "paragraph",
    content: [{ type: "text", text: "Start writing training content here.", styles: {} }],
  },
];

export function normalizeTrainingInitialContent(raw: unknown): TrainingBlock[] {
  if (!Array.isArray(raw) || raw.length === 0) return DEFAULT_TRAINING_BLOCKS;
  return raw as TrainingBlock[];
}