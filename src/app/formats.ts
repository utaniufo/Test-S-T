import type { SceneElement } from "./elements";

/**
 * Standard sizes. To add one, append an entry here. Every size starts empty:
 * the artboard only holds the glass effect and whatever picture the user adds.
 */
export type Format = {
  id: string;
  group: string;
  label: string;
  width: number;
  height: number;
};

/** Position and size of the glass area, in percent of the artboard. */
export type AreaPercent = { x: number; y: number; w: number; h: number };

export const FORMATS: readonly Format[] = [
  { id: "web-cover", group: "Community", label: "Season cover", width: 1754, height: 662 },
  { id: "web-cover-mobile", group: "Community", label: "Season cover, mobile", width: 876, height: 774 },
  { id: "web-event", group: "Community", label: "Event banner", width: 1802, height: 930 },
  { id: "web-card", group: "Community", label: "Event card", width: 772, height: 650 },
  { id: "email-header", group: "Email", label: "Header", width: 1400, height: 650 },
  { id: "email-speaker", group: "Email", label: "Speaker strip", width: 1400, height: 226 },
  { id: "email-section", group: "Email", label: "Section band", width: 1400, height: 380 },
  { id: "ig-square", group: "Instagram", label: "Square post", width: 1080, height: 1080 },
  { id: "ig-portrait", group: "Instagram", label: "Portrait post", width: 1080, height: 1350 },
  { id: "ig-story", group: "Instagram", label: "Story / Reel", width: 1080, height: 1920 },
  { id: "social-link", group: "Social & screen", label: "LinkedIn / link preview", width: 1200, height: 627 },
  { id: "screen-hd", group: "Social & screen", label: "Slide / call background", width: 1920, height: 1080 },
];

export const DEFAULT_FORMAT_ID = "web-event";

export function getFormat(id: unknown): Format | undefined {
  return FORMATS.find((format) => format.id === id);
}

/** A new artboard has no layers: the effect is generated, nothing is typed. */
export function createFormatElements(_format: Format): SceneElement[] {
  return [];
}

export const AREA_DEFAULTS: AreaPercent = { x: 48, y: 0, w: 56, h: 100 };

/**
 * Scales the picture layers on the artboard from one size to another, keeping
 * their relative position. Layers are the only objects an artboard has now.
 */
export function relayoutElements(
  elements: readonly SceneElement[],
  from: { width: number; height: number },
  to: { width: number; height: number },
): SceneElement[] {
  const ratio = Math.sqrt((to.width * to.height) / (from.width * from.height));
  return elements.map((element) => {
    const w = element.w * ratio;
    const h = element.kind === "image" ? w / element.aspect : element.h * ratio;
    return {
      ...element,
      w,
      h,
      x: (element.x + element.w / 2) * (to.width / from.width) - w / 2,
      y: (element.y + element.h / 2) * (to.height / from.height) - h / 2,
    };
  });
}
