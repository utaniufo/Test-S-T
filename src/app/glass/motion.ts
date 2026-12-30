import type { Piece } from "./fracture";
import type { GlassParams } from "./params";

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
      case "pulse": {
        // A shock wave leaves the point of impact and fades before the loop ends.
        const local = (progress * cycles) % 1;
        const distance = Math.hypot(piece.cx - origin.x, piece.cy - origin.y) / unit;
        const front = Math.exp(-(((distance - local * 1.7 + 0.12) / 0.14) ** 2));
        const fade = Math.sin(Math.PI * Math.min(1, local * 1.04)) ** 0.5 || 0;
        const angle = Math.atan2(piece.cy - origin.y, piece.cx - origin.x);
        tiltX += Math.cos(angle) * front * fade * amount * 1.6;
        tiltY += Math.sin(angle) * front * fade * amount * 1.6;
        gap = front * fade * amount * unit * 0.004;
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
