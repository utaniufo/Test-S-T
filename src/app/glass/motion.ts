import { MAX_PULSE_RINGS, type GlassParams, type PulseStyle } from "./params";
import type { Piece } from "./fracture";

const TAU = Math.PI * 2;

/** Eases in and out with a short rest at both ends. */
function smoother(t: number): number {
  const x = Math.min(1, Math.max(0, t));
  return x * x * x * (x * (x * 6 - 15) + 10);
}

/** How far the pieces have come apart: 0 whole, up to the chosen strength. */
export function getOpening(params: GlassParams, progress: number): number {
  if (params.motion !== "break") return 0;
  const cycles = Math.max(1, Math.round(params.motionCycles));
  return smoother((1 - Math.cos(progress * TAU * cycles)) / 2) * params.motionAmount;
}

/**
 * Writes the per-piece state for one moment of the loop. Everything is periodic
 * in `progress`, so the last frame always meets the first.
 */
export function writePieces(
  target: Float32Array,
  pieces: readonly Piece[],
  origin: { x: number; y: number },
  params: GlassParams,
  progress: number,
  unit: number,
): void {
  const cycles = Math.max(1, Math.round(params.motionCycles));
  const phase = progress * TAU * cycles;
  const amount = params.motionAmount;
  const opened = getOpening(params, progress);
  const strips = params.crack === "reeded" || params.crack === "rings";

  pieces.forEach((piece, index) => {
    const [r0, r1, r2, r3] = piece.random;
    let tiltX = r0 * params.misalign * 0.85;
    let tiltY = r1 * params.misalign * 0.85;
    let turn = strips ? 0 : r2 * params.misalign * 0.075;
    let shiftX = 0;
    let shiftY = 0;
    let gap = 0;

    switch (params.motion) {
      case "sway":
        tiltX += Math.sin(phase + r2 * Math.PI) * amount * 0.7;
        tiltY += Math.cos(phase + r3 * Math.PI) * amount * 0.7;
        if (!strips) turn += Math.sin(phase + r0 * Math.PI) * amount * 0.03;
        break;
      case "wave": {
        const along =
          ((piece.cx - params.region.x) * 0.9 + (piece.cy - params.region.y) * 0.45) / unit;
        const level = Math.sin(phase - along * 4.6);
        tiltX += level * amount * 0.95;
        tiltY += level * amount * 0.5;
        break;
      }
      case "break": {
        const dx = piece.cx - origin.x;
        const dy = piece.cy - origin.y;
        const distance = Math.max(1, Math.hypot(dx, dy));
        const push = opened * unit * (0.09 + 0.12 * Math.abs(r3));
        shiftX = (dx / distance) * push;
        shiftY = (dy / distance) * push;
        tiltX += r2 * opened * 0.9;
        tiltY += r3 * opened * 0.9;
        if (!strips) turn += r0 * opened * 0.3;
        break;
      }
      default:
        break;
    }

    target.set(
      [
        piece.cx, piece.cy, piece.size, piece.inside ? 1 : 0,
        tiltX, tiltY, turn, piece.radius,
        shiftX, shiftY, gap, r3,
      ],
      index * 12,
    );
  });
}

export function getArtShift(params: GlassParams, progress: number, unit: number) {
  const phase = progress * TAU * Math.max(1, Math.round(params.motionCycles));
  const reach = params.motion === "none" ? 0 : params.drift * unit * 0.14;
  return { x: Math.sin(phase) * reach, y: Math.sin(phase * 2) * reach * 0.35 };
}

/** The reflection starts and ends outside the artwork, so the loop has no jump. */
export function getSweep(params: GlassParams, progress: number): number {
  if (params.motion === "none" || !params.sweep) return 99;
  return -2.6 + progress * 5.2;
}

/** Reach of the pulse wave in one loop, in units. */
export const PULSE_REACH = 1.85;
/** Share of a turn a ring spends travelling; the rest is fade-out. */
export const PULSE_TRAVEL = 0.72;
/** A pulse loop contains this many ring turns; makes all three speeds integers. */
export const PULSE_TURNS = 6;

