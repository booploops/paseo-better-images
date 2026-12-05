import type { PluginTimelineItemProps } from "@getpaseo/plugin/client";
import { useAgent, useSettings } from "@getpaseo/plugin/client";
import { useToast } from "@getpaseo/plugin/client/ui";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Dimensions, Image, Pressable, StyleSheet, Text, View } from "react-native";
import { DEFAULT_INLINE_MAX_HEIGHT, effectiveInlineMaxHeight, formatBytes, formatScale, inlinePreviewBox, stepScale } from "../shared/scale.ts";
import { imageSettings } from "../shared/settings.ts";
import { imageLabel, saveName } from "../shared/source.ts";
import { ImageControls } from "./controls.tsx";
import { useLoadedImage } from "./load.ts";
import { isCancel, saveImage } from "./save.ts";
import { ImageStage } from "./stage.tsx";
import { ImageViewer } from "./viewer.tsx";

interface ImageData {
  src: string;
  alt: string;
  mime: string | null;
}

type Choice = { mode: "width" | "factor"; factor: number };

export function ImageEmbed({ item, agentId, theme, layout }: PluginTimelineItemProps<ImageData>) {
  const cwd = useAgent(agentId, (agent) => agent.cwd) ?? "";
  const loaded = useLoadedImage(item.data.src, item.data.mime, cwd);
  const toast = useToast();
  const [choice, setChoice] = useState<Choice>({ mode: "width", factor: 1 });
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const [column, setColumn] = useState(0);
  const [measured, setMeasured] = useState<{ width: number; height: number } | null>(null);
  const [windowHeight, setWindowHeight] = useState(() => Dimensions.get("window").height);
  const label = imageLabel(item.data.src, item.data.alt);
  const image = loaded.image;
  const known = image?.width && image.height ? { width: image.width, height: image.height } : measured;
  const natural = known && known.width > 0 && known.height > 0 ? known : null;
  const settings = useSettings(imageSettings);
  const configuredMax = settings.status === "ready" ? settings.values.inlineMaxHeight : DEFAULT_INLINE_MAX_HEIGHT;
  const maxHeight = effectiveInlineMaxHeight(configuredMax, windowHeight);
  const box = natural && column > 0 ? inlinePreviewBox(natural, column, maxHeight) : null;
  const fitScale = box?.scale ?? 1;
  const displayed = choice.mode === "width" ? fitScale : choice.factor;
  const compact = layout.compact;
  const styles = useMemo(() => createStyles(theme), [theme]);

  useEffect(() => {
    const subscription = Dimensions.addEventListener("change", ({ window: size }) => setWindowHeight(size.height));
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    setFailed(false);
    setMeasured(null);
  }, [image?.uri]);

  const rememberSize = (event: { nativeEvent: { source?: { width?: number; height?: number } } }) => {
    const width = event.nativeEvent.source?.width;
    const height = event.nativeEvent.source?.height;
    if (width && height) setMeasured({ width, height });
  };

  const onSave = useCallback(async () => {
    if (!image) return;
    setSaving(true);
    try {
      const result = await saveImage({
        uri: image.uri,
        name: saveName(item.data.src, item.data.alt, image.mime),
        mime: image.mime,
        platform: layout.platform,
        compact,
      });
      if (result === "downloaded") toast.show("Saved", { variant: "success" });
    } catch (error) {
      if (!isCancel(error)) toast.error(error instanceof Error ? error.message : "Could not save the image.");
    } finally {
      setSaving(false);
    }
  }, [compact, image, item.data.alt, item.data.src, layout.platform, toast]);

  const detail = imageDetail(image);
  const windowCap = windowHeight * (compact ? 0.62 : 0.72);
  const stageLimit = maxHeight == null ? windowCap : Math.min(windowCap, maxHeight);
  const stageHeight = natural ? Math.max(160, Math.min(stageLimit, natural.height * choice.factor)) : 160;

  return (
    <View style={styles.card}>
      <ImageControls
        label={label}
        detail={detail}
        scaleLabel={choice.mode === "width" ? "Fit" : formatScale(displayed)}
        fitActive={choice.mode === "width"}
        actualActive={choice.mode === "factor" && Math.abs(choice.factor - 1) < 0.02}
        onStep={(direction) => setChoice({ mode: "factor", factor: stepScale(displayed, direction, fitScale) })}
        onFit={() => setChoice({ mode: "width", factor: 1 })}
        onActual={() => setChoice({ mode: "factor", factor: 1 })}
        onSave={() => void onSave()}
        saving={saving}
        onOpen={image ? () => setOpen(true) : undefined}
        theme={theme}
        compact={compact}
        disabled={!image || failed}
      />
      <View style={styles.canvas} onLayout={(event) => setColumn(event.nativeEvent.layout.width)}>
        {loaded.status === "loading" ? <Text style={styles.message}>Loading the image…</Text> : null}
        {loaded.status === "error" || failed ? <Text style={styles.error}>{loaded.error ?? "The image could not be displayed."}</Text> : null}
        {image && !failed && choice.mode === "width" && box ? (
          <Pressable accessibilityRole="button" accessibilityLabel={`Open ${label}`} onPress={() => setOpen(true)}>
            <Image
              source={{ uri: image.uri }}
              accessibilityLabel={label}
              resizeMode="contain"
              onError={() => setFailed(true)}
              onLoad={rememberSize}
              style={{ width: box.width, height: box.height, alignSelf: "center" }}
            />
          </Pressable>
        ) : null}
        {image && !failed && choice.mode === "factor" && natural && column > 0 ? (
          <ImageStage
            uri={image.uri}
            natural={natural}
            viewport={{ width: column, height: stageHeight }}
            mode="factor"
            factor={choice.factor}
            label={label}
            nudge={null}
            onFactor={(factor) => setChoice({ mode: "factor", factor })}
          />
        ) : null}
        {image && !failed && !natural ? (
          <Image
            source={{ uri: image.uri }}
            accessibilityLabel={label}
            resizeMode="contain"
            onError={() => setFailed(true)}
            onLoad={rememberSize}
            style={{ width: "100%", height: 220 }}
          />
        ) : null}
      </View>
      {image && open ? (
        <ImageViewer
          image={image}
          label={label}
          open={open}
          saving={saving}
          onSave={() => void onSave()}
          onClose={() => setOpen(false)}
          theme={theme}
          compact={compact}
        />
      ) : null}
    </View>
  );
}

function imageDetail(image: { width: number | null; height: number | null; bytes: number | null } | null): string | null {
  if (!image) return null;
  const parts: string[] = [];
  if (image.width && image.height) parts.push(`${image.width} × ${image.height}`);
  if (image.bytes) parts.push(formatBytes(image.bytes));
  return parts.length > 0 ? parts.join(" · ") : null;
}

function createStyles(theme: PluginTimelineItemProps["theme"]) {
  return StyleSheet.create({
    card: {
      borderWidth: 1,
      borderColor: theme.colors.border,
      borderRadius: 12,
      overflow: "hidden",
      backgroundColor: theme.colors.surface0,
    },
    canvas: {
      backgroundColor: theme.colors.surface2,
      alignItems: "center",
    },
    message: {
      color: theme.colors.foregroundMuted,
      fontSize: 13,
      padding: 16,
    },
    error: {
      color: theme.colors.statusDanger,
      fontSize: 13,
      padding: 16,
    },
  });
}
