import {
  defineToolcraft,
  imageExportModule,
  timelineModule,
  videoExportModule,
} from "@/toolcraft/runtime";

import appDefaults from "./app-defaults.json" with { type: "json" };
import { appIdentity } from "./app-identity";
import {
  FILL_PICKER,
  FORMAT_PICKER,
  LAYERS_EDITOR,
  PADDING_EDITOR,
  TEMPLATE_GALLERY,
  THEME_PICKER,
} from "./controls/types";
import { DEFAULT_FORMAT_ID, getFormat } from "./formats";
import { DESIGN_DEFAULTS, type DesignTarget } from "./settings";

const always = { mode: "always" } as const;
const when = (target: DesignTarget, ...values: string[]) =>
  ({ mode: "conditional", all: [{ target, oneOf: values }] }) as const;

type NumericTarget = {
  [K in DesignTarget]: (typeof DESIGN_DEFAULTS)[K] extends number ? K : never;
}[DesignTarget];

/** Percent slider bound to a design setting; most effect amounts work this way. */
function slider(
  target: NumericTarget,
  label: string,
  options: {
    min?: number;
    max?: number;
    step?: number;
    unit?: string;
    description?: string;
    applicability?: typeof always | ReturnType<typeof when>;
  } = {},
) {
  return {
    type: "slider" as const,
    target,
    label,
    min: options.min ?? 0,
    max: options.max ?? 100,
    step: options.step ?? 1,
    unit: options.unit ?? "%",
    defaultValue: DESIGN_DEFAULTS[target],
    applicability: options.applicability ?? always,
    ...(options.description ? { description: options.description } : {}),
  };
}

const format = getFormat(DEFAULT_FORMAT_ID)!;
const inArea = when("area.coverage", "area");
const moving = when("motion.style", "sway", "wave", "break");

