import { THEMES } from "./brand";
import { AREA_DEFAULTS, DEFAULT_FORMAT_ID } from "./formats";
import { DEFAULT_PADDING } from "./layout";
import type { GlassParams } from "./glass/params";

/** Default value of every setting that belongs to a design (and to a template). */
export const DESIGN_DEFAULTS = {
  "format.id": DEFAULT_FORMAT_ID as string,
  "layout.elements": [] as unknown,

  "layout.padding": DEFAULT_PADDING as unknown,

  "style.theme": "yellow" as string,
  "export.includeBackground": true,
  "appearance.background": THEMES.yellow.background,
  "style.ink": THEMES.yellow.ink,

  "art.fill": "outline" as string,
  "art.color": THEMES.yellow.pattern.outline,
  "art.source": "logo" as string,
  "art.scale": 100,
  "art.position": { x: 0, y: 0 } as { x: number; y: number },
  "art.rotation": 0,
  "art.scatter": 0,
  "art.stroke": 7,
  "art.opacity": 95,
  "art.quiet": 85,

  "glass.crack": "shards" as string,
  "glass.seed": 26,
  "glass.pieces": 16,
  "glass.curve": 45,
  "glass.impact": { x: 0, y: 0 } as { x: number; y: number },
  "glass.angle": 0,
  "glass.refraction": 45,
  "glass.misalign": 40,
  "glass.bevel": 35,
  "glass.dispersion": 45,
  "glass.gap": 0,
  "glass.frost": 0,
  "glass.shine": 60,
  "glass.light": -50,

  "area.coverage": "full" as string,
  "area.shape": "rect" as string,
  "area.edge": "shards" as string,
  "area.x": AREA_DEFAULTS.x,
  "area.y": AREA_DEFAULTS.y,
  "area.w": AREA_DEFAULTS.w,
  "area.h": AREA_DEFAULTS.h,
  "area.softness": 40,

  "pulse.style": "smooth" as string,
  "pulse.size": 60,
  "pulse.rings": 4,
  "pulse.amount": 55,
  "pulse.speed": 2,
  "pulse.width": 30,
  "pulse.shine": 60,
  "pulse.center": { x: 0, y: 0 } as { x: number; y: number },

  "motion.style": "sway" as string,
  "motion.amount": 45,
  "motion.cycles": 1,
  "motion.drift": 20,
  "motion.sweep": true,
};

export type DesignTarget = keyof typeof DESIGN_DEFAULTS;
export type DesignValues = Record<string, unknown>;
export const DESIGN_TARGETS = Object.keys(DESIGN_DEFAULTS) as DesignTarget[];

export function readNumber(values: DesignValues, target: DesignTarget): number {
  const value = values[target];
  return typeof value === "number" && Number.isFinite(value)
    ? value
    : (DESIGN_DEFAULTS[target] as number);
}

export function readText(values: DesignValues, target: DesignTarget): string {
  const value = values[target];
  return typeof value === "string" ? value : (DESIGN_DEFAULTS[target] as string);
}

function readVector(values: DesignValues, target: DesignTarget): { x: number; y: number } {
  const value = values[target] as { x?: unknown; y?: unknown } | undefined;
  return { x: Number(value?.x ?? 0) || 0, y: Number(value?.y ?? 0) || 0 };
}

const RADIANS = Math.PI / 180;

export function readGlassParams(
  values: DesignValues,
  size: { width: number; height: number },
): GlassParams {
  const number = (target: DesignTarget) => readNumber(values, target);
  const percent = (target: DesignTarget) => readNumber(values, target) / 100;
  const text = (target: DesignTarget) => readText(values, target);
  const full = text("area.coverage") !== "area";
  const position = readVector(values, "art.position");
  const impact = readVector(values, "glass.impact");
  const pulse = readVector(values, "pulse.center");
  const region = full
    ? { x: 0, y: 0, w: size.width, h: size.height }
    : {
        x: percent("area.x") * size.width,
        y: percent("area.y") * size.height,
        w: Math.max(16, percent("area.w") * size.width),
        h: Math.max(16, percent("area.h") * size.height),
      };
  return {
    width: size.width,
    height: size.height,
    background: text("appearance.background"),
    coverage: full ? "full" : "area",
    region,
    shape: text("area.shape") as GlassParams["shape"],
    edge: text("area.edge") as GlassParams["edge"],
    softness: percent("area.softness"),
    artSource: text("art.source") as GlassParams["artSource"],
    artFill: text("art.fill") as GlassParams["artFill"],
    artColor: text("art.color"),
    artOpacity: percent("art.opacity"),
    artScale: percent("art.scale"),
    artX: 0.5 + position.x / 2,
    artY: 0.5 + position.y / 2,
    artRotation: number("art.rotation") * RADIANS,
    artScatter: percent("art.scatter"),
    strokeWidth: number("art.stroke"),
    // The lettering pattern no longer keeps clear of picture layers: pictures
    // are drawn above the glass, so there is nothing behind them to fade.
    quiet: [],
    quietAmount: percent("art.quiet"),
    crack: text("glass.crack") as GlassParams["crack"],
    seed: number("glass.seed"),
    pieces: number("glass.pieces"),
    curve: percent("glass.curve"),
    impactX: 0.5 + impact.x / 2,
    impactY: 0.5 + impact.y / 2,
    angle: number("glass.angle") * RADIANS,
    refraction: percent("glass.refraction"),
    misalign: percent("glass.misalign"),
    bevel: percent("glass.bevel"),
    dispersion: percent("glass.dispersion"),
    gap: percent("glass.gap"),
    frost: percent("glass.frost"),
    shine: percent("glass.shine"),
    lightAngle: number("glass.light") * RADIANS,
    motion: text("motion.style") as GlassParams["motion"],
    motionAmount: percent("motion.amount"),
    motionCycles: number("motion.cycles"),
    drift: percent("motion.drift"),
    sweep: values["motion.sweep"] !== false,
    pulseStyle: text("pulse.style") as GlassParams["pulseStyle"],
    pulseSize: percent("pulse.size"),
    pulseRings: number("pulse.rings"),
    pulseAmount: percent("pulse.amount"),
    pulseSpeed: number("pulse.speed"),
    pulseWidth: percent("pulse.width"),
    pulseShine: percent("pulse.shine"),
    // Heart of the pulse: the centre of the glass region, nudged by the offset.
    pulseCenterX: region.x + region.w * (0.5 + pulse.x / 2),
    pulseCenterY: region.y + region.h * (0.5 + pulse.y / 2),
  };
}
