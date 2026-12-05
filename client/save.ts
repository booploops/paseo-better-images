import { Platform, Share } from "react-native";
import { downloadBytes, downloadUrl, shareFile } from "./web.ts";

export type SaveResult = "downloaded" | "shared";

interface ExpoFileSystem {
  cacheDirectory: string | null;
  writeAsStringAsync(uri: string, contents: string, options?: { encoding?: string }): Promise<void>;
}

interface ExpoSharing {
  shareAsync(url: string, options?: { mimeType?: string; dialogTitle?: string; UTI?: string }): Promise<void>;
}

const UTI: Record<string, string> = {
  "image/png": "public.png",
  "image/jpeg": "public.jpeg",
  "image/gif": "com.compuserve.gif",
  "image/webp": "org.webmproject.webp",
  "image/svg+xml": "public.svg-image",
  "image/bmp": "com.microsoft.bmp",
  "image/heic": "public.heic",
  "image/heif": "public.heif",
};

/**
 * Saves the image onto the device that is showing it.
 *
 * Desktop and the browser download the file. A phone browser shares it, which offers Save Image.
 * The iOS and Android apps write a temporary file and open the system share sheet, where Save
 * Image and Files live. That sheet is the Paseo app's own file module; nothing is uploaded.
 */
export async function saveImage(input: {
  uri: string;
  name: string;
  mime: string;
  platform: "web" | "ios" | "android";
  compact: boolean;
}): Promise<SaveResult> {
  const mime = mimeOf(input.uri, input.mime);
  try {
    const bytes = await imageBytes(input.uri);
    if (input.platform === "web") {
      if (input.compact && (await shareFile(bytes, input.name, mime))) return "shared";
      downloadBytes(bytes, input.name, mime);
      return "downloaded";
    }
    if (await shareNativeFile(bytes, input.name, mime)) return "shared";
    await shareFallback(input.uri, bytes, input.name, mime);
    return "shared";
  } catch (error) {
    if (isCancel(error)) throw error;
    if (input.platform === "web" && /^https?:\/\//i.test(input.uri)) {
      downloadUrl(input.uri, input.name);
      return "downloaded";
    }
    throw error;
  }
}

export function isCancel(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return error.name === "AbortError" || /cancel|dismiss|did not share/i.test(error.message);
}

async function imageBytes(uri: string): Promise<Uint8Array> {
  if (uri.startsWith("data:")) {
    const bytes = bytesFromDataUri(uri);
    if (!bytes) throw new Error("The image data could not be read.");
    return bytes;
  }
  const response = await fetch(uri);
  if (!response.ok) throw new Error(`The image could not be downloaded (${response.status}).`);
  return new Uint8Array(await response.arrayBuffer());
}

function mimeOf(uri: string, fallback: string): string {
  const header = /^data:([^;,]+)/i.exec(uri);
  if (header?.[1]) return header[1];
  return fallback || "image/png";
}

function bytesFromDataUri(uri: string): Uint8Array | null {
  const comma = uri.indexOf(",");
  if (comma < 0) return null;
  const payload = uri.slice(comma + 1);
  if (/;base64/i.test(uri.slice(0, comma))) return decodeBase64(payload);
  try {
    return new TextEncoder().encode(decodeURIComponent(payload));
  } catch {
    return null;
  }
}

function decodeBase64(value: string): Uint8Array | null {
  try {
    const binary = atob(value.replace(/\s/g, ""));
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    return bytes;
  } catch {
    return null;
  }
}

function encodeBase64(bytes: Uint8Array): string {
  let binary = "";
  const step = 0x8000;
  for (let index = 0; index < bytes.length; index += step) {
    const slice = bytes.subarray(index, index + step);
    let part = "";
    for (let inner = 0; inner < slice.length; inner += 1) part += String.fromCharCode(slice[inner] ?? 0);
    binary += part;
  }
  return btoa(binary);
}

async function shareNativeFile(bytes: Uint8Array, name: string, mime: string): Promise<boolean> {
  if (Platform.OS === "web") return false;
  const filesystem = expoModule<ExpoFileSystem>("ExponentFileSystem");
  const sharing = expoModule<ExpoSharing>("ExpoSharing");
  if (!filesystem?.cacheDirectory || !filesystem.writeAsStringAsync || !sharing?.shareAsync) return false;
  const directory = filesystem.cacheDirectory.endsWith("/") ? filesystem.cacheDirectory : `${filesystem.cacheDirectory}/`;
  const uri = `${directory}paseo-save-${Date.now()}-${safeName(name)}`;
  await filesystem.writeAsStringAsync(uri, encodeBase64(bytes), { encoding: "base64" });
  await sharing.shareAsync(uri, {
    mimeType: mime,
    dialogTitle: "Save image",
    UTI: UTI[mime] ?? "public.image",
  });
  return true;
}

async function shareFallback(uri: string, bytes: Uint8Array, name: string, mime: string): Promise<void> {
  if (Platform.OS === "ios") {
    const url = uri.startsWith("data:") || uri.startsWith("http") ? uri : `data:${mime};base64,${encodeBase64(bytes)}`;
    await Share.share({ url, title: name });
    return;
  }
  if (uri.startsWith("http")) {
    await Share.share({ message: uri, title: name });
    return;
  }
  throw new Error("Saving this image is not available in the app on this device.");
}

function safeName(name: string): string {
  const cleaned = name.replace(/[^\w.\-]+/g, "-").replace(/^-+|-+$/g, "");
  return (cleaned || "image").slice(0, 80);
}

function expoModule<T>(name: string): T | null {
  const expo = (globalThis as { expo?: { modules?: Record<string, unknown> } }).expo;
  const candidate = expo?.modules?.[name];
  return candidate && typeof candidate === "object" ? (candidate as T) : null;
}