export const appSchema = defineToolcraft({
  defaults: appDefaults,
  base: {
    identity: appIdentity,
    canvas: {
      enabled: true,
      draggable: true,
      upload: false,
      size: { width: format.width, height: format.height, unit: "px" },
      sizing: { mode: "editable-output" },
      renderScale: true,
    },
    panels: {
      controls: {
        title: "Show & Tell",
        sections: [
          {
            id: "templates",
            title: "Templates",
            controls: {
              gallery: {
                type: TEMPLATE_GALLERY,
                target: "templates.gallery",
                label: false,
                defaultValue: null,
                applicability: always,
              },
            },
          },
          {
            id: "format",
            title: "Format",
            controls: {
              format: {
                type: FORMAT_PICKER,
                target: "format.id",
                label: false,
                defaultValue: DESIGN_DEFAULTS["format.id"],
                applicability: always,
              },
            },
          },
          {
            id: "colors",
            title: "Colors",
            controls: {
              theme: {
                type: THEME_PICKER,
                target: "style.theme",
                label: false,
                defaultValue: DESIGN_DEFAULTS["style.theme"],
                applicability: always,
              },
              ink: {
                type: "color",
                target: "style.ink",
                label: "Picture tint",
                defaultValue: DESIGN_DEFAULTS["style.ink"],
                applicability: always,
              },
              pattern: {
                type: "color",
                target: "art.color",
                label: "Pattern",
                defaultValue: DESIGN_DEFAULTS["art.color"],
                applicability: always,
              },
            },
          },
          {
            // The runtime looks for a section with exactly this title and moves
            // its two controls into Settings.
            id: "background",
            title: "Background",
            controls: {
              include: {
                type: "switch",
                target: "export.includeBackground",
                label: "Background",
                defaultValue: true,
                applicability: always,
              },
              color: {
                type: "color",
                target: "appearance.background",
                label: "Background color",
                defaultValue: DESIGN_DEFAULTS["appearance.background"],
                applicability: {
                  mode: "conditional",
                  all: [{ target: "export.includeBackground", equals: true }],
                },
              },
            },
          },
          {
            id: "padding",
            title: "Padding",
            controls: {
              padding: {
                type: PADDING_EDITOR,
                target: "layout.padding",
                label: false,
                defaultValue: DESIGN_DEFAULTS["layout.padding"],
                applicability: always,
              },
            },
          },
          {
            id: "layers",
            title: "Layers",
            controls: {
              layers: {
                type: LAYERS_EDITOR,
                target: "layout.elements",
                label: false,
                defaultValue: DESIGN_DEFAULTS["layout.elements"],
                applicability: always,
              },
            },
          },
          {
            id: "pattern",
            title: "Pattern",
            controls: {
              generate: {
                type: "actions",
                target: "pattern.actions",
                label: false,
                defaultValue: null,
                actions: [
                  { value: "randomize", label: "Randomize", icon: "shuffle", variant: "default" },
                  { value: "new-cracks", label: "New cracks", icon: "wand-sparkles", variant: "secondary" },
                ],
                applicability: always,
              },
              fill: {
                type: FILL_PICKER,
                target: "art.fill",
                label: false,
                defaultValue: DESIGN_DEFAULTS["art.fill"],
                applicability: always,
              },
              source: {
                type: "select",
                target: "art.source",
                label: "Lettering pattern",
                options: [
                  { value: "logo", label: "Show & Tell" },
                  { value: "show", label: "Show" },
                  { value: "tell", label: "Tell" },
                  { value: "ampersand", label: "&" },
                ],
                defaultValue: DESIGN_DEFAULTS["art.source"],
                applicability: always,
              },
              scale: slider("art.scale", "Scale", { min: 20, max: 250 }),
              position: {
                type: "vector",
                target: "art.position",
                label: "Lettering position",
                coordinateMode: "screen",
                defaultValue: DESIGN_DEFAULTS["art.position"],
                applicability: always,
              },
              rotation: slider("art.rotation", "Rotation", { min: -180, max: 180, unit: "°" }),
              scatter: slider("art.scatter", "Scatter letters"),
              stroke: slider("art.stroke", "Line width", {
                min: 1,
                max: 30,
                step: 0.5,
                unit: "px",
                applicability: when("art.fill", "outline"),
              }),
              opacity: slider("art.opacity", "Opacity"),
              quiet: slider("art.quiet", "Clear behind pictures", {
                description: "Fades the lettering around pictures so they stay readable.",
              }),
            },
          },
          {
            id: "glass",
            title: "Glass",
            controls: {
              crack: {
                type: "select",
                target: "glass.crack",
                label: "Break type",
                options: [
                  { value: "shards", label: "Shards" },
                  { value: "impact", label: "Impact" },
                  { value: "rings", label: "Rings" },
                  { value: "reeded", label: "Reeded strips" },
                ],
                defaultValue: DESIGN_DEFAULTS["glass.crack"],
                applicability: always,
              },
              seed: slider("glass.seed", "Seed", { min: 1, max: 999, unit: "" }),
              pieces: slider("glass.pieces", "Pieces", { min: 2, max: 90, unit: "", step: 1 }),
              curve: slider("glass.curve", "Crack curve"),
              impact: {
                type: "vector",
                target: "glass.impact",
                label: "Center point",
                description: "Where rings start, impacts hit and moving pieces fly out from.",
                coordinateMode: "screen",
                defaultValue: DESIGN_DEFAULTS["glass.impact"],
                applicability: when("glass.crack", "impact", "rings"),
              },
              angle: slider("glass.angle", "Strip angle", {
                min: -90,
                max: 90,
                unit: "°",
                applicability: when("glass.crack", "reeded"),
              }),
              refraction: slider("glass.refraction", "Refraction", {
                description: "How strongly the glass bends the lettering behind it.",
              }),
              misalign: slider("glass.misalign", "Misalignment", {
                description: "How far the pieces are tilted against each other.",
              }),
              bevel: slider("glass.bevel", "Edge thickness"),
              dispersion: slider("glass.dispersion", "Color fringe"),
              gap: slider("glass.gap", "Gap"),
              frost: slider("glass.frost", "Frost"),
              shine: slider("glass.shine", "Shine"),
              light: slider("glass.light", "Light angle", { min: -180, max: 180, unit: "°" }),
            },
          },
          {
            id: "pulse",
            title: "Pulse",
            controls: {
              style: {
                type: "select",
                target: "pulse.style",
                label: "Pulse style",
                description:
                  "Glass rings radiate from the centre like sound waves. Smooth pulses breathe softly; dynamic ones hit hard and fast.",
                options: [
                  { value: "smooth", label: "Smooth" },
                  { value: "dynamic", label: "Dynamic" },
                  { value: "brisk", label: "Brisk" },
                  { value: "steps", label: "Stepped" },
                ],
                defaultValue: DESIGN_DEFAULTS["pulse.style"],
                applicability: always,
              },
              size: slider("pulse.size", "Ring thickness", {
                min: 20,
                max: 220,
                description: "How wide each wave ring is.",
              }),
              rings: {
                ...slider("pulse.rings", "Rings", {
                  min: 1,
                  max: 8,
                  step: 1,
                  unit: "",
                  description: "How many rings travel out from the centre at once.",
                }),
                variant: "discrete",
              },
              amount: slider("pulse.amount", "Pulse strength", {
                description: "How strongly the waves bend, split and light the glass.",
              }),
              speed: {
                ...slider("pulse.speed", "Pulses per loop", {
                  min: 1,
                  max: 6,
                  step: 1,
                  unit: "",
                  description: "How often a new pulse leaves the centre during one loop.",
                }),
                variant: "discrete",
              },
              width: slider("pulse.width", "Wave sharpness", {
                description: "Soft wash or crisp, clearly outlined rings.",
              }),
              shine: slider("pulse.shine", "Rim glow", {
                description: "How bright the wave fronts catch the light.",
              }),
              center: {
                type: "vector",
                target: "pulse.center",
                label: "Pulse center",
                description: "Where the sound waves start. Leave at 0, 0 for the centre of the artboard.",
                coordinateMode: "screen",
                defaultValue: DESIGN_DEFAULTS["pulse.center"],
                applicability: always,
              },
            },
          },
          {
            id: "area",
            title: "Glass area",
            controls: {
              coverage: {
                type: "segmented",
                target: "area.coverage",
                label: "Covers",
                options: [
                  { value: "full", label: "Full" },
                  { value: "area", label: "Area" },
                ],
                defaultValue: DESIGN_DEFAULTS["area.coverage"],
                applicability: always,
              },
              shape: {
                type: "segmented",
                target: "area.shape",
                label: "Shape",
                options: [
                  { value: "rect", label: "Rectangle" },
                  { value: "ellipse", label: "Ellipse" },
                ],
                defaultValue: DESIGN_DEFAULTS["area.shape"],
                applicability: inArea,
              },
              edge: {
                type: "segmented",
                target: "area.edge",
                label: "Outline",
                options: [
                  { value: "shards", label: "Broken" },
                  { value: "soft", label: "Fade" },
                  { value: "clean", label: "Clean" },
                ],
                defaultValue: DESIGN_DEFAULTS["area.edge"],
                applicability: inArea,
              },
              softness: slider("area.softness", "Fade width", {
                applicability: {
                  mode: "conditional",
                  all: [
                    { target: "area.coverage", oneOf: ["area"] },
                    { target: "area.edge", oneOf: ["soft"] },
                  ],
                } as never,
              }),
              x: slider("area.x", "X", { min: -50, max: 100, step: 0.1, applicability: inArea }),
              y: slider("area.y", "Y", { min: -50, max: 100, step: 0.1, applicability: inArea }),
              w: slider("area.w", "Width", { min: 5, max: 200, step: 0.1, applicability: inArea }),
              h: slider("area.h", "Height", { min: 5, max: 200, step: 0.1, applicability: inArea }),
            },
          },
          {
            id: "motion",
            title: "Motion",
            controls: {
              style: {
                type: "select",
                target: "motion.style",
                label: "Movement",
                description: "Press Play in the timeline to preview. Every movement loops seamlessly.",
                options: [
                  { value: "none", label: "Still" },
                  { value: "sway", label: "Sway" },
                  { value: "wave", label: "Wave" },
                  { value: "break", label: "Break and rejoin" },
                ],
                defaultValue: DESIGN_DEFAULTS["motion.style"],
                applicability: always,
              },
              amount: slider("motion.amount", "Strength", { applicability: moving }),
              cycles: {
                ...slider("motion.cycles", "Repeats per loop", { min: 1, max: 6, unit: "", applicability: moving }),
                variant: "discrete",
              },
              drift: slider("motion.drift", "Lettering drift", { applicability: moving }),
              sweep: {
                type: "switch",
                target: "motion.sweep",
                label: "Light sweep",
                defaultValue: DESIGN_DEFAULTS["motion.sweep"],
                applicability: moving,
              },
            },
          },
        ],
      },
    },
    toolbar: { history: true, radar: true, zoom: true, theme: true },
  },
  modules: [
    timelineModule({ mode: "playback", defaultDurationSeconds: 6 }),
    imageExportModule(),
    videoExportModule(),
  ],
});
