import showTellSource from "../../assets/s-t-logo.svg?raw";
import epamSource from "../../assets/epam.svg?raw";
import { between, createRandom } from "../random";
import type { ArtSource, GlassParams, Rect } from "./params";

type Glyph = { path: Path2D; box: Rect };
export type VectorMark = { width: number; height: number; glyphs: readonly Glyph[] };

/** The two logo files only use absolute commands, so a small reader is enough. */
function pathBox(data: string): Rect {
  let x = 0;
  let y = 0;
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  const add = () => {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  };
  for (const [, command, body] of data.matchAll(/([MLHVCSQTZ])([^MLHVCSQTZ]*)/g)) {
    const numbers = (body!.match(/-?\d*\.?\d+(?:e-?\d+)?/gi) ?? []).map(Number);
    if (command === "H") for (const value of numbers) { x = value; add(); }
    else if (command === "V") for (const value of numbers) { y = value; add(); }
    else for (let index = 0; index + 1 < numbers.length; index += 2) {
      x = numbers[index]!;
      y = numbers[index + 1]!;
      add();
    }
  }
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

function readMark(source: string): VectorMark {
  const viewBox = source.match(/viewBox="([^"]+)"/)?.[1]?.split(/\s+/).map(Number) ?? [0, 0, 1, 1];
  const glyphs = [...source.matchAll(/<path[^>]*\sd="([^"]+)"/g)].map(([, data]) => ({
    path: new Path2D(data!),
    box: pathBox(data!),
  }));
  return { width: viewBox[2]!, height: viewBox[3]!, glyphs };
}

export const SHOW_TELL_MARK = readMark(showTellSource);
export const EPAM_MARK = readMark(epamSource);

export function drawMark(
  context: CanvasRenderingContext2D,
  mark: VectorMark,
  rect: Rect,
  color: string,
): void {
  context.save();
  context.translate(rect.x, rect.y);
  context.scale(rect.w / mark.width, rect.h / mark.height);
  context.fillStyle = color;
  for (const glyph of mark.glyphs) context.fill(glyph.path, "nonzero");
  context.restore();
}

function selectGlyphs(source: ArtSource): readonly Glyph[] {
  const { glyphs, height } = SHOW_TELL_MARK;
  const middle = height * 0.47;
  const isAmpersand = ({ box }: Glyph) => box.x + box.w / 2 < 14 && box.y + box.h / 2 > height * 0.35;
  const isTop = ({ box }: Glyph) => box.y + box.h / 2 < middle;
  switch (source) {
    case "ampersand":
      return glyphs.filter(isAmpersand);
    case "show":
      return glyphs.filter((glyph) => !isAmpersand(glyph) && isTop(glyph));
    case "tell":
      return glyphs.filter((glyph) => !isAmpersand(glyph) && !isTop(glyph));
    default:
      return glyphs;
  }
}

function unionBox(glyphs: readonly Glyph[]): Rect {
  const x = Math.min(...glyphs.map(({ box }) => box.x));
  const y = Math.min(...glyphs.map(({ box }) => box.y));
  return {
    x,
    y,
    w: Math.max(...glyphs.map(({ box }) => box.x + box.w)) - x,
    h: Math.max(...glyphs.map(({ box }) => box.y + box.h)) - y,
  };
}

/** Extra artwork around the artboard, so glass can pull it in from outside. */
export const ART_MARGIN = 0.22;

export function getArtRect(params: Pick<GlassParams, "width" | "height">): Rect {
  const margin = Math.max(params.width, params.height) * ART_MARGIN;
  return {
    x: -margin,
    y: -margin,
    w: params.width + margin * 2,
    h: params.height + margin * 2,
  };
}

/** Draws the lettering behind the glass as a white coverage mask. */
export function drawArt(
  context: CanvasRenderingContext2D,
  params: GlassParams,
  pixelsPerUnit: number,
): void {
  const { canvas } = context;
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.clearRect(0, 0, canvas.width, canvas.height);
  const glyphs = selectGlyphs(params.artSource);
  if (glyphs.length === 0) return;
  const box = unionBox(glyphs);
  const { region } = params;
  const art = getArtRect(params);
  const scale = Math.max(region.w / box.w, region.h / box.h) * params.artScale;
  const random = createRandom(params.seed + 977);

  context.setTransform(pixelsPerUnit, 0, 0, pixelsPerUnit, -art.x * pixelsPerUnit, -art.y * pixelsPerUnit);
  context.translate(region.x + region.w * params.artX, region.y + region.h * params.artY);
  context.rotate(params.artRotation);
  context.scale(scale, scale);
  context.translate(-box.x - box.w / 2, -box.y - box.h / 2);
  context.fillStyle = "#fff";
  context.strokeStyle = "#fff";
  context.lineJoin = "round";
  for (const glyph of glyphs) {
    const centerX = glyph.box.x + glyph.box.w / 2;
    const centerY = glyph.box.y + glyph.box.h / 2;
    const scatter = params.artScatter;
    const shiftX = between(random, -1, 1) * scatter * box.w * 0.22;
    const shiftY = between(random, -1, 1) * scatter * box.h * 0.22;
    const turn = between(random, -1, 1) * scatter * 1.1;
    context.save();
    context.translate(centerX + shiftX, centerY + shiftY);
    context.rotate(turn);
    context.translate(-centerX, -centerY);
    if (params.artFill === "solid") {
      context.fill(glyph.path, "nonzero");
    } else {
      context.lineWidth = params.strokeWidth / scale;
      context.stroke(glyph.path);
    }
    context.restore();
  }
}
