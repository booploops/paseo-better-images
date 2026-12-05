/** Steps the plus and minus buttons land on, as a fraction of the image's pixel size. */
export const SCALE_STEPS = [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4, 6, 8] as const;

/** Heights offered for the inline preview. The full-screen viewer ignores this. */
export const INLINE_MAX_HEIGHTS = [480, 640, 720, 960, 1200] as const;

/** Tall enough to read a screenshot, short enough that a 4K frame does not fill a large monitor. */
export const DEFAULT_INLINE_MAX_HEIGHT = 720;

export type InlineMaxHeight = (typeof INLINE_MAX_HEIGHTS)[number] | null;

export interface PreviewBox {
  width: number;
  height: number;
  /** Displayed width divided by the image's pixel width. Never above 1. */
  scale: number;
}

/**
 * Size of the inline preview. The picture stays within the column and its own
 * pixels, and within `maxHeight` when that is set. `null` leaves the height uncapped.
 */
export function inlinePreviewBox(
  natural: { width: number; height: number },
  column: number,
  maxHeight: number | null,
): PreviewBox {
  if (!(natural.width > 0) || !(natural.height > 0) || !(column > 0)) {
    return { width: 0, height: 0, scale: 1 };
  }
  const widthScale = Math.min(1, column / natural.width);
  const heightScale = maxHeight != null && maxHeight > 0 ? Math.min(1, maxHeight / natural.height) : 1;
  const scale = Math.min(widthScale, heightScale);
  return { width: natural.width * scale, height: natural.height * scale, scale };
}

/** The stored cap, also kept inside the window so the preview cannot be taller than the screen. */
export function effectiveInlineMaxHeight(choice: number | null, windowHeight: number): number | null {
  if (choice == null) return null;
  if (!(windowHeight > 0)) return choice;
  return Math.min(choice, Math.max(240, windowHeight * 0.7));
}

/** Keeps a scale inside the range where the whole image can still be fitted and 8× is reachable. */
export function clampScale(value: number, fit: number): number {
  const safeFit = Number.isFinite(fit) && fit > 0 ? fit : 1;
  const min = Math.min(safeFit, 0.25);
  const max = Math.max(safeFit, 8);
  if (!Number.isFinite(value)) return safeFit;
  return Math.min(max, Math.max(min, value));
}

/** The next button stop above or below `current`. `fit` is the scale that shows the whole image. */
export function stepScale(current: number, direction: 1 | -1, fit: number): number {
  const min = Math.min(fit, 0.25);
  const max = Math.max(fit, 8);
  const pool = SCALE_STEPS.filter((step) => step >= min - 0.001 && step <= max + 0.001);
  const steps = pool.length > 0 ? pool : SCALE_STEPS;
  if (direction > 0) {
    const next = steps.find((step) => step > current + 0.01);
    return clampScale(next ?? current * 1.25, fit);
  }
  const next = [...steps].reverse().find((step) => step < current - 0.01);
  return clampScale(next ?? current / 1.25, fit);
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "";
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(bytes < 10 * 1024 * 1024 ? 1 : 0)} MB`;
}

export function formatScale(factor: number): string {
  if (!Number.isFinite(factor) || factor <= 0) return "Fit";
  return `${Math.round(factor * 100)}%`;
}
