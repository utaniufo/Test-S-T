import { getAspect, type SceneElement } from "./elements";

/** Empty border around the artboard, in artboard px. Layers stay inside it. */
export type Padding = { top: number; right: number; bottom: number; left: number };
export type Bounds = Padding;
export const PADDING_SIDES = ["top", "right", "bottom", "left"] as const;
export const DEFAULT_PADDING: Padding = { top: 40, right: 40, bottom: 40, left: 40 };

/** Some room for layers always remains between two opposite paddings. */
const MIN_ROOM = 40;

export function readPadding(value: unknown): Padding {
  const raw = (value && typeof value === "object" ? value : {}) as Partial<Record<keyof Padding, unknown>>;
  const side = (key: keyof Padding) => {
    const amount = raw[key];
    return typeof amount === "number" && Number.isFinite(amount) ? Math.max(0, amount) : DEFAULT_PADDING[key];
  };
  return { top: side("top"), right: side("right"), bottom: side("bottom"), left: side("left") };
}

/** Edges of the free area as coordinates: x of left and right, y of top and bottom. */
export function getBounds(padding: Padding, width: number, height: number): Bounds {
  const fit = (start: number, end: number, size: number) => {
    const scale = Math.min(1, Math.max(0, size - MIN_ROOM) / Math.max(1, start + end));
    return [start * scale, size - end * scale] as const;
  };
  const [left, right] = fit(padding.left, padding.right, width);
  const [top, bottom] = fit(padding.top, padding.bottom, height);
  return { top, right, bottom, left };
}

/** Keeps the same visual weight when the artboard size changes. */
export function scalePadding(
  padding: Padding,
  from: { width: number; height: number },
  to: { width: number; height: number },
): Padding {
  const ratio = Math.min(to.width, to.height) / Math.min(from.width, from.height);
  return {
    top: padding.top * ratio,
    right: padding.right * ratio,
    bottom: padding.bottom * ratio,
    left: padding.left * ratio,
  };
}

export type TextMeasure = {
  height: (element: SceneElement) => number;
  fit: (element: SceneElement) => number;
};

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), Math.max(min, max));

/**
 * Moves, and only if needed shrinks, a layer so it stays inside the padding.
 * Text boxes grow with their text, so no line can hang out over the edge.
 */
export function constrain(element: SceneElement, bounds: Bounds, measure?: TextMeasure): SceneElement {
  const maxW = bounds.right - bounds.left;
  const maxH = bounds.bottom - bounds.top;
  const aspect = getAspect(element);
  const next = { ...element };
  if (aspect) {
    next.w = Math.min(element.w, maxW, maxH * aspect);
    if (next.w !== element.w) next.h = next.w / aspect;
  } else {
    next.w = Math.min(element.w, maxW);
    next.h = Math.min(element.h, maxH);
  }
  if (element.kind === "text" && measure) {
    let needed = measure.height(next);
    if (needed > maxH) {
      next.size = measure.fit({ ...next, h: maxH });
      needed = measure.height(next);
    }
    if (needed > next.h + 2) {
      const grown = Math.min(needed, maxH);
      const share = element.valign === "bottom" ? 1 : element.valign === "middle" ? 0.5 : 0;
      next.y -= (grown - next.h) * share;
      next.h = grown;
    }
  }
  next.x = clamp(next.x, bounds.left, bounds.right - next.w);
  next.y = clamp(next.y, bounds.top, bounds.bottom - next.h);
  return next;
}
