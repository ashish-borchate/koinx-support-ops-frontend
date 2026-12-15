import assert from "node:assert/strict";
import { DEFAULT_TRAINING_BLOCKS, normalizeTrainingInitialContent } from "./normalize-content";

assert.equal(normalizeTrainingInitialContent([]).length, DEFAULT_TRAINING_BLOCKS.length);
assert.equal(normalizeTrainingInitialContent(null).length, 1);
assert.equal(normalizeTrainingInitialContent([{ type: "paragraph" }]).length, 1);
console.log("normalize-content.test.ts ok");