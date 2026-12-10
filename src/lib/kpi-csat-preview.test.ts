import assert from "node:assert/strict";
import { previewCsatFromCounts } from "./kpi-csat-preview.js";

const r = previewCsatFromCounts(2, 1, 1);
assert.equal(r.totalAnswered, 4);
assert.equal(r.csatPercent, 50);
assert.equal(r.dsatPercent, 50);

console.log("kpi-csat-preview.test.ts ok");