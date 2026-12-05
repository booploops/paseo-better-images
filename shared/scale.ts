/** Steps the plus and minus buttons land on, as a fraction of the image's pixel size. */
export const SCALE_STEPS = [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4, 6, 8] as const;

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
