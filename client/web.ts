// Browser-only save and keyboard handling. Every export checks the platform and does nothing
// on iOS and Android. The desktop app is a browser too.
import { Platform } from "react-native";

interface DomNode {
  style: { display: string };
  setAttribute(name: string, value: string): void;
  appendChild(child: DomNode): void;
  remove(): void;
  click(): void;
  addEventListener(type: string, listener: (event: WheelEventLike) => void, options?: { passive: boolean }): void;
  removeEventListener(type: string, listener: (event: WheelEventLike) => void): void;
}

interface WheelEventLike {
  deltaY: number;
  offsetX: number;
  offsetY: number;
  preventDefault(): void;
}

interface KeyEventLike {
  key: string;
  defaultPrevented: boolean;
  preventDefault(): void;
}

declare const document: { createElement(tag: string): DomNode; body: DomNode };
declare const window: {
  addEventListener(type: "keydown", listener: (event: KeyEventLike) => void): void;
  removeEventListener(type: "keydown", listener: (event: KeyEventLike) => void): void;
};
declare const URL: {
  createObjectURL(object: Blob): string;
  revokeObjectURL(url: string): void;
};
declare const navigator: {
  canShare?: (data: { files: File[] }) => boolean;
  share?: (data: { files: File[]; title?: string }) => Promise<void>;
};

const WebBlob = Blob as unknown as new (parts: readonly Uint8Array[], options: { type: string }) => Blob;
const WebFile = File as unknown as new (parts: readonly Uint8Array[], name: string, options: { type: string }) => File;

export function downloadBytes(bytes: Uint8Array, name: string, mime: string): void {
  if (Platform.OS !== "web") return;
  const url = URL.createObjectURL(new WebBlob([bytes], { type: mime || "application/octet-stream" }));
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute("download", name);
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Downloads a remote image when the page is not allowed to read its bytes. */
export function downloadUrl(url: string, name: string): void {
  if (Platform.OS !== "web") return;
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute("download", name);
  link.setAttribute("rel", "noopener");
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  link.remove();
}

/**
 * Opens the system share sheet with the image file. Phones offer Save Image there.
 * Returns false when this browser cannot share files. A dismissed sheet rejects.
 */
export async function shareFile(bytes: Uint8Array, name: string, mime: string): Promise<boolean> {
  if (Platform.OS !== "web" || !navigator.share || !navigator.canShare) return false;
  const file = new WebFile([bytes], name, { type: mime || "application/octet-stream" });
  if (!navigator.canShare({ files: [file] })) return false;
  await navigator.share({ files: [file], title: name });
  return true;
}

export interface WheelZoom {
  deltaY: number;
  offsetX: number;
  offsetY: number;
}

/** Wheel zoom for a view. The listener is attached to the DOM node React Native Web puts on the ref. */
export function bindWheel(node: unknown, onWheel: (zoom: WheelZoom) => void): () => void {
  if (Platform.OS !== "web") return () => {};
  const element = node as DomNode | null;
  if (!element || typeof element.addEventListener !== "function") return () => {};
  const listener = (event: WheelEventLike) => {
    event.preventDefault();
    onWheel({ deltaY: event.deltaY, offsetX: event.offsetX, offsetY: event.offsetY });
  };
  element.addEventListener("wheel", listener, { passive: false });
  return () => element.removeEventListener("wheel", listener);
}

/** Escape closes. Plus, minus, 0, and 1 change the scale. Arrow keys pan. */
export function bindViewerKeys(onKey: (key: string) => void): () => void {
  if (Platform.OS !== "web") return () => {};
  const listener = (event: KeyEventLike) => {
    if (event.defaultPrevented) return;
    const zoom = event.key === "+" || event.key === "=" || event.key === "-" || event.key === "_" || event.key === "0" || event.key === "1";
    const pan = event.key.startsWith("Arrow");
    if (event.key !== "Escape" && !zoom && !pan) return;
    event.preventDefault();
    onKey(event.key);
  };
  window.addEventListener("keydown", listener);
  return () => window.removeEventListener("keydown", listener);
}
