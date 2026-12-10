import { useCallback, useEffect, useRef, useState } from "react";
import { Image, PanResponder, View, type GestureResponderEvent, type PanResponderGestureState, type ImageProps } from "react-native";
import { clampScale } from "../shared/scale.ts";
import { beginTouchGesture, moveTouchGesture, clampPan, type TouchGesture } from "../shared/gestures.ts";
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
  onLoad?: ImageProps["onLoad"];
  onError?: ImageProps["onError"];
}) {
  const { uri, natural, viewport, mode, factor, onFactor } = props;
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const fit = viewport.width > 0 && viewport.height > 0 ? Math.min(viewport.width / natural.width, viewport.height / natural.height) : 1;
  const scale = mode === "fit" ? fit : clampScale(factor, fit);
  const display = { width: Math.max(1, natural.width * scale), height: Math.max(1, natural.height * scale) };

  useEffect(() => {
    setPan({ x: 0, y: 0 });
  }, [uri]);

  useEffect(() => {
    if (mode === "fit") setPan({ x: 0, y: 0 });
  }, [mode]);

  const visiblePan = clampPan(pan, display, viewport);
  const panRef = useRef(visiblePan);
  panRef.current = visiblePan;
  const geometry = useRef({ scale, display, viewport, natural, fit });
  geometry.current = { scale, display, viewport, natural, fit };
  const onFactorRef = useRef(onFactor);
  onFactorRef.current = onFactor;
  const start = useRef<TouchGesture | null>(null);
  const wantsGesture = (event: GestureResponderEvent, gesture: PanResponderGestureState) => {
    if (event.nativeEvent.touches.length >= 2) return true;
    const box = geometry.current;
    const larger = box.display.width > box.viewport.width + 1 || box.display.height > box.viewport.height + 1;
    return larger && (Math.abs(gesture.dx) > 3 || Math.abs(gesture.dy) > 3);
  };
  const touchBox = () => ({ ...geometry.current, pan: panRef.current });

  const responder = useRef(
    PanResponder.create({
      // Capture a second finger before the inline Pressable or chat scroller takes the gesture.
      onStartShouldSetPanResponderCapture: (event) => event.nativeEvent.touches.length >= 2,
      onMoveShouldSetPanResponderCapture: wantsGesture,
      onMoveShouldSetPanResponder: wantsGesture,
      onPanResponderGrant: (event) => {
        start.current = beginTouchGesture(touchPoints(event), touchBox());
      },
      onPanResponderMove: (event) => {
        const points = touchPoints(event);
        const box = touchBox();
        const next = moveTouchGesture(start.current ?? beginTouchGesture(points, box), points, box);
        start.current = next.origin;
        panRef.current = next.pan;
        setPan(next.pan);
        if (next.scale !== box.scale) {
          // Touch events can arrive before React commits the parent's new factor.
          geometry.current = { ...geometry.current, scale: next.scale,
            display: { width: box.natural.width * next.scale, height: box.natural.height * next.scale } };
          onFactorRef.current(next.scale);
        }
      },
      onPanResponderRelease: () => { start.current = null; },
      onPanResponderTerminate: () => { start.current = null; },
      onPanResponderTerminationRequest: () => false,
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

  const left = (viewport.width - display.width) / 2 + visiblePan.x;
  const top = (viewport.height - display.height) / 2 + visiblePan.y;

  return (
    <View ref={setNode} style={{ width: viewport.width, height: viewport.height, overflow: "hidden" }} {...responder.panHandlers}>
      <View pointerEvents="none" style={{ position: "absolute", left: 0, top: 0, width: viewport.width, height: viewport.height }}>
        <Image
          source={{ uri }}
          accessibilityLabel={props.label}
          onLoad={props.onLoad}
          onError={props.onError}
          resizeMode="contain"
          style={{ position: "absolute", left, top, width: display.width, height: display.height }}
        />
      </View>
    </View>
  );
}

function touchPoints(event: GestureResponderEvent) {
  return event.nativeEvent.touches.map((touch) => ({ identifier: touch.identifier, x: touch.locationX, y: touch.locationY }));
}
