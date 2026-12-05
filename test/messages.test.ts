import assert from "node:assert/strict";
import { test } from "node:test";
import { clampScale, effectiveInlineMaxHeight, formatBytes, inlinePreviewBox, stepScale } from "../shared/scale.ts";
import { imageSettings } from "../shared/settings.ts";
import { pieceFromImagePath, piecesFromAssistant, piecesFromUser, splitMessage } from "../shared/segments.ts";
import { classifySource, imageLabel, saveName } from "../shared/source.ts";

test("a picture on its own line is taken out of the reply and the prose stays", () => {
  const pieces = piecesFromAssistant("Before.\n\n![Shot](file:///tmp/screen%20shot.png)\n\nAfter.");
  assert.ok(pieces);
  assert.deepEqual(
    pieces.map((piece) => piece.kind),
    ["image-text", "image-embed", "image-text"],
  );
  assert.deepEqual(pieces[1]?.data, {
    src: "file:///tmp/screen%20shot.png",
    alt: "Shot",
    mime: null,
  });
  assert.deepEqual(classifySource("file:///tmp/screen%20shot.png"), { kind: "file", path: "/tmp/screen shot.png" });
});

test("a picture inside a sentence stays with the host", () => {
  assert.equal(splitMessage("Status ![badge](https://example.com/badge.png) is green."), null);
});

test("fenced and inline code are not treated as images", () => {
  const text = ["Here.", "", "```", "![nope](./secret.png)", "```", "", "Use `![x](./a.png)` in prose.", "", "![Real](./shot.png)"].join("\n");
  const segments = splitMessage(text);
  assert.ok(segments);
  assert.equal(segments.filter((segment) => segment.type === "image").length, 1);
  assert.equal(segments.find((segment) => segment.type === "image")?.src, "./shot.png");
});

test("an HTML image on its own line is taken, including an encoded source", () => {
  const segments = splitMessage('<img alt="Map" src="https://cdn.example/map.png?w=1&amp;h=2">');
  assert.deepEqual(segments, [{ type: "image", alt: "Map", src: "https://cdn.example/map.png?w=1&h=2" }]);
});

test("a generative UI fence is left for its own plugin", () => {
  assert.equal(splitMessage("```ui\n{}\n```\n\n![Shot](./shot.png)"), null);
});

test("a prompt attachment becomes an image and the caption stays a prompt", () => {
  const pieces = piecesFromUser("look at this", [{ path: "/tmp/photo.jpg", fileName: "photo.jpg", mimeType: "image/jpeg" }]);
  assert.deepEqual(pieces, [
    { id: "upload-0", kind: "image-embed", data: { src: "/tmp/photo.jpg", alt: "photo.jpg", mime: "image/jpeg" } },
    { id: "caption", kind: "image-text", data: { text: "look at this", role: "user" } },
  ]);
});

test("a read of a text file is not an image embed", () => {
  assert.equal(pieceFromImagePath("/tmp/notes.txt"), null);
  assert.ok(pieceFromImagePath("/tmp/screen.png"));
});

test("file URLs, windows paths, and labels", () => {
  assert.deepEqual(classifySource("file:///C:/Images/shot.png"), { kind: "file", path: "C:/Images/shot.png" });
  assert.deepEqual(classifySource("https://cdn.example/a.png"), { kind: "remote", uri: "https://cdn.example/a.png" });
  assert.equal(classifySource("file:///tmp/notes.txt").kind, "none");
  assert.equal(imageLabel("file:///tmp/hash.png", "Image"), "hash.png");
  assert.equal(saveName("https://cdn.example/a.webp?x=1", "Chart", "image/png"), "a.png");
});

test("an inline preview fits the column and the height cap without enlarging the picture", () => {
  const wide = inlinePreviewBox({ width: 3840, height: 2160 }, 1600, 720);
  assert.ok(Math.abs(wide.width - 1280) < 0.01);
  assert.ok(Math.abs(wide.height - 720) < 0.01);
  assert.ok(Math.abs(wide.scale - 720 / 2160) < 0.0001);

  const columnBound = inlinePreviewBox({ width: 1920, height: 1080 }, 800, 720);
  assert.ok(Math.abs(columnBound.width - 800) < 0.01);
  assert.ok(Math.abs(columnBound.height - 450) < 0.01);

  const small = inlinePreviewBox({ width: 800, height: 600 }, 1000, 720);
  assert.deepEqual(small, { width: 800, height: 600, scale: 1 });

  const tall = inlinePreviewBox({ width: 1170, height: 2532 }, 800, 720);
  assert.ok(Math.abs(tall.height - 720) < 0.01);
  assert.ok(tall.width < 800);

  const uncapped = inlinePreviewBox({ width: 3840, height: 2160 }, 1600, null);
  assert.ok(Math.abs(uncapped.height - 900) < 0.01);
  assert.equal(effectiveInlineMaxHeight(720, 2000), 720);
  assert.equal(effectiveInlineMaxHeight(720, 600), 420);
  assert.equal(effectiveInlineMaxHeight(null, 2000), null);
  assert.deepEqual(imageSettings.schema.parse({}), { inlineMaxHeight: 720 });
  assert.equal(imageSettings.schema.parse({ inlineMaxHeight: null }).inlineMaxHeight, null);
});

test("zoom steps stay inside the range that can still show the whole image", () => {
  assert.equal(stepScale(1, 1, 0.4), 1.5);
  assert.equal(stepScale(1, -1, 0.4), 0.75);
  assert.equal(clampScale(100, 0.2), 8);
  assert.equal(clampScale(0.01, 0.2), 0.2);
  assert.equal(formatBytes(1536), "2 KB");
});
