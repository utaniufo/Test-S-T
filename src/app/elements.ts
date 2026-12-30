export type ElementKind = "text" | "showtell" | "epam" | "photo" | "image";
export type HorizontalAlign = "left" | "center" | "right";
export type VerticalAlign = "top" | "middle" | "bottom";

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
  /** Text only. */
  text: string;
  size: number;
  weight: number;
  lineHeight: number;
  /** Extra space between letters, in percent of the font size. */
  letterSpacing: number;
  align: HorizontalAlign;
  valign: VerticalAlign;
  /** Photo and image: file name in /images; empty for a photo still to be added. */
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
  text: "",
  size: 40,
  weight: 400,
  lineHeight: 1.3,
  letterSpacing: 0,
  align: "left",
  valign: "top",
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

/** Letter spacing in px. */
export function getTracking(element: SceneElement, size = element.size): number {
  return (size * element.letterSpacing) / 100;
}

/**
 * Browsers also add the spacing after the last letter, which pulls centred and
 * right-aligned lines off their edge. Shift text by this much to undo it.
 */
export function getTrackingShift(element: SceneElement): number {
  const share = element.align === "right" ? 1 : element.align === "center" ? 0.5 : 0;
  return getTracking(element) * share;
}

export const LOGO_ASPECT: Partial<Record<ElementKind, number>> = {
  showtell: 93 / 64,
  epam: 145 / 51,
};

/** Locked width / height ratio, for layers that must not be distorted. */
export function getAspect(element: SceneElement): number | undefined {
  return element.kind === "image" ? element.aspect : LOGO_ASPECT[element.kind];
}

const IMAGE_NAME = /^[a-f0-9]{20}\.[a-z]{3,4}$/;

export const TEXT_WEIGHTS = [
  { label: "Thin", value: "100" },
  { label: "Light", value: "300" },
  { label: "Regular", value: "400" },
  { label: "Medium", value: "500" },
  { label: "SemiBold", value: "600" },
  { label: "Bold", value: "700" },
];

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
    if (!["text", "showtell", "epam", "photo", "image"].includes(raw.kind)) return [];
    return [
      {
        id: raw.id,
        kind: raw.kind,
        name: typeof raw.name === "string" ? raw.name : "Layer",
        visible: raw.visible !== false,
        x: num(raw.x, BASE.x),
        y: num(raw.y, BASE.y),
        w: Math.max(4, num(raw.w, BASE.w)),
        h: Math.max(4, num(raw.h, BASE.h)),
        text: typeof raw.text === "string" ? raw.text : "",
        size: Math.max(4, num(raw.size, BASE.size)),
        weight: num(raw.weight, BASE.weight),
        lineHeight: num(raw.lineHeight, BASE.lineHeight),
        letterSpacing: num(raw.letterSpacing, BASE.letterSpacing),
        align: raw.align ?? BASE.align,
        valign: raw.valign ?? BASE.valign,
        image: typeof raw.image === "string" && IMAGE_NAME.test(raw.image) ? raw.image : "",
        aspect: Math.max(0.01, num(raw.aspect, BASE.aspect)),
        zoom: Math.max(1, num(raw.zoom, BASE.zoom)),
        focusX: num(raw.focusX, BASE.focusX),
        focusY: num(raw.focusY, BASE.focusY),
      },
    ];
  });
}
