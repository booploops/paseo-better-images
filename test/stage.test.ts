import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { URL } from "node:url";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import * as gestures from "../shared/gestures.ts";
import * as scale from "../shared/scale.ts";

// Exercise the actual component's responder callbacks and effects without loading a native renderer.
function stageHarness() {
  let cursor = 0;
  const hooks: any[] = [];
  let effects: (() => void)[] = [];
  const react = {
    useState(initial: any) {
      const i = cursor++;
      hooks[i] ??= { value: typeof initial === "function" ? initial() : initial };
      return [hooks[i].value, (value: any) => { hooks[i].value = typeof value === "function" ? value(hooks[i].value) : value; }];
    },
    useRef(initial: any) { const i = cursor++; return hooks[i] ??= { current: initial }; },
    useCallback(callback: any) { return callback; },
    useEffect(callback: () => void, dependencies: any[]) {
      const i = cursor++;
      if (!hooks[i] || dependencies.some((d, j) => !Object.is(d, hooks[i][j]))) effects.push(callback);
      hooks[i] = dependencies;
    },
  };
  const exports: any = {};
  const code = ts.transpileModule(readFileSync(new URL("../client/stage.tsx", import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const modules: Record<string, any> = {
    react,
    "react/jsx-runtime": { jsx: (type: any, props: any) => ({ type, props }) },
    "react-native": { Image: "Image", View: "View", PanResponder: { create: (callbacks: any) => ({ panHandlers: callbacks }) } },
    "../shared/scale.ts": scale,
    "../shared/gestures.ts": gestures,
    "./web.ts": { bindWheel: () => () => {} },
  };
  runInNewContext(code, { exports, require: (name: string) => {
    assert.ok(name in modules, `Unexpected import: ${name}`);
    return modules[name];
  } });
  let props: any = {
    uri: "data:image/png;base64,test", label: "test", natural: { width: 3000, height: 2000 },
    viewport: { width: 600, height: 400 }, mode: "fit", factor: 1, nudge: null,
    onFactor: (factor: number) => { props = { ...props, mode: "factor", factor }; },
  };
  return {
    render(update = {}) {
      props = { ...props, ...update }; cursor = 0; effects = [];
      const tree = exports.ImageStage(props);
      effects.forEach((effect) => effect());
      return tree;
    },
  };
}
const event = (...points: [string, number, number][]) => ({ nativeEvent: {
  touches: points.map(([identifier, locationX, locationY]) => ({ identifier, locationX, locationY })),
} });

test("native stage captures a pinch from Fit and preserves its focal pan across the mode change", () => {
  const h = stageHarness();
  const stage = h.render();
  assert.equal(stage.props.onStartShouldSetPanResponderCapture(event(["1", 100, 100], ["2", 200, 100])), true);
  stage.props.onPanResponderGrant(event(["1", 100, 100], ["2", 200, 100]));
  stage.props.onPanResponderMove(event(["1", 50, 100], ["2", 250, 100]));
  h.render(); // Fit -> factor effects must not reset pan.
  const next = h.render();
  const image = next.props.children.props.children;
  assert.equal(next.props.children.props.pointerEvents, "none");
  assert.equal(image.props.style.width, 1200);
  assert.equal(image.props.style.left, -150);
  assert.equal(image.props.style.top, -100);
  assert.equal(next.props.onPanResponderTerminationRequest(), false);
});

test("native stage changes from drag to pinch and back without using accumulated drag offsets", () => {
  const h = stageHarness();
  const stage = h.render({ mode: "factor", factor: 0.4 });
  stage.props.onPanResponderGrant(event(["1", 200, 150]));
  stage.props.onPanResponderMove(event(["1", 230, 170]));
  stage.props.onPanResponderMove(event(["1", 230, 170], ["2", 330, 170]));
  stage.props.onPanResponderMove(event(["1", 180, 170], ["2", 380, 170]));
  stage.props.onPanResponderMove(event(["1", 180, 170]));
  stage.props.onPanResponderMove(event(["1", 205, 180]));
  const image = h.render().props.children.props.children;
  assert.equal(image.props.style.width, 2400);
  assert.equal(image.props.style.left, -795);
  assert.equal(image.props.style.top, -520);
});
