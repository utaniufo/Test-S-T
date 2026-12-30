import {
  createElement,
  LOGO_ASPECT,
  type HorizontalAlign,
  type SceneElement,
  type VerticalAlign,
} from "./elements";

/**
 * Standard sizes. To add one, append an entry here: every size places the shared
 * layers by id, so text written once follows you from format to format.
 */
type Slot = {
  x: number;
  y: number;
  w: number;
  h?: number;
  size?: number;
  weight?: number;
  lineHeight?: number;
  align?: HorizontalAlign;
  valign?: VerticalAlign;
};

export type SlotId =
  | "showtell"
  | "eyebrow"
  | "title"
  | "meta"
  | "photo"
  | "speaker"
  | "role"
  | "epam";

/** Position and size of the glass area, in percent of the artboard. */
export type AreaPercent = { x: number; y: number; w: number; h: number };

export type Format = {
  id: string;
  group: string;
  label: string;
  width: number;
  height: number;
  slots: Partial<Record<SlotId, Slot>>;
  area: AreaPercent;
};

const TITLE = { weight: 400, lineHeight: 1.24 } as const;
const BOLD = { weight: 700, lineHeight: 1.3 } as const;
const BODY = { weight: 400, lineHeight: 1.6 } as const;

export const FORMATS: readonly Format[] = [
  {
    id: "web-cover",
    group: "Community",
    label: "Season cover",
    width: 1754,
    height: 662,
    slots: {
      eyebrow: { x: 116, y: 78, w: 800, h: 46, size: 34, ...BOLD },
      showtell: { x: 1388, y: 84, w: 254 },
      title: { x: 116, y: 208, w: 1060, h: 236, size: 94, ...TITLE },
      meta: { x: 116, y: 512, w: 760, h: 80, size: 36, valign: "bottom", ...BODY, lineHeight: 1.4 },
    },
    area: { x: 44, y: 34, w: 60, h: 74 },
  },
  {
    id: "web-cover-mobile",
    group: "Community",
    label: "Season cover, mobile",
    width: 876,
    height: 774,
    slots: {
      eyebrow: { x: 44, y: 84, w: 560, h: 40, size: 29, ...BOLD },
      showtell: { x: 644, y: 88, w: 184 },
      title: { x: 44, y: 206, w: 640, h: 330, size: 76, ...TITLE },
      meta: { x: 44, y: 612, w: 420, h: 96, size: 30, valign: "bottom", ...BODY, lineHeight: 1.45 },
    },
    area: { x: 40, y: 58, w: 64, h: 46 },
  },
  {
    id: "web-event",
    group: "Community",
    label: "Event banner",
    width: 1802,
    height: 930,
    slots: {
      showtell: { x: 118, y: 137, w: 146 },
      eyebrow: { x: 1086, y: 130, w: 600, h: 48, size: 34, align: "right", ...BOLD },
      title: { x: 118, y: 312, w: 1060, h: 196, size: 72, ...TITLE },
      photo: { x: 118, y: 572, w: 226, h: 226 },
      speaker: { x: 392, y: 592, w: 500, h: 48, size: 34, ...BOLD },
      role: { x: 392, y: 654, w: 500, h: 122, size: 32, ...BODY, lineHeight: 1.85 },
      meta: { x: 932, y: 676, w: 780, h: 122, size: 32, valign: "bottom", ...BODY, lineHeight: 1.85 },
    },
    area: { x: 48, y: 0, w: 56, h: 100 },
  },
  {
    id: "web-card",
    group: "Community",
    label: "Event card",
    width: 772,
    height: 650,
    slots: {
      title: { x: 64, y: 258, w: 650, h: 334, size: 49, valign: "bottom", ...TITLE, lineHeight: 1.3 },
    },
    area: { x: 18, y: 0, w: 86, h: 62 },
  },
  {
    id: "email-header",
    group: "Email",
    label: "Header",
    width: 1400,
    height: 650,
    slots: {
      showtell: { x: 92, y: 62, w: 140 },
      eyebrow: { x: 760, y: 54, w: 548, h: 42, size: 29, align: "right", ...BOLD },
      title: { x: 88, y: 238, w: 940, h: 176, size: 64, ...TITLE },
      meta: { x: 88, y: 478, w: 900, h: 108, size: 29, valign: "bottom", ...BODY, lineHeight: 1.85 },
    },
    area: { x: 48, y: 0, w: 56, h: 100 },
  },
  {
    id: "email-speaker",
    group: "Email",
    label: "Speaker strip",
    width: 1400,
    height: 226,
    slots: {
      photo: { x: 86, y: 35, w: 156, h: 156 },
      speaker: { x: 278, y: 42, w: 700, h: 40, size: 28, ...BOLD },
      role: { x: 278, y: 88, w: 700, h: 98, size: 26, ...BODY, lineHeight: 1.85 },
      showtell: { x: 1144, y: 65, w: 140 },
    },
    area: { x: 42, y: 0, w: 60, h: 100 },
  },
  {
    id: "email-section",
    group: "Email",
    label: "Section band",
    width: 1400,
    height: 380,
    slots: {
      title: { x: 86, y: 66, w: 900, h: 176, size: 64, ...TITLE },
      meta: { x: 86, y: 256, w: 900, h: 70, size: 28, valign: "bottom", ...BODY, lineHeight: 1.5 },
    },
    area: { x: 48, y: 0, w: 56, h: 100 },
  },
  {
    id: "ig-square",
    group: "Instagram",
    label: "Square post",
    width: 1080,
    height: 1080,
    slots: {
      showtell: { x: 72, y: 72, w: 190 },
      eyebrow: { x: 500, y: 68, w: 508, h: 76, size: 27, align: "right", ...BOLD },
      title: { x: 72, y: 290, w: 936, h: 330, size: 76, ...TITLE },
      photo: { x: 72, y: 664, w: 180, h: 180 },
      speaker: { x: 284, y: 672, w: 700, h: 46, size: 33, ...BOLD },
      role: { x: 284, y: 724, w: 700, h: 110, size: 30, ...BODY, lineHeight: 1.75 },
      meta: { x: 72, y: 898, w: 936, h: 110, size: 29, valign: "bottom", ...BODY, lineHeight: 1.7 },
    },
    area: { x: 34, y: 40, w: 72, h: 66 },
  },
  {
    id: "ig-portrait",
    group: "Instagram",
    label: "Portrait post",
    width: 1080,
    height: 1350,
    slots: {
      showtell: { x: 72, y: 72, w: 210 },
      eyebrow: { x: 500, y: 68, w: 508, h: 76, size: 27, align: "right", ...BOLD },
      title: { x: 72, y: 320, w: 936, h: 420, size: 84, ...TITLE },
      photo: { x: 72, y: 880, w: 216, h: 216 },
      speaker: { x: 324, y: 896, w: 680, h: 48, size: 36, ...BOLD },
      role: { x: 324, y: 956, w: 680, h: 124, size: 32, ...BODY, lineHeight: 1.8 },
      meta: { x: 72, y: 1168, w: 936, h: 110, size: 30, valign: "bottom", ...BODY, lineHeight: 1.7 },
    },
    area: { x: 24, y: 46, w: 82, h: 58 },
  },
  {
    id: "ig-story",
    group: "Instagram",
    label: "Story / Reel",
    width: 1080,
    height: 1920,
    slots: {
      // Instagram covers roughly the top and bottom 250 px with its own UI.
      showtell: { x: 80, y: 270, w: 250 },
      title: { x: 80, y: 560, w: 920, h: 520, size: 88, ...TITLE },
      photo: { x: 80, y: 1160, w: 240, h: 240 },
      speaker: { x: 360, y: 1180, w: 640, h: 50, size: 38, ...BOLD },
      role: { x: 360, y: 1244, w: 640, h: 130, size: 34, ...BODY, lineHeight: 1.8 },
      meta: { x: 80, y: 1480, w: 920, h: 120, size: 32, valign: "bottom", ...BODY, lineHeight: 1.7 },
      eyebrow: { x: 80, y: 1622, w: 920, h: 44, size: 30, ...BOLD },
    },
    area: { x: 0, y: 48, w: 100, h: 52 },
  },
  {
    id: "social-link",
    group: "Social & screen",
    label: "LinkedIn / link preview",
    width: 1200,
    height: 627,
    slots: {
      showtell: { x: 72, y: 64, w: 150 },
      eyebrow: { x: 620, y: 58, w: 508, h: 42, size: 27, align: "right", ...BOLD },
      title: { x: 72, y: 226, w: 860, h: 176, size: 62, ...TITLE },
      meta: { x: 72, y: 462, w: 800, h: 100, size: 27, valign: "bottom", ...BODY, lineHeight: 1.75 },
    },
    area: { x: 46, y: 0, w: 58, h: 100 },
  },
  {
    id: "screen-hd",
    group: "Social & screen",
    label: "Slide / call background",
    width: 1920,
    height: 1080,
    slots: {
      showtell: { x: 120, y: 112, w: 210 },
      eyebrow: { x: 1120, y: 108, w: 680, h: 52, size: 36, align: "right", ...BOLD },
      title: { x: 120, y: 380, w: 1240, h: 260, size: 92, ...TITLE },
      photo: { x: 120, y: 744, w: 224, h: 224 },
      speaker: { x: 392, y: 762, w: 560, h: 50, size: 36, ...BOLD },
      role: { x: 392, y: 824, w: 560, h: 126, size: 33, ...BODY, lineHeight: 1.85 },
      meta: { x: 1000, y: 838, w: 800, h: 130, size: 33, align: "right", valign: "bottom", ...BODY, lineHeight: 1.85 },
    },
    area: { x: 48, y: 0, w: 56, h: 100 },
  },
];

