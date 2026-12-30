import { FONT_FAMILY } from "../brand";
import { getTracking, getTrackingShift, type SceneElement } from "../elements";
import type { Rect } from "../glass/params";
import { getImage } from "../images/image-store";
import type { TextMeasure } from "../layout";
import { drawMark, EPAM_MARK, SHOW_TELL_MARK } from "../glass/art";


const fontOf = (weight: number, size: number) => `${weight} ${size}px "${FONT_FAMILY}", monospace`;

function setFont(context: CanvasRenderingContext2D, element: SceneElement, size = element.size): void {
  context.font = fontOf(element.weight, size);
  context.letterSpacing = `${getTracking(element, size)}px`;
}

let measureContext: CanvasRenderingContext2D | null = null;
function getMeasureContext(): CanvasRenderingContext2D {
  measureContext ??= document.createElement("canvas").getContext("2d")!;
  return measureContext;
}

/** Same rules as `white-space: pre-wrap; overflow-wrap: anywhere` in the inline editor. */
export function wrapText(
  context: CanvasRenderingContext2D,
  text: string,
  width: number,
): string[] {
  const lines: string[] = [];
  const fits = (value: string) => context.measureText(value).width <= width + 0.5;
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const token of paragraph.split(/(\s+)/)) {
      if (fits((line + token).trimEnd())) {
        line += token;
        continue;
      }
      if (line.trim()) {
        lines.push(line.trimEnd());
        line = token.trimStart();
      } else {
        line += token;
      }
      while (line.length > 1 && !fits(line)) {
        let end = line.length - 1;
        while (end > 1 && !fits(line.slice(0, end))) end -= 1;
        lines.push(line.slice(0, end));
        line = line.slice(end);
      }
    }
    lines.push(line.trimEnd());
  }
  return lines;
}

/** Largest size, up to the requested one, at which the text fits its box unbroken. */
export function fitTextSize(element: SceneElement): number {
  const context = getMeasureContext();
  let size = element.size;
  while (size > 10) {
    setFont(context, element, size);
    const lines = wrapText(context, element.text, element.w);
    const longestWord = element.text
      .split(/\s+/)
      .reduce((max, word) => Math.max(max, context.measureText(word).width), 0);
    if (lines.length * size * element.lineHeight <= element.h + 2 && longestWord <= element.w) break;
    size -= size > 40 ? 2 : 1;
  }
  return size;
}

export function getTextTop(element: SceneElement, contentHeight: number): number {
  const space = element.h - contentHeight;
  return element.valign === "bottom" ? space : element.valign === "middle" ? space / 2 : 0;
}

function getTextHeight(element: SceneElement): number {
  const context = getMeasureContext();
  setFont(context, element);
  return wrapText(context, element.text, element.w).length * element.size * element.lineHeight;
}

export const textMeasure: TextMeasure = { height: getTextHeight, fit: fitTextSize };

/** Tight boxes around text as it wraps, logos and added images. */
export function getInkBoxes(elements: readonly SceneElement[]): Rect[] {
  const context = getMeasureContext();
  return elements.flatMap((element) => {
    if (!element.visible || element.kind === "photo") return [];
    if (element.kind !== "text") return [{ x: element.x, y: element.y, w: element.w, h: element.h }];
    if (!element.text.trim()) return [];
    setFont(context, element);
    const lines = wrapText(context, element.text, element.w);
    const w = Math.max(...lines.map((line) => context.measureText(line).width)) - getTracking(element);
    const h = lines.length * element.size * element.lineHeight;
    const space = element.w - w;
    const left = element.align === "right" ? space : element.align === "center" ? space / 2 : 0;
    return [{ x: element.x + left, y: element.y + getTextTop(element, h), w, h }];
  });
}

function drawText(context: CanvasRenderingContext2D, element: SceneElement, ink: string): void {
  setFont(context, element);
  context.fillStyle = ink;
  context.textBaseline = "alphabetic";
  context.textAlign = element.align;
  const lines = wrapText(context, element.text, element.w);
  const lineBox = element.size * element.lineHeight;
  const metrics = context.measureText("Hg");
  const ascent = metrics.fontBoundingBoxAscent;
  const baseline = (lineBox - ascent - metrics.fontBoundingBoxDescent) / 2 + ascent;
  const anchor =
    element.align === "left"
      ? element.x
      : element.align === "right"
        ? element.x + element.w
        : element.x + element.w / 2;
  const x = anchor + getTrackingShift(element);
  const top = element.y + getTextTop(element, lines.length * lineBox);
  lines.forEach((line, index) => context.fillText(line, x, top + index * lineBox + baseline));
}

function drawPhoto(
  context: CanvasRenderingContext2D,
  element: SceneElement,
  photo: HTMLImageElement,
): void {
  const { naturalWidth, naturalHeight } = photo;
  if (!naturalWidth || !naturalHeight) return;
  const scale = Math.max(element.w / naturalWidth, element.h / naturalHeight) * element.zoom;
  const width = element.w / scale;
  const height = element.h / scale;
  context.imageSmoothingQuality = "high";
  context.drawImage(
    photo,
    (naturalWidth - width) * element.focusX,
    (naturalHeight - height) * element.focusY,
    width,
    height,
    element.x,
    element.y,
    element.w,
    element.h,
  );
}

/** Draws every visible layer in artboard coordinates. Shared by preview and export. */
export function drawElements(
  context: CanvasRenderingContext2D,
  elements: readonly SceneElement[],
  options: { ink: string; skipId?: string | null },
): void {
  for (const element of elements) {
    if (!element.visible || element.id === options.skipId) continue;
    context.save();
    if (element.kind === "text") drawText(context, element, options.ink);
    else if (element.kind === "photo") {
      const photo = getImage(element.image);
      if (photo) drawPhoto(context, element, photo);
    } else if (element.kind === "image") {
      const image = getImage(element.image);
      context.imageSmoothingQuality = "high";
      if (image) context.drawImage(image, element.x, element.y, element.w, element.h);
    } else {
      drawMark(
        context,
        element.kind === "epam" ? EPAM_MARK : SHOW_TELL_MARK,
        element,
        options.ink,
      );
    }
    context.restore();
  }
}

/** Loads the font subsets the current text needs (Latin, Cyrillic, ...). */
export async function loadFonts(elements: readonly SceneElement[]): Promise<void> {
  const text = `Aa0${elements.map((element) => element.text).join("")}`;
  await document.fonts.load(fontOf(400, 40), text);
}
