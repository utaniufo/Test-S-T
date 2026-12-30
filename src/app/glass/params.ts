export type CrackPattern = "shards" | "impact" | "rings" | "reeded";
export type MotionStyle = "none" | "sway" | "wave" | "break" | "pulse";
export type ArtSource = "logo" | "show" | "tell" | "ampersand";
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
  /** Boxes (text, logos) around which the lettering fades by `quietAmount`. */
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
};
