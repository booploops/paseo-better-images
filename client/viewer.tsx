import type { PluginTheme } from "@getpaseo/plugin";
import { useEffect, useState } from "react";
import { Modal, View } from "react-native";
import { clampScale, formatBytes, formatScale, stepScale } from "../shared/scale.ts";
import { ImageControls } from "./controls.tsx";
import type { LoadedImage } from "./load.ts";
import { ImageStage } from "./stage.tsx";
import { bindViewerKeys } from "./web.ts";

export function ImageViewer(props: {
  image: LoadedImage;
  label: string;
  open: boolean;
  saving: boolean;
  onSave: () => void;
  onClose: () => void;
  theme: PluginTheme;
  compact: boolean;
}) {
  const { image, theme, compact } = props;
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const [factor, setFactor] = useState(1);
  const [mode, setMode] = useState<"fit" | "factor">("fit");
  const [nudge, setNudge] = useState<{ id: number; x: number; y: number } | null>(null);
  const natural = image.width && image.height ? { width: image.width, height: image.height } : null;
  const fit = natural && viewport.width > 0 && viewport.height > 0 ? Math.min(viewport.width / natural.width, viewport.height / natural.height) : 1;
  const displayed = mode === "fit" ? fit : factor;
  const pad = compact ? 52 : 16;

  useEffect(() => {
    if (!props.open) return;
    setMode("fit");
    setFactor(1);
  }, [props.open, image.uri]);

  useEffect(() => {
    if (!props.open) return;
    return bindViewerKeys((key) => {
      if (key === "Escape") props.onClose();
      else if (key === "0" || key === "1") {
        setMode("factor");
        setFactor(1);
      } else if (key === "+" || key === "=") {
        setMode("factor");
        setFactor(stepScale(displayed, 1, fit));
      } else if (key === "-" || key === "_") {
        setMode("factor");
        setFactor(stepScale(displayed, -1, fit));
      } else if (key === "ArrowLeft") setNudge((current) => ({ id: (current?.id ?? 0) + 1, x: 48, y: 0 }));
      else if (key === "ArrowRight") setNudge((current) => ({ id: (current?.id ?? 0) + 1, x: -48, y: 0 }));
      else if (key === "ArrowUp") setNudge((current) => ({ id: (current?.id ?? 0) + 1, x: 0, y: 48 }));
      else if (key === "ArrowDown") setNudge((current) => ({ id: (current?.id ?? 0) + 1, x: 0, y: -48 }));
    });
  }, [displayed, fit, props.open, props.onClose]);

  return (
    <Modal visible={props.open} animationType="fade" onRequestClose={props.onClose} presentationStyle="fullScreen" statusBarTranslucent navigationBarTranslucent>
      <View style={{ flex: 1, backgroundColor: theme.colors.surface0, paddingTop: pad, paddingBottom: compact ? 24 : 12 }}>
        <ImageControls
          label={props.label}
          detail={detailFor(image)}
          scaleLabel={mode === "fit" ? "Fit" : formatScale(displayed)}
          fitActive={mode === "fit"}
          actualActive={mode === "factor" && Math.abs(factor - 1) < 0.02}
          onStep={(direction) => {
            setMode("factor");
            setFactor(stepScale(displayed, direction, fit));
          }}
          onFit={() => setMode("fit")}
          onActual={() => {
            setMode("factor");
            setFactor(clampScale(1, fit));
          }}
          onSave={props.onSave}
          saving={props.saving}
          onClose={props.onClose}
          theme={theme}
          compact={compact}
          disabled={!natural}
        />
        <View
          style={{ flex: 1, backgroundColor: theme.colors.surface2 }}
          onLayout={(event) => {
            const { width, height } = event.nativeEvent.layout;
            setViewport((current) => (current.width === width && current.height === height ? current : { width, height }));
          }}
        >
          {natural && viewport.width > 0 && viewport.height > 0 ? (
            <ImageStage
              uri={image.uri}
              natural={natural}
              viewport={viewport}
              mode={mode}
              factor={factor}
              label={props.label}
              nudge={nudge}
              onFactor={(next) => {
                setMode("factor");
                setFactor(next);
              }}
            />
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

function detailFor(image: LoadedImage): string | null {
  const parts: string[] = [];
  if (image.width && image.height) parts.push(`${image.width} × ${image.height}`);
  if (image.bytes) parts.push(formatBytes(image.bytes));
  return parts.length > 0 ? parts.join(" · ") : null;
}
