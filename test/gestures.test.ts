import assert from "node:assert/strict";
import { test } from "node:test";
import { beginTouchGesture, moveTouchGesture, clampPan, type ImageGeometry, type TouchPoint } from "../shared/gestures.ts";

const initial: ImageGeometry = {
  natural: { width: 3000, height: 2000 }, viewport: { width: 600, height: 400 },
  fit: 0.2, scale: 0.4, pan: { x: 20, y: -10 },
};
const touch = (identifier: number, x: number, y: number): TouchPoint => ({ identifier, x, y });
const imagePoint = (box: ImageGeometry, point: { x: number; y: number }) => ({
  x: (point.x - box.viewport.width / 2 - box.pan.x) / box.scale,
  y: (point.y - box.viewport.height / 2 - box.pan.y) / box.scale,
});

test("pinch keeps the image point beneath the moving finger midpoint", () => {
  const start = beginTouchGesture([touch(1, 100, 100), touch(2, 200, 100)], initial);
  const next = moveTouchGesture(start, [touch(1, 60, 130), touch(2, 260, 130)], initial);
  assert.equal(next.scale, 0.8);
  assert.deepEqual(imagePoint({ ...initial, ...next }, { x: 160, y: 130 }), imagePoint(initial, { x: 150, y: 100 }));
});

test("adding a second finger during a pan starts a new pinch baseline", () => {
  const start = beginTouchGesture([touch(1, 200, 150)], initial);
  const drag = moveTouchGesture(start, [touch(1, 230, 170)], initial);
  const box = { ...initial, ...drag };
  const rebase = moveTouchGesture(start, [touch(1, 230, 170), touch(2, 330, 170)], box);
  assert.deepEqual(rebase.pan, drag.pan);
  assert.equal(rebase.scale, drag.scale);
  const pinch = moveTouchGesture(rebase.origin, [touch(1, 180, 170), touch(2, 380, 170)], box);
  assert.equal(pinch.scale, 0.8);
});

test("lifting either finger after a pinch continues panning without a jump", () => {
  const start = beginTouchGesture([touch(1, 200, 150), touch(2, 300, 150)], initial);
  const pinch = moveTouchGesture(start, [touch(1, 150, 150), touch(2, 350, 150)], initial);
  const box = { ...initial, ...pinch };
  for (const remaining of [touch(1, 150, 150), touch(2, 350, 150)]) {
    const rebase = moveTouchGesture(start, [remaining], box);
    assert.deepEqual(rebase.pan, pinch.pan);
    const drag = moveTouchGesture(rebase.origin, [{ ...remaining, x: remaining.x + 25, y: remaining.y + 10 }], box);
    assert.deepEqual(drag.pan, { x: pinch.pan.x + 25, y: pinch.pan.y + 10 });
    assert.equal(drag.scale, pinch.scale);
  }
});

test("replacing a finger rebases even when the touch count stays the same", () => {
  const start = beginTouchGesture([touch(1, 100, 100), touch(2, 200, 100)], initial);
  const next = moveTouchGesture(start, [touch(2, 200, 100), touch(3, 500, 300)], initial);
  assert.equal(next.scale, initial.scale);
  assert.deepEqual(next.pan, initial.pan);
});

test("coincident fingers acquire a usable baseline before zooming", () => {
  const start = beginTouchGesture([touch(1, 200, 200), touch(2, 200, 200)], initial);
  const rebase = moveTouchGesture(start, [touch(1, 150, 200), touch(2, 250, 200)], initial);
  assert.equal(rebase.scale, initial.scale);
  const next = moveTouchGesture(rebase.origin, [touch(1, 100, 200), touch(2, 300, 200)], initial);
  assert.equal(next.scale, 0.8);
});

test("zoom and pan remain bounded, including after viewport changes", () => {
  const start = beginTouchGesture([touch(1, 200, 200), touch(2, 201, 200)], initial);
  const next = moveTouchGesture(start, [touch(1, 0, 0), touch(2, 1000, 1000)], initial);
  assert.equal(next.scale, 8);
  assert.deepEqual(clampPan({ x: 9999, y: -9999 }, { width: 600, height: 400 }, initial.viewport), { x: 48, y: -48 });
  assert.deepEqual(moveTouchGesture(start, [], initial).pan, initial.pan);
});