/** Sharpness of one ring, in units: how quickly the wave front falls off. */
export function getPulseWidth(params: GlassParams): number {
  const base = 0.07 + params.pulseWidth * 0.46;
  // Dynamic pulses have a needle-sharp front; smooth ones are broad and soft.
  const shape = { smooth: 1.25, dynamic: 0.72, brisk: 0.9, steps: 0.8 }[params.pulseStyle];
  return base * shape;
}

/**
 * Turns a wave value into displacement. `smooth` is a sine-like wash, `dynamic`
 * a sharp crest, `brisk` a front that snaps out and eases back, `steps` a
 * staircase of glass shelves.
 */
export function shapePulse(style: PulseStyle, value: number): number {
  switch (style) {
    case "dynamic":
      return Math.sign(value) * Math.pow(Math.abs(value), 1.7) * 1.25;
    case "brisk":
      return Math.tanh(value * 2.6) * 1.1;
    case "steps": {
      const levels = 3;
      const stepped = Math.round(value * levels) / levels;
      return 0.6 * stepped + 0.4 * value;
    }
    default:
      return value;
  }
}

/** Size of one pulse ring (its radial thickness) in artboard pixels. */
export function getPulseThickness(params: GlassParams, unit: number): number {
  return Math.max(unit * 0.06, unit * 0.1 + params.pulseSize * unit * 0.9);
}

/** Overall pulse strength, 0..1. */
export function getPulseStrength(params: GlassParams): number {
  return params.pulseAmount;
}

/**
 * The wave rings for one moment of the loop. Four values per ring:
 *   [amplitude, radius (px), thickness (px), phase (radians)]
 * Around the pulse centre the shader draws a ring:
 *   - a gaussian profile `thickness` px wide centred on `radius` (the wave
 *     front), and
 *   - inside the front, a wave pattern whose crests sit on fixed radii from
 *     the centre (they stretch out as the wave travels), with `phase` rocking
 *     them in and out like a breathing membrane.
 * Each ring leaves the centre after the previous one and fades out before
 * the loop wraps, so the loop is seamless and the pulse reads as sound waves
 * travelling outwards through glass.
 */
export function getPulseRings(params: GlassParams, progress: number, unit: number): Float32Array {
  const rings = Math.max(1, Math.min(MAX_PULSE_RINGS, Math.round(params.pulseRings)));
  // Pulses per loop: each ring makes a whole number of turns (6, 3, 2, ..., 1)
  // so the wave phase matches where the loop meets itself.
  const speed = Math.max(1, Math.min(6, Math.round(params.pulseSpeed)));
  const turns = Math.max(1, Math.round(PULSE_TURNS / speed));
  const thickness = getPulseThickness(params, unit);
  const strength = getPulseStrength(params);
  const boost = params.pulseStyle === "dynamic" ? 1.6 : params.pulseStyle === "brisk" ? 1.3 : 1;
  const out = new Float32Array(MAX_PULSE_RINGS * 4);

  for (let i = 0; i < rings; i += 1) {
    const offset = i / rings;
    const local = (progress * turns + offset) % 1;
    // A ring travels for 72% of its turn, then fades at the edge.
    const travel = Math.min(1, local / PULSE_TRAVEL);
    const radius = travel * PULSE_REACH * unit;
    const fadeIn = Math.min(1, travel / 0.07);
    const fadeOut = 1 - Math.pow(Math.max(0, (travel - 0.4) / 0.6), 2.2);
    const amplitude = Math.max(0, fadeIn * fadeOut) * strength * boost;
    // The crest rocks in place; the whole loop is always a whole number of waves.
    const wave = progress * TAU * PULSE_TURNS;
    const phase =
      params.pulseStyle === "smooth"
        ? Math.sin(wave) * Math.PI * 0.55
        : params.pulseStyle === "dynamic"
          ? Math.sin(wave * 2) * Math.PI * 0.85
          : params.pulseStyle === "steps"
            ? 0
            : Math.sin(wave) * Math.PI * 0.35;
    out.set([amplitude, radius, thickness, phase], i * 4);
  }
  return out;
}
