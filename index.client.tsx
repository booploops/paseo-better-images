import type { PluginClientContext, PluginTimelineItemProps } from "@getpaseo/plugin/client";
import { z } from "zod";
import { ImageEmbed } from "./client/embed.tsx";
import { ImageSettingsScreen } from "./client/settings.tsx";
import { TextBlock } from "./client/text-block.tsx";
import { pieceFromImagePath, piecesFromAssistant, piecesFromUser, type TimelinePiece } from "./shared/segments.ts";

const textSchema = z.object({
  text: z.string(),
  role: z.enum(["assistant", "user"]),
});

const imageSchema = z.object({
  src: z.string(),
  alt: z.string(),
  mime: z.string().nullable(),
});

function pluginItem(piece: TimelinePiece) {
  return {
    type: "plugin" as const,
    id: piece.id,
    kind: piece.kind,
    version: 1,
    data: piece.data,
  };
}

function TextRow({ item, theme }: PluginTimelineItemProps<z.output<typeof textSchema>>) {
  return <TextBlock text={item.data.text} role={item.data.role} theme={theme} />;
}

interface UploadRecord {
  path?: string;
  fileName?: string;
  mimeType?: string;
}

function uploadsFrom(value: unknown): UploadRecord[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    if (!entry || typeof entry !== "object") return [];
    const record = entry as Record<string, unknown>;
    return [
      {
        path: typeof record.path === "string" ? record.path : undefined,
        fileName: typeof record.fileName === "string" ? record.fileName : undefined,
        mimeType: typeof record.mimeType === "string" ? record.mimeType : undefined,
      },
    ];
  });
}

export default function contribute(client: PluginClientContext) {
  const removeSettings = client.addSettingsScreen({
    id: "images",
    title: "Better images",
    icon: "Image",
    Component: ImageSettingsScreen,
  });

  const removeAssistant = client.addTimelineTransformer({
    id: "better-images-assistant",
    query: { itemType: "assistant_message" },
    transform({ item }) {
      if (item.type !== "assistant_message") return undefined;
      const pieces = piecesFromAssistant(item.text);
      if (!pieces) return undefined;
      return { items: pieces.map(pluginItem) };
    },
  });

  const removeUser = client.addTimelineTransformer({
    id: "better-images-user",
    query: { itemType: "user_message" },
    transform({ item }) {
      if (item.type !== "user_message") return undefined;
      const pieces = piecesFromUser(item.text, uploadsFrom("images" in item ? item.images : undefined));
      if (!pieces) return undefined;
      return { items: pieces.map(pluginItem) };
    },
  });

  const removeTool = client.addTimelineTransformer({
    id: "better-images-tool",
    query: { itemType: "tool_call" },
    transform({ item }) {
      if (item.type !== "tool_call") return undefined;
      const detail = item.detail;
      if (!detail || (detail.type !== "read" && detail.type !== "write")) return undefined;
      if (typeof detail.filePath !== "string") return undefined;
      const piece = pieceFromImagePath(detail.filePath);
      if (!piece) return undefined;
      return { items: [pluginItem(piece)] };
    },
  });

  const removeText = client.addTimelineRenderer({
    kind: "image-text",
    version: 1,
    schema: textSchema,
    Component: TextRow,
  });

  const removeImage = client.addTimelineRenderer({
    kind: "image-embed",
    version: 1,
    schema: imageSchema,
    Component: ImageEmbed,
  });

  return () => {
    removeSettings();
    removeAssistant();
    removeUser();
    removeTool();
    removeText();
    removeImage();
  };
}