export const DEFAULT_FORMAT_ID = "web-event";

export function getFormat(id: unknown): Format | undefined {
  return FORMATS.find((format) => format.id === id);
}

const SLOT_DEFAULTS: Record<SlotId, Pick<SceneElement, "kind" | "name" | "text">> = {
  showtell: { kind: "showtell", name: "Show & Tell logo", text: "" },
  eyebrow: { kind: "text", name: "Organizer", text: "Design Competency Center" },
  title: { kind: "text", name: "Title", text: "When the Prototype\nIs the Product" },
  meta: {
    kind: "text",
    name: "Event details",
    text: "Design Show & Tell #15\nUpcoming Event | January 21",
  },
  photo: { kind: "photo", name: "Speaker photo", text: "" },
  speaker: { kind: "text", name: "Speaker name", text: "Speaker Name" },
  role: { kind: "text", name: "Speaker role", text: "Lead Designer\nSpeaker" },
  epam: { kind: "epam", name: "EPAM logo", text: "" },
};

const SLOT_ORDER: readonly SlotId[] = [
  "title",
  "meta",
  "speaker",
  "role",
  "eyebrow",
  "photo",
  "showtell",
  "epam",
];

/** Parks the EPAM logo bottom-right in formats that do not place it. */
function epamSlot(format: Format): Slot {
  const w = Math.round(Math.min(format.width, format.height * 2) * 0.11);
  const margin = Math.round(Math.min(format.width, format.height) * 0.075);
  const h = w / (LOGO_ASPECT.epam ?? 1);
  return { x: format.width - margin - w, y: Math.round(format.height - margin - h), w };
}

