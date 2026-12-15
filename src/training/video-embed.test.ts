import assert from "node:assert/strict";
import { isAllowedEmbedUrl, parseTrainingVideoInput } from "./video-embed";

const yt = parseTrainingVideoInput("https://www.youtube.com/watch?v=dQw4w9WgXcQ", 30);
assert.ok(yt);
assert.equal(yt.provider, "youtube");
assert.ok(yt.embedUrl.includes("youtube.com/embed/dQw4w9WgXcQ"));
assert.ok(yt.embedUrl.includes("start=30"));

const nocookie = parseTrainingVideoInput("https://www.youtube-nocookie.com/embed/abc123");
assert.ok(nocookie?.embedUrl.includes("youtube-nocookie.com"));

const loom = parseTrainingVideoInput("https://www.loom.com/share/abcd1234");
assert.ok(loom?.embedUrl.includes("loom.com/embed"));

assert.equal(isAllowedEmbedUrl("https://evil.example/embed"), false);
assert.equal(isAllowedEmbedUrl("https://www.youtube.com/embed/x"), true);

console.log("video-embed.test.ts ok");