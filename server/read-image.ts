import { open, realpath, stat } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { looksLikeImage, readImageSize } from "../shared/image-size.ts";
import { mimeForExtension } from "../shared/source.ts";

/** 384 KiB keeps each base64 chunk a multiple of 4 characters and under typical message limits. */
export const IMAGE_CHUNK = 384 * 1024;
export const IMAGE_LIMIT = 25 * 1024 * 1024;

export interface ImageChunk {
  base64: string;
  mime: string;
  width: number | null;
  height: number | null;
  size: number;
  next: number;
  done: boolean;
}

const SNIFF_ORDER = ["png", "jpg", "gif", "webp", "bmp", "ico", "avif", "svg"] as const;

/**
 * Reads one slice of an image file.
 *
 * Paths may be absolute. Agent screenshots are stored outside the workspace, and the app already
 * shows those files, so this reads the same places. The extension and the file header both have
 * to say it is an image.
 */
export async function readImageChunk(input: { cwd: string; path: string; offset: number }): Promise<ImageChunk> {
  if (input.path.includes("\0") || input.cwd.includes("\0")) throw new Error("That image path is not valid.");
  const requested = resolveImagePath(input.cwd, input.path);
  const file = await realpath(requested).catch(() => {
    throw new Error("The image could not be found.");
  });
  const info = await stat(file);
  if (!info.isFile()) throw new Error("That path is not a file.");
  if (info.size === 0) throw new Error("The image is empty.");
  if (info.size > IMAGE_LIMIT) throw new Error("This image is larger than 25 MB.");
  if (input.offset > info.size || input.offset % IMAGE_CHUNK !== 0) throw new Error("Bad read position.");

  const extension = path.extname(file).slice(1).toLowerCase();
  if (extension !== "" && mimeForExtension(extension) === null) {
    throw new Error("That file is not a supported image.");
  }

  const handle = await open(file, "r");
  try {
    const headerLength = Math.min(info.size, 64 * 1024);
    const header = Buffer.alloc(headerLength);
    await handle.read(header, 0, headerLength, 0);
    const detected = detectImage(header, extension);
    if (!detected) throw new Error("The file does not look like a valid image.");
    const pixels = readImageSize(header, detected.kind);
    const length = Math.min(IMAGE_CHUNK, info.size - input.offset);
    const buffer = Buffer.alloc(length);
    await handle.read(buffer, 0, length, input.offset);
    const next = input.offset + length;
    return {
      base64: buffer.toString("base64"),
      mime: detected.mime,
      width: pixels && pixels.width > 0 && pixels.height > 0 ? pixels.width : null,
      height: pixels && pixels.width > 0 && pixels.height > 0 ? pixels.height : null,
      size: info.size,
      next,
      done: next >= info.size,
    };
  } finally {
    await handle.close();
  }
}

export function resolveImagePath(cwd: string, requested: string): string {
  let file = requested.trim();
  if (file === "~") file = homedir();
  else if (file.startsWith("~/") || file.startsWith("~\\")) file = path.join(homedir(), file.slice(2));
  if (!path.isAbsolute(file)) {
    if (cwd.trim() === "") throw new Error("The image path is relative and the workspace folder is not available yet.");
    file = path.resolve(cwd, file);
  }
  return path.normalize(file);
}

function detectImage(header: Buffer, extension: string): { mime: string; kind: string } | null {
  const bytes = new Uint8Array(header.buffer, header.byteOffset, header.byteLength);
  if (extension !== "") {
    const mime = mimeForExtension(extension);
    if (!mime || !looksLikeImage(bytes, extension === "jpeg" ? "jpg" : extension)) return null;
    return { mime, kind: extension === "jpeg" ? "jpg" : extension };
  }
  for (const kind of SNIFF_ORDER) {
    if (looksLikeImage(bytes, kind)) {
      const mime = mimeForExtension(kind === "jpg" ? "jpeg" : kind);
      if (mime) return { mime, kind };
    }
  }
  return null;
}
