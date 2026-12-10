import { clampScale } from "./scale.ts";

export interface Point { x: number; y: number }
export interface Size { width: number; height: number }
export interface TouchPoint extends Point { identifier: string | number }
export interface ImageGeometry {
  scale: number;
  pan: Point;
  natural: Size;
  viewport: Size;
  fit: number;
}
export interface TouchGesture {
  points: TouchPoint[];
  scale: number;
  pan: Point;
}

export function clampPan(pan: Point, display: Size, viewport: Size): Point {
  const limitX = Math.max(0, (display.width - viewport.width) / 2) + 48;
  const limitY = Math.max(0, (display.height - viewport.height) / 2) + 48;
  return { x: Math.min(limitX, Math.max(-limitX, pan.x)), y: Math.min(limitY, Math.max(-limitY, pan.y)) };
}

export function beginTouchGesture(points: readonly TouchPoint[], box: ImageGeometry): TouchGesture {
  return { points: points.slice(0, 2), scale: box.scale, pan: { ...box.pan } };
}

/** Rebase when fingers are added, lifted or replaced; never reuse a drag's origin for a pinch. */
export function moveTouchGesture(origin: TouchGesture, touches: readonly TouchPoint[], box: ImageGeometry) {
  const points = touches.slice(0, 2);
  if (points.length !== origin.points.length || points.some((p) => !origin.points.some((o) => o.identifier === p.identifier))) {
    return { origin: beginTouchGesture(points, box), scale: box.scale, pan: box.pan };
  }
  if (points.length === 0) return { origin, scale: box.scale, pan: box.pan };
  const first = origin.points[0]!;
  const current = points[0]!;
  let scale = origin.scale;
  let pan: Point;
  if (points.length === 2) {
    const second = origin.points[1]!;
    const other = points[1]!;
    const distance = Math.hypot(second.x - first.x, second.y - first.y);
    // Coincident fingers have no usable scale baseline yet.
    if (distance < 1) return { origin: beginTouchGesture(points, box), scale: box.scale, pan: box.pan };
    scale = clampScale(origin.scale * Math.hypot(other.x - current.x, other.y - current.y) / distance, box.fit);
    const start = { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 };
    const focus = { x: (current.x + other.x) / 2, y: (current.y + other.y) / 2 };
    // Keep the image point under the pinch midpoint under the fingers as they move.
    pan = {
      x: focus.x - box.viewport.width / 2 - (start.x - box.viewport.width / 2 - origin.pan.x) * scale / origin.scale,
      y: focus.y - box.viewport.height / 2 - (start.y - box.viewport.height / 2 - origin.pan.y) * scale / origin.scale,
    };
  } else {
    pan = { x: origin.pan.x + current.x - first.x, y: origin.pan.y + current.y - first.y };
  }
  return { origin, scale, pan: clampPan(pan, { width: box.natural.width * scale, height: box.natural.height * scale }, box.viewport) };
}
