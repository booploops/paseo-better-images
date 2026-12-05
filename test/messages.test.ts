import assert from "node:assert/strict";
import { test } from "node:test";
import { clampScale, formatBytes, stepScale } from "../shared/scale.ts";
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

test("zoom steps stay inside the range that can still show the whole image", () => {
  assert.equal(stepScale(1, 1, 0.4), 1.5);
  assert.equal(stepScale(1, -1, 0.4), 0.75);
  assert.equal(clampScale(100, 0.2), 8);
  assert.equal(clampScale(0.01, 0.2), 0.2);
  assert.equal(formatBytes(1536), "2 KB");
});
