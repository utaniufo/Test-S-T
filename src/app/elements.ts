export type ElementKind = "photo" | "image";

/** One item on the artboard. All geometry is in artboard pixels. */
export type SceneElement = {
  id: string;
  kind: ElementKind;
  name: string;
  visible: boolean;
  x: number;
  y: number;
  w: number;
  h: number;
  /** File name in /images; empty for a photo still to be added. */
  image: string;
  /** Image only: width / height of the file, kept while resizing. */
  aspect: number;
  /** Photo only: crop zoom and focus point (0..1). */
  zoom: number;
  focusX: number;
  focusY: number;
};

const BASE: Omit<SceneElement, "id" | "kind" | "name"> = {
  visible: true,
  x: 0,
  y: 0,
  w: 400,
  h: 100,
  image: "",
  aspect: 1,
  zoom: 1,
  focusX: 0.5,
  focusY: 0.35,
};

export function createElement(
  patch: Partial<SceneElement> & Pick<SceneElement, "id" | "kind" | "name">,
): SceneElement {
  return { ...BASE, ...patch };
}

/** Locked width / height ratio, for layers that must not be distorted. */
export function getAspect(element: SceneElement): number | undefined {
  return element.kind === "image" ? element.aspect : undefined;
}

const IMAGE_NAME = /^[a-f0-9]{20}\.[a-z]{3,4}$/;

function num(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

/** Tolerant reader: persisted or hand-edited template files may miss fields. */
export function readElements(value: unknown): SceneElement[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry): SceneElement[] => {
    if (!entry || typeof entry !== "object") return [];
    const raw = entry as Partial<SceneElement>;
    if (typeof raw.id !== "string" || typeof raw.kind !== "string") return [];
    // Old templates may still carry text and logo layers; the app has no text any more.
    if (!["photo", "image"].includes(raw.kind)) return [];
    return [
      {
        id: raw.id,
        kind: raw.kind as ElementKind,
        name: typeof raw.name === "string" ? raw.name : "Layer",
        visible: raw.visible !== false,
        x: num(raw.x, BASE.x),
        y: num(raw.y, BASE.y),
        w: Math.max(4, num(raw.w, BASE.w)),
        h: Math.max(4, num(raw.h, BASE.h)),
        image: typeof raw.image === "string" && IMAGE_NAME.test(raw.image) ? raw.image : "",
        aspect: Math.max(0.01, num(raw.aspect, BASE.aspect)),
        zoom: Math.max(1, num(raw.zoom, BASE.zoom)),
        focusX: num(raw.focusX, BASE.focusX),
        focusY: num(raw.focusY, BASE.focusY),
      },
    ];
  });
}
