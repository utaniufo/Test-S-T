export type CrackPattern = "shards" | "impact" | "rings" | "reeded";
export type MotionStyle = "none" | "sway" | "wave" | "break";
export type ArtSource = "logo" | "show" | "tell" | "ampersand";
/** Pulse personality: the shape of the wave front along the radius. */
export type PulseStyle = "smooth" | "dynamic" | "brisk" | "steps";
/** Most rings the shader walks at once. */
export const MAX_PULSE_RINGS = 8;

/** Most text and logo boxes the shader can keep clear at once. */
export const MAX_QUIET = 16;

export type Rect = { x: number; y: number; w: number; h: number };

/** Everything the glass renderer needs, in artboard pixels and 0..1 amounts. */
export type GlassParams = {
  width: number;
  height: number;
  background: string;

  coverage: "full" | "area";
  region: Rect;
  shape: "rect" | "ellipse";
  edge: "shards" | "soft" | "clean";
  softness: number;

  artSource: ArtSource;
  artFill: "solid" | "outline";
  artColor: string;
  artOpacity: number;
  artScale: number;
  artX: number;
  artY: number;
  artRotation: number;
  artScatter: number;
  strokeWidth: number;
  /** Boxes (pictures) around which the lettering pattern fades. */
  quiet: readonly Rect[];
  quietAmount: number;

  crack: CrackPattern;
  seed: number;
  pieces: number;
  curve: number;
  impactX: number;
  impactY: number;
  angle: number;
  refraction: number;
  bevel: number;
  misalign: number;
  dispersion: number;
  gap: number;
  frost: number;
  shine: number;
  lightAngle: number;

  motion: MotionStyle;
  motionAmount: number;
  motionCycles: number;
  drift: number;
  sweep: boolean;

  /** Pulse wave from the heart of the effect: glass rings like sound waves. */
  pulseStyle: PulseStyle;
  /** Radius of the wave pattern inside a ring, as a share of the reference length. */
  pulseSize: number;
  /** How many rings travel at once. */
  pulseRings: number;
  /** Overall strength of the pulse: refraction, gap and rim glow. */
  pulseAmount: number;
  /** How many pulses happen per loop. */
  pulseSpeed: number;
  /** How sharp the wave front is. */
  pulseWidth: number;
  /** Brightness of the wave rim. */
  pulseShine: number;
  /** Heart of the pulse in artboard pixels. */
  pulseCenterX: number;
  pulseCenterY: number;
};
