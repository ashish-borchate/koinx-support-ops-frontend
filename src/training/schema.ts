import { BlockNoteSchema, defaultBlockSpecs } from "@blocknote/core";
import {
  TrainingCalloutBlock,
  TrainingFileBlock,
  TrainingImageBlock,
  TrainingMindmapBlock,
  TrainingVideoBlock,
} from "./custom-blocks";

export const trainingSchema = BlockNoteSchema.create({
  blockSpecs: {
    ...defaultBlockSpecs,
    trainingCallout: TrainingCalloutBlock(),
    trainingImage: TrainingImageBlock(),
    trainingVideo: TrainingVideoBlock(),
    trainingMindmap: TrainingMindmapBlock(),
    trainingFile: TrainingFileBlock(),
  },
});

export type TrainingSchema = typeof trainingSchema;