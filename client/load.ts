import { useRpc } from "@getpaseo/plugin/client";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Image } from "react-native";
import { readImageRpc } from "../shared/rpc.ts";
import { classifySource, isAbsolutePath, type ImageSource } from "../shared/source.ts";

export interface LoadedImage {
  uri: string;
  mime: string;
  width: number | null;
  height: number | null;
  bytes: number | null;
}

export interface ImageLoad {
  status: "loading" | "ready" | "error";
  image: LoadedImage | null;
  error: string | null;
}

export function useLoadedImage(src: string, mimeHint: string | null, cwd: string): ImageLoad {
  const source = classifySource(src);
  const read = useRpc(readImageRpc);
  const relative = source.kind === "file" && !isAbsolutePath(source.path) && !source.path.startsWith("~");
  const file = useQuery({
    queryKey: ["better-images", cwd, source.kind === "file" ? source.path : ""],
    enabled: source.kind === "file" && (!relative || cwd !== ""),
    staleTime: 5 * 60_000,
    queryFn: () => loadFile(read, cwd, source.kind === "file" ? source.path : ""),
  });
  const measured = useMeasuredSize(source, file.data?.uri ?? null);

  if (source.kind === "none") {
    return { status: "error", image: null, error: "This image has no supported source." };
  }
  if (source.kind === "data" || source.kind === "remote") {
    const uri = source.uri;
    return {
      status: "ready",
      error: null,
      image: {
        uri,
        mime: mimeHint ?? (source.kind === "data" ? dataMime(uri) : "image/png"),
        width: measured?.width ?? null,
        height: measured?.height ?? null,
        bytes: null,
      },
    };
  }
  if (relative && cwd === "") {
    return { status: "loading", image: null, error: null };
  }
  if (file.isError) {
    return { status: "error", image: null, error: file.error instanceof Error ? file.error.message : "The image could not be read." };
  }
  if (!file.data) return { status: "loading", image: null, error: null };
  return {
    status: "ready",
    error: null,
    image: {
      ...file.data,
      width: file.data.width ?? measured?.width ?? null,
      height: file.data.height ?? measured?.height ?? null,
    },
  };
}

async function loadFile(
  read: (input: { cwd: string; path: string; offset: number }) => Promise<{
    base64: string;
    mime: string;
    width: number | null;
    height: number | null;
    size: number;
    next: number;
    done: boolean;
  }>,
  cwd: string,
  path: string,
): Promise<LoadedImage> {
  let base64 = "";
  let mime = "application/octet-stream";
  let width: number | null = null;
  let height: number | null = null;
  let size = 0;
  for (let offset = 0; ; ) {
    const chunk = await read({ cwd, path, offset });
    base64 += chunk.base64;
    mime = chunk.mime;
    width = chunk.width;
    height = chunk.height;
    size = chunk.size;
    if (chunk.done) break;
    if (chunk.next <= offset) throw new Error("The image read did not advance.");
    offset = chunk.next;
  }
  return { uri: `data:${mime};base64,${base64}`, mime, width, height, bytes: size };
}

function useMeasuredSize(source: ImageSource, dataUri: string | null): { width: number; height: number } | null {
  const target = source.kind === "remote" || source.kind === "data" ? source.uri : dataUri;
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  useEffect(() => {
    if (!target) return;
    let cancelled = false;
    Image.getSize(
      target,
      (width, height) => {
        if (!cancelled && width > 0 && height > 0) setSize({ width, height });
      },
      () => {},
    );
    return () => {
      cancelled = true;
    };
  }, [target]);
  return size;
}

function dataMime(uri: string): string {
  return /^data:([^;,]+)/i.exec(uri)?.[1] ?? "image/png";
}
