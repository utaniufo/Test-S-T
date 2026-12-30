import { createElement, type SceneElement } from "./elements";
import { uploadImage, type UploadedImage } from "./images/image-store";
import { getFormat } from "./formats";
import { constrain, type Bounds } from "./layout";
import { textMeasure } from "./scene/draw-elements";

type Point = { x: number; y: number };

const GRID = 16;

/** Puts a new layer where it covers the least of what is there, as central as possible. */
function place(element: SceneElement, elements: readonly SceneElement[], bounds: Bounds, at?: Point): SceneElement {
  const put = (x: number, y: number) =>
    constrain({ ...element, x: Math.round(x), y: Math.round(y) }, bounds, textMeasure);
  if (at) return put(at.x - element.w / 2, at.y - element.h / 2);
  const taken = elements.filter((item) => item.visible);
  const { w, h } = put(bounds.left, bounds.top);
  const roomX = bounds.right - bounds.left - w;
  const roomY = bounds.bottom - bounds.top - h;
  let best = { x: bounds.left + roomX / 2, y: bounds.top + roomY / 2 };
  let bestScore = Infinity;
  for (let row = 0; row <= GRID; row += 1) {
    for (let column = 0; column <= GRID; column += 1) {
      const x = bounds.left + (roomX * column) / GRID;
      const y = bounds.top + (roomY * row) / GRID;
      const covered = taken.reduce((sum, item) => {
        const across = Math.min(x + w, item.x + item.w) - Math.max(x, item.x);
        const down = Math.min(y + h, item.y + item.h) - Math.max(y, item.y);
        return sum + Math.max(0, across) * Math.max(0, down);
      }, 0);
      const offCentre = Math.hypot(column / GRID - 0.5, row / GRID - 0.5);
      const score = covered / (w * h) + offCentre * 0.05;
      if (score < bestScore) {
        bestScore = score;
        best = { x, y };
      }
    }
  }
  return put(best.x, best.y);
}

export function createTextLayer(elements: readonly SceneElement[], bounds: Bounds): SceneElement {
  const width = bounds.right - bounds.left;
  const size = Math.max(16, Math.round(Math.min(width, bounds.bottom - bounds.top) * 0.055));
  return place(
    createElement({
      id: crypto.randomUUID(),
      kind: "text",
      name: "Text",
      text: "New text",
      size,
      w: Math.round(width * 0.4),
      h: Math.round(size * 1.3),
    }),
    elements,
    bounds,
  );
}

/** Same size as the format's own speaker photo, so several speakers match. */
export function createPhotoLayer(
  elements: readonly SceneElement[],
  bounds: Bounds,
  formatId: unknown,
): SceneElement {
  const photos = elements.filter((element) => element.kind === "photo");
  const model = photos.find((element) => element.visible) ?? getFormat(formatId)?.slots.photo;
  const side = Math.round(Math.min(bounds.right - bounds.left, bounds.bottom - bounds.top) * 0.28);
  return place(
    createElement({
      id: crypto.randomUUID(),
      kind: "photo",
      name: `Speaker photo ${photos.length + 1}`,
      w: model?.w ?? side,
      h: model?.h ?? side,
    }),
    elements,
    bounds,
  );
}

function createImageLayer(
  upload: UploadedImage,
  name: string,
  elements: readonly SceneElement[],
  bounds: Bounds,
  at?: Point,
): SceneElement {
  const aspect = upload.width / upload.height;
  const w = Math.min(
    (bounds.right - bounds.left) * 0.35,
    (bounds.bottom - bounds.top) * 0.5 * aspect,
    upload.isVector ? Infinity : upload.width,
  );
  return place(
    createElement({
      id: crypto.randomUUID(),
      kind: "image",
      name,
      image: upload.image,
      aspect,
      w: Math.max(4, w),
      h: Math.max(4, w) / aspect,
    }),
    elements,
    bounds,
    at,
  );
}

/**
 * Uploads files and returns them as layers. `getElements` is read after the
 * uploads finish, so edits made meanwhile are kept.
 */
export async function addImageLayers(
  files: readonly File[],
  getElements: () => readonly SceneElement[],
  bounds: Bounds,
  at?: Point,
): Promise<{ elements: SceneElement[]; lastId: string | null; error: string | null }> {
  const results = await Promise.allSettled(files.map(uploadImage));
  const elements = [...getElements()];
  let lastId: string | null = null;
  let error: string | null = null;
  results.forEach((result, index) => {
    if (result.status === "rejected") {
      error ??= result.reason instanceof Error ? result.reason.message : "The image could not be added.";
      return;
    }
    const name = files[index]!.name.replace(/\.[^.]+$/, "").slice(0, 40) || "Image";
    const layer = createImageLayer(result.value, name, elements, bounds, at);
    elements.push(layer);
    lastId = layer.id;
  });
  return { elements, lastId, error };
}