function slotGeometry(kind: SceneElement["kind"], slot: Slot) {
  const aspect = LOGO_ASPECT[kind];
  return { x: slot.x, y: slot.y, w: slot.w, h: aspect ? slot.w / aspect : (slot.h ?? 100) };
}

function slotTypography(slot: Slot) {
  return {
    size: slot.size ?? 32,
    weight: slot.weight ?? 400,
    lineHeight: slot.lineHeight ?? 1.4,
    align: slot.align ?? ("left" as const),
    valign: slot.valign ?? ("top" as const),
  };
}

export function createFormatElements(format: Format): SceneElement[] {
  return SLOT_ORDER.map((id) => {
    const slot = format.slots[id];
    const defaults = SLOT_DEFAULTS[id];
    const placed = slot ?? epamSlot(format);
    return createElement({
      id,
      ...defaults,
      visible: slot !== undefined,
      ...slotGeometry(defaults.kind, placed),
      ...slotTypography(placed),
    });
  });
}

export type FitText = (element: SceneElement) => number;

/**
 * Moves existing layers onto another format. Content and weight stay as the user
 * left them; boxes and sizes come from the new format. Extra layers are scaled.
 */
export function relayoutElements(
  elements: readonly SceneElement[],
  from: { width: number; height: number; format?: Format },
  to: Format,
  fitText: FitText,
): SceneElement[] {
  // By area, so switching there and back restores the original size.
  const ratio = Math.sqrt((to.width * to.height) / (from.width * from.height));
  return elements.map((element) => {
    const id = element.id as SlotId;
    const slot = to.slots[id];
    const previousSlot = from.format?.slots[id];
    if (slot) {
      const hiddenByUser = previousSlot !== undefined && !element.visible;
      const next: SceneElement = {
        ...element,
        visible: !hiddenByUser,
        ...slotGeometry(element.kind, slot),
        ...slotTypography(slot),
        weight:
          previousSlot && element.weight !== (previousSlot.weight ?? 400)
            ? element.weight
            : (slot.weight ?? 400),
      };
      return next.kind === "text" ? { ...next, size: fitText(next) } : next;
    }
    if (id === "epam") {
      return { ...element, ...slotGeometry("epam", epamSlot(to)) };
    }
    const scaled: SceneElement = {
      ...element,
      // A standard layer this format has no place for is hidden, not deleted.
      visible: previousSlot ? false : element.visible,
      w: element.w * ratio,
      h: element.h * ratio,
      size: Math.max(8, Math.round(element.size * ratio)),
      x: (element.x + element.w / 2) * (to.width / from.width) - (element.w * ratio) / 2,
      y: (element.y + element.h / 2) * (to.height / from.height) - (element.h * ratio) / 2,
    };
    return scaled;
  });
}
