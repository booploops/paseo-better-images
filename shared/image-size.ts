export interface PixelSize {
  width: number;
  height: number;
}

/** Pixel size from an image header. Null when the format keeps its size elsewhere. */
export function readImageSize(bytes: Uint8Array, extension: string): PixelSize | null {
  const kind = extension.toLowerCase();
  if (kind === "png") return pngSize(bytes);
  if (kind === "gif") return gifSize(bytes);
  if (kind === "bmp") return bmpSize(bytes);
  if (kind === "jpg" || kind === "jpeg") return jpegSize(bytes);
  if (kind === "webp") return webpSize(bytes);
  if (kind === "svg") return svgSize(bytes);
  return null;
}

/** True when the header matches the extension. SVG must look like an SVG document without scripts. */
export function looksLikeImage(bytes: Uint8Array, extension: string): boolean {
  const kind = extension.toLowerCase();
  if (kind === "svg") return svgDocument(bytes) !== null;
  if (kind === "png") return startsWith(bytes, [0x89, 0x50, 0x4e, 0x47]);
  if (kind === "gif") return startsWith(bytes, [0x47, 0x49, 0x46, 0x38]);
  if (kind === "jpg" || kind === "jpeg") return startsWith(bytes, [0xff, 0xd8, 0xff]);
  if (kind === "bmp") return startsWith(bytes, [0x42, 0x4d]);
  if (kind === "webp") return ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 12) === "WEBP";
  if (kind === "ico") return bytes.length >= 4 && bytes[0] === 0 && bytes[1] === 0 && (bytes[2] === 1 || bytes[2] === 2);
  if (kind === "avif" || kind === "heic" || kind === "heif") return ascii(bytes, 4, 8) === "ftyp";
  return false;
}

function pngSize(bytes: Uint8Array): PixelSize | null {
  if (bytes.length < 24 || ascii(bytes, 12, 16) !== "IHDR") return null;
  return { width: u32be(bytes, 16), height: u32be(bytes, 20) };
}

function gifSize(bytes: Uint8Array): PixelSize | null {
  if (bytes.length < 10) return null;
  return { width: u16le(bytes, 6), height: u16le(bytes, 8) };
}

function bmpSize(bytes: Uint8Array): PixelSize | null {
  if (bytes.length < 26) return null;
  return { width: Math.abs(i32le(bytes, 18)), height: Math.abs(i32le(bytes, 22)) };
}

function jpegSize(bytes: Uint8Array): PixelSize | null {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let at = 2;
  while (at + 9 < bytes.length) {
    if (bytes[at] !== 0xff) {
      at += 1;
      continue;
    }
    while (at < bytes.length && bytes[at] === 0xff) at += 1;
    const marker = bytes[at] ?? 0;
    const frame = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (frame) return { height: u16be(bytes, at + 4), width: u16be(bytes, at + 6) };
    if (marker === 0xd8 || marker === 0xd9 || marker === 0xda || marker === 0x00) return null;
    const length = u16be(bytes, at + 1);
    if (length < 2) return null;
    at += 1 + length;
  }
  return null;
}

function webpSize(bytes: Uint8Array): PixelSize | null {
  if (ascii(bytes, 0, 4) !== "RIFF" || ascii(bytes, 8, 12) !== "WEBP") return null;
  const chunk = ascii(bytes, 12, 16);
  if (chunk === "VP8X" && bytes.length >= 30) {
    return {
      width: 1 + ((bytes[24] ?? 0) | ((bytes[25] ?? 0) << 8) | ((bytes[26] ?? 0) << 16)),
      height: 1 + ((bytes[27] ?? 0) | ((bytes[28] ?? 0) << 8) | ((bytes[29] ?? 0) << 16)),
    };
  }
  if (chunk === "VP8 " && bytes.length >= 30) {
    return { width: u16le(bytes, 26) & 0x3fff, height: u16le(bytes, 28) & 0x3fff };
  }
  if (chunk === "VP8L" && bytes.length >= 25 && bytes[20] === 0x2f) {
    const packed = u32le(bytes, 21);
    return { width: (packed & 0x3fff) + 1, height: ((packed >> 14) & 0x3fff) + 1 };
  }
  return null;
}

function svgSize(bytes: Uint8Array): PixelSize | null {
  const text = svgDocument(bytes);
  if (text === null) return null;
  const box = /viewBox\s*=\s*["']\s*[-\d.]+\s+[-\d.]+\s+([-\d.]+)\s+([-\d.]+)/i.exec(text);
  if (!box?.[1] || !box[2]) return null;
  const width = Math.round(Number(box[1]));
  const height = Math.round(Number(box[2]));
  return width > 0 && height > 0 ? { width, height } : null;
}

function svgDocument(bytes: Uint8Array): string | null {
  const text = decodeAscii(bytes.subarray(0, Math.min(bytes.length, 4096))).replace(/^\uFEFF/, "").trimStart();
  if (!/^<\?xml\b|^<!doctype\s+svg\b|^<svg\b/i.test(text)) return null;
  if (/<script\b|javascript:|<foreignObject\b/i.test(text)) return null;
  return text;
}

function startsWith(bytes: Uint8Array, signature: readonly number[]): boolean {
  if (bytes.length < signature.length) return false;
  return signature.every((byte, index) => bytes[index] === byte);
}

function ascii(bytes: Uint8Array, start: number, end: number): string {
  if (bytes.length < end) return "";
  return decodeAscii(bytes.subarray(start, end));
}

function decodeAscii(bytes: Uint8Array): string {
  let text = "";
  for (const byte of bytes) text += String.fromCharCode(byte);
  return text;
}

function u16be(bytes: Uint8Array, offset: number): number {
  return ((bytes[offset] ?? 0) << 8) | (bytes[offset + 1] ?? 0);
}

function u16le(bytes: Uint8Array, offset: number): number {
  return (bytes[offset] ?? 0) | ((bytes[offset + 1] ?? 0) << 8);
}

function u32be(bytes: Uint8Array, offset: number): number {
  return (((bytes[offset] ?? 0) << 24) | ((bytes[offset + 1] ?? 0) << 16) | ((bytes[offset + 2] ?? 0) << 8) | (bytes[offset + 3] ?? 0)) >>> 0;
}

function u32le(bytes: Uint8Array, offset: number): number {
  return ((bytes[offset] ?? 0) | ((bytes[offset + 1] ?? 0) << 8) | ((bytes[offset + 2] ?? 0) << 16) | ((bytes[offset + 3] ?? 0) << 24)) >>> 0;
}

function i32le(bytes: Uint8Array, offset: number): number {
  const value = u32le(bytes, offset);
  return value > 0x7fffffff ? value - 0x100000000 : value;
}
