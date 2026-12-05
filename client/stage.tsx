import { useCallback, useEffect, useRef, useState } from "react";
import { Image, PanResponder, View } from "react-native";
import { clampScale } from "../shared/scale.ts";
import { bindWheel } from "./web.ts";

interface Size {
  width: number;
  height: number;
}

/**
 * Draws an image at a fraction of its pixel size inside a fixed viewport.
 * One finger pans once the image is larger than the viewport. Two fingers pinch.
 * The wheel zooms toward the pointer on desktop.
 */
export function ImageStage(props: {
  uri: string;
  natural: Size;
  viewport: Size;
  mode: "fit" | "factor";
  factor: number;
  label: string;
  nudge: { id: number; x: number; y: number } | null;
  onFactor: (factor: number) => void;
}) {
  const { uri, natural, viewport, mode, factor, onFactor } = props;
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const fit = viewport.width > 0 && viewport.height > 0 ? Math.min(viewport.width / natural.width, viewport.height / natural.height) : 1;
  const scale = mode === "fit" ? fit : clampScale(factor, fit);
  const display = { width: Math.max(1, natural.width * scale), height: Math.max(1, natural.height * scale) };

  useEffect(() => {
    setPan({ x: 0, y: 0 });
  }, [mode, uri]);

  const panRef = useRef(pan);
  panRef.current = pan;
  const geometry = useRef({ scale, display, viewport, natural, fit });
  geometry.current = { scale, display, viewport, natural, fit };
  const onFactorRef = useRef(onFactor);
  onFactorRef.current = onFactor;
  const start = useRef({ pan, scale, distance: 0 });

  const responder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (event, gesture) => {
        if ((event.nativeEvent.touches?.length ?? 0) >= 2) return true;
        const box = geometry.current;
        const larger = box.display.width > box.viewport.width + 1 || box.display.height > box.viewport.height + 1;
        return larger && (Math.abs(gesture.dx) > 3 || Math.abs(gesture.dy) > 3);
      },
      onPanResponderGrant: (event) => {
        const distance = touchDistance(event.nativeEvent.touches);
        start.current = { pan: panRef.current, scale: geometry.current.scale, distance: distance ?? 0 };
      },
      onPanResponderMove: (event, gesture) => {
        const distance = touchDistance(event.nativeEvent.touches);
        const origin = start.current;
        if (distance && origin.distance > 0) {
          onFactorRef.current(clampScale(origin.scale * (distance / origin.distance), geometry.current.fit));
          return;
        }
        const box = geometry.current;
        setPan(clampPan({ x: origin.pan.x + gesture.dx, y: origin.pan.y + gesture.dy }, box.display, box.viewport));
      },
    }),
  ).current;

  useEffect(() => {
    if (!props.nudge) return;
    const box = geometry.current;
    setPan((current) => clampPan({ x: current.x + (props.nudge?.x ?? 0), y: current.y + (props.nudge?.y ?? 0) }, box.display, box.viewport));
  }, [props.nudge]);

  const unbind = useRef<(() => void) | null>(null);
  const setNode = useCallback((node: View | null) => {
    unbind.current?.();
    unbind.current = node
      ? bindWheel(node, (zoom) => {
          const box = geometry.current;
          const next = clampScale(box.scale * Math.exp(-zoom.deltaY * 0.0015), box.fit);
          const left = (box.viewport.width - box.display.width) / 2 + panRef.current.x;
          const top = (box.viewport.height - box.display.height) / 2 + panRef.current.y;
          const imageX = (zoom.offsetX - left) / box.scale;
          const imageY = (zoom.offsetY - top) / box.scale;
          const nextWidth = box.natural.width * next;
          const nextHeight = box.natural.height * next;
          setPan(
            clampPan(
              {
                x: zoom.offsetX - imageX * next - (box.viewport.width - nextWidth) / 2,
                y: zoom.offsetY - imageY * next - (box.viewport.height - nextHeight) / 2,
              },
              { width: nextWidth, height: nextHeight },
              box.viewport,
            ),
          );
          onFactorRef.current(next);
        })
      : null;
  }, []);
  useEffect(() => () => unbind.current?.(), []);

  const left = (viewport.width - display.width) / 2 + pan.x;
  const top = (viewport.height - display.height) / 2 + pan.y;

  return (
    <View ref={setNode} style={{ width: viewport.width, height: viewport.height, overflow: "hidden" }} {...responder.panHandlers}>
      <Image
        source={{ uri }}
        accessibilityLabel={props.label}
        resizeMode="contain"
        style={{ position: "absolute", left, top, width: display.width, height: display.height }}
      />
    </View>
  );
}

function touchDistance(touches: readonly { pageX: number; pageY: number }[] | undefined): number | null {
  const first = touches?.[0];
  const second = touches?.[1];
  if (!first || !second) return null;
  return Math.hypot(first.pageX - second.pageX, first.pageY - second.pageY);
}

function clampPan(pan: { x: number; y: number }, display: Size, viewport: Size): { x: number; y: number } {
  const limitX = Math.max(0, (display.width - viewport.width) / 2) + 48;
  const limitY = Math.max(0, (display.height - viewport.height) / 2) + 48;
  return {
    x: Math.min(limitX, Math.max(-limitX, pan.x)),
    y: Math.min(limitY, Math.max(-limitY, pan.y)),
  };
}
