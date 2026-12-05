const IMAGE_EXTENSIONS = new Set([
  "png",
  "jpg",
  "jpeg",
  "gif",
  "webp",
  "avif",
  "bmp",
  "ico",
  "svg",
  "heic",
  "heif",
]);

const MIME_BY_EXTENSION: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  avif: "image/avif",
  bmp: "image/bmp",
  ico: "image/x-icon",
  svg: "image/svg+xml",
  heic: "image/heic",
  heif: "image/heif",
};

export type ImageSource =
  | { kind: "remote"; uri: string }
  | { kind: "data"; uri: string }
  | { kind: "file"; path: string }
  | { kind: "none" };

export function extensionOf(path: string): string {
  const clean = path.split("?")[0]?.split("#")[0] ?? path;
  const base = clean.split(/[/\\]/).pop() ?? clean;
  const dot = base.lastIndexOf(".");
  if (dot <= 0) return "";
  return base.slice(dot + 1).toLowerCase();
}

export function isImagePath(path: string): boolean {
  return IMAGE_EXTENSIONS.has(extensionOf(path));
}

export function mimeForExtension(extension: string): string | null {
  return MIME_BY_EXTENSION[extension.toLowerCase()] ?? null;
}

export function isAbsolutePath(path: string): boolean {
  return path.startsWith("/") || path.startsWith("\\") || /^[A-Za-z]:[\\/]/.test(path);
}

/** Sorts a markdown or attachment target into something the viewer can draw. */
export function classifySource(raw: string): ImageSource {
  const trimmed = raw.trim();
  if (trimmed === "") return { kind: "none" };
  if (/^data:image\//i.test(trimmed)) return { kind: "data", uri: trimmed };
  if (/^https?:\/\//i.test(trimmed)) return { kind: "remote", uri: trimmed };

  if (/^file:\/\//i.test(trimmed)) {
    let path = trimmed.replace(/^file:\/\//i, "");
    try {
      path = decodeURIComponent(path);
    } catch {
      // A stray percent sign is not an escape. Keep the raw path.
    }
    if (/^\/[A-Za-z]:[\\/]/.test(path)) path = path.slice(1);
    return path === "" || !isImagePath(path) ? { kind: "none" } : { kind: "file", path };
  }

  if (!isImagePath(trimmed)) return { kind: "none" };
  try {
    return { kind: "file", path: decodeURIComponent(trimmed) };
  } catch {
    return { kind: "file", path: trimmed };
  }
}

export function baseName(path: string): string {
  const clean = path.split("?")[0]?.split("#")[0] ?? path;
  return clean.split(/[/\\]/).pop() || clean;
}

/** The label on the card: the alt text, or the file name when the alt is empty or just "Image". */
export function imageLabel(src: string, alt: string): string {
  const trimmed = alt.trim();
  if (trimmed !== "" && trimmed.toLowerCase() !== "image") return trimmed;
  if (src.startsWith("data:")) return "Image";
  const name = baseName(src);
  try {
    return decodeURIComponent(name) || "Image";
  } catch {
    return name || "Image";
  }
}

const EXTENSION_BY_MIME: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/gif": "gif",
  "image/webp": "webp",
  "image/avif": "avif",
  "image/bmp": "bmp",
  "image/svg+xml": "svg",
  "image/x-icon": "ico",
  "image/vnd.microsoft.icon": "ico",
  "image/heic": "heic",
  "image/heif": "heif",
};

/** A download name that keeps a single image extension. */
export function saveName(src: string, alt: string, mime: string): string {
  const fromPath = baseName(src);
  const preferred = isImagePath(fromPath) ? fromPath : imageLabel(src, alt);
  const cleaned = preferred.replace(/[^\w.\-]+/g, "-").replace(/^-+|-+$/g, "") || "image";
  const extension = EXTENSION_BY_MIME[mime.toLowerCase()] ?? extensionOf(cleaned);
  if (extension === "") return cleaned;
  if (cleaned.toLowerCase().endsWith(`.${extension}`)) return cleaned.slice(0, 120);
  const stem = cleaned.replace(/\.[A-Za-z0-9]+$/, "");
  return `${stem || "image"}.${extension}`.slice(0, 120);
}
