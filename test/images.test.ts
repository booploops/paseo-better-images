import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { looksLikeImage, readImageSize } from "../shared/image-size.ts";
import { readImageChunk } from "../server/read-image.ts";

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

test("PNG and JPEG headers report their pixel size", () => {
  const png = readImageSize(PNG, "png");
  assert.deepEqual(png, { width: 1, height: 1 });

  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x02, 0x00, 0x03, 0x03, 0x01, 0x11, 0x00, 0xff, 0xd9]);
  assert.deepEqual(readImageSize(jpeg, "jpg"), { width: 3, height: 2 });
  assert.equal(looksLikeImage(PNG, "png"), true);
  assert.equal(looksLikeImage(new Uint8Array(Buffer.from("not a png")), "png"), false);
});

test("an SVG with a script is refused and a plain one can be measured", () => {
  const plain = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 12 8"></svg>');
  const scripted = new TextEncoder().encode('<svg viewBox="0 0 12 8"><script>alert(1)</script></svg>');
  assert.deepEqual(readImageSize(plain, "svg"), { width: 12, height: 8 });
  assert.equal(looksLikeImage(scripted, "svg"), false);
});

test("image bytes round-trip from the daemon read, and other files are refused", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "better-images-"));
  try {
    const file = path.join(directory, "dot.png");
    await writeFile(file, PNG);
    const chunk = await readImageChunk({ cwd: directory, path: "dot.png", offset: 0 });
    assert.equal(chunk.done, true);
    assert.equal(chunk.mime, "image/png");
    assert.deepEqual([chunk.width, chunk.height], [1, 1]);
    assert.deepEqual(Buffer.from(chunk.base64, "base64"), PNG);

    await writeFile(path.join(directory, "notes.txt"), PNG);
    await assert.rejects(readImageChunk({ cwd: directory, path: "notes.txt", offset: 0 }), /not a supported image/);

    await writeFile(path.join(directory, "fake.png"), "hello");
    await assert.rejects(readImageChunk({ cwd: directory, path: "fake.png", offset: 0 }), /does not look like/);

    const bare = path.join(directory, "bare");
    await writeFile(bare, PNG);
    const sniffed = await readImageChunk({ cwd: "", path: bare, offset: 0 });
    assert.equal(sniffed.mime, "image/png");
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
