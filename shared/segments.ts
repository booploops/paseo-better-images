import { baseName, classifySource } from "./source.ts";

export type Segment =
  | { type: "text"; text: string }
  | { type: "image"; alt: string; src: string };

export interface TimelinePiece {
  id: string;
  kind: "image-text" | "image-embed";
  data:
    | { text: string; role: "assistant" | "user" }
    | { src: string; alt: string; mime: string | null };
}

interface FoundImage {
  start: number;
  end: number;
  alt: string;
  src: string;
}

const YIELD_FENCE = /(?:^|\n) {0,3}(?:`{3,}|~{3,})[ \t]*(?:ui|app|mermaid)\b/i;

/**
 * Splits a reply into text and images.
 *
 * Only an image that is the whole line is taken. A picture sitting in a sentence, such as a
 * status badge, stays in the markdown so it remains inline. Fenced code and inline code are
 * left untouched. Returns null when there is nothing to take over, including when the reply
 * contains a generative UI or Mermaid fence that another plugin draws.
 */
export function splitMessage(markdown: string): Segment[] | null {
  if (markdown.length === 0 || markdown.length > 500_000) return null;
  if (YIELD_FENCE.test(markdown)) return null;

  const covered = coveredRanges(markdown);
  const images = findImages(markdown, covered).filter((image) => occupiesOwnLine(markdown, image));
  if (images.length === 0) return null;

  const segments: Segment[] = [];
  let cursor = 0;
  for (const image of images) {
    pushText(segments, markdown.slice(cursor, image.start));
    segments.push({ type: "image", alt: image.alt, src: image.src });
    cursor = image.end;
  }
  pushText(segments, markdown.slice(cursor));
  return segments;
}

export function piecesFromAssistant(text: string): TimelinePiece[] | null {
  const segments = splitMessage(text);
  if (!segments) return null;
  return segments.map((segment, index) => pieceFromSegment(segment, index, "assistant"));
}

export function piecesFromUser(
  text: string,
  images: readonly { path?: string; fileName?: string; mimeType?: string }[],
): TimelinePiece[] | null {
  const pictures = images.flatMap((image, index): TimelinePiece[] => {
    const path = typeof image.path === "string" ? image.path.trim() : "";
    const mime = typeof image.mimeType === "string" && image.mimeType.startsWith("image/") ? image.mimeType : null;
    const named = classifySource(path);
    if (path === "" || (named.kind !== "file" && mime === null)) return [];
    const src = named.kind === "file" ? named.path : path;
    const alt = typeof image.fileName === "string" && image.fileName.trim() !== "" ? image.fileName.trim() : src;
    return [{ id: `upload-${index}`, kind: "image-embed", data: { src, alt, mime } }];
  });
  if (pictures.length === 0) return null;
  const pieces = [...pictures];
  const caption = text.trim();
  if (caption !== "") pieces.push({ id: "caption", kind: "image-text", data: { text, role: "user" } });
  return pieces;
}

export function pieceFromImagePath(filePath: string): TimelinePiece | null {
  const source = classifySource(filePath);
  if (source.kind !== "file") return null;
  return {
    id: "image-0",
    kind: "image-embed",
    data: { src: source.path, alt: baseName(source.path), mime: null },
  };
}

function pieceFromSegment(segment: Segment, index: number, role: "assistant" | "user"): TimelinePiece {
  if (segment.type === "text") {
    return { id: `text-${index}`, kind: "image-text", data: { text: segment.text, role } };
  }
  return { id: `image-${index}`, kind: "image-embed", data: { src: segment.src, alt: segment.alt, mime: null } };
}

function pushText(segments: Segment[], text: string): void {
  if (text.trim() === "") return;
  segments.push({ type: "text", text });
}

function occupiesOwnLine(markdown: string, image: FoundImage): boolean {
  const lineStart = markdown.lastIndexOf("\n", image.start - 1) + 1;
  const nextBreak = markdown.indexOf("\n", image.end);
  const lineEnd = nextBreak < 0 ? markdown.length : nextBreak;
  return markdown.slice(lineStart, lineEnd).trim() === markdown.slice(image.start, image.end).trim();
}

function findImages(markdown: string, covered: readonly (readonly [number, number])[]): FoundImage[] {
  const found: FoundImage[] = [];
  let index = 0;
  while (index < markdown.length) {
    if (isCovered(covered, index)) {
      index += 1;
      continue;
    }
    const image = readMarkdownImage(markdown, index) ?? readHtmlImage(markdown, index);
    if (!image) {
      index += 1;
      continue;
    }
    if (classifySource(image.src).kind !== "none" && !rangeOverlaps(covered, image.start, image.end)) {
      found.push(image);
    }
    index = image.end;
  }
  return found;
}

function readMarkdownImage(markdown: string, index: number): FoundImage | null {
  if (markdown[index] !== "!" || markdown[index + 1] !== "[") return null;
  if (index > 0 && markdown[index - 1] === "\\") return null;
  const altEnd = markdown.indexOf("]", index + 2);
  if (altEnd < 0 || markdown[altEnd + 1] !== "(") return null;
  const destination = readDestination(markdown, altEnd + 1);
  if (!destination) return null;
  return { start: index, end: destination.end, alt: markdown.slice(index + 2, altEnd), src: destination.src };
}

function readDestination(markdown: string, open: number): { src: string; end: number } | null {
  let cursor = open + 1;
  if (markdown[cursor] === "<") {
    const close = markdown.indexOf(">", cursor + 1);
    if (close < 0) return null;
    const paren = markdown.indexOf(")", close + 1);
    if (paren < 0) return null;
    const src = markdown.slice(cursor + 1, close).trim();
    return src === "" ? null : { src, end: paren + 1 };
  }
  const srcStart = cursor;
  while (cursor < markdown.length && markdown[cursor] !== ")" && !/\s/.test(markdown[cursor] ?? "")) cursor += 1;
  const src = markdown.slice(srcStart, cursor).trim();
  if (src === "") return null;
  while (cursor < markdown.length && markdown[cursor] !== ")") cursor += 1;
  if (cursor >= markdown.length) return null;
  return { src, end: cursor + 1 };
}

function readHtmlImage(markdown: string, index: number): FoundImage | null {
  if (markdown.slice(index, index + 4).toLowerCase() !== "<img") return null;
  const next = markdown[index + 4];
  if (next !== undefined && /[A-Za-z0-9]/.test(next)) return null;
  const end = markdown.indexOf(">", index + 4);
  if (end < 0) return null;
  const tag = markdown.slice(index, end + 1);
  const src = decodeEntities(htmlAttribute(tag, "src"));
  if (src === "") return null;
  return { start: index, end: end + 1, alt: decodeEntities(htmlAttribute(tag, "alt")), src };
}

function htmlAttribute(tag: string, name: string): string {
  const match = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i").exec(tag);
  return match?.[1] ?? match?.[2] ?? match?.[3] ?? "";
}

function decodeEntities(value: string): string {
  return value
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">");
}

function coveredRanges(markdown: string): Array<[number, number]> {
  const ranges: Array<[number, number]> = [];
  let fence: { mark: string; length: number } | null = null;
  let lineStart = 0;
  for (let index = 0; index <= markdown.length; index += 1) {
    if (index !== markdown.length && markdown[index] !== "\n") continue;
    const line = markdown.slice(lineStart, index);
    if (fence) {
      ranges.push([lineStart, Math.min(markdown.length, index + 1)]);
      const close = new RegExp(`^ {0,3}${fence.mark}{${fence.length},}\\s*$`);
      if (close.test(line.trimEnd())) fence = null;
    } else {
      const open = /^ {0,3}(`{3,}|~{3,})/.exec(line);
      const marks = open?.[1];
      if (marks) {
        fence = { mark: marks[0] === "~" ? "~" : "`", length: marks.length };
        ranges.push([lineStart, Math.min(markdown.length, index + 1)]);
      } else {
        coverInlineCode(markdown, lineStart, index, ranges);
      }
    }
    lineStart = index + 1;
  }
  return ranges;
}

function coverInlineCode(markdown: string, start: number, end: number, ranges: Array<[number, number]>): void {
  let index = start;
  while (index < end) {
    if (markdown[index] !== "`") {
      index += 1;
      continue;
    }
    let length = 0;
    while (index + length < end && markdown[index + length] === "`") length += 1;
    const token = "`".repeat(length);
    const close = markdown.indexOf(token, index + length);
    if (close < 0 || close >= end) {
      index += length;
      continue;
    }
    ranges.push([index, close + length]);
    index = close + length;
  }
}

function isCovered(ranges: readonly (readonly [number, number])[], index: number): boolean {
  for (const [start, end] of ranges) {
    if (index < start) return false;
    if (index < end) return true;
  }
  return false;
}

function rangeOverlaps(ranges: readonly (readonly [number, number])[], start: number, end: number): boolean {
  return ranges.some((range) => start < range[1] && end > range[0]);
}
