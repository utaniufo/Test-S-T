import type { SceneElement } from "../elements";
import { getImage } from "../images/image-store";

/** Draws every visible picture layer in artboard coordinates. Shared by preview and export. */
export function drawElements(context: CanvasRenderingContext2D, elements: readonly SceneElement[]): void {
  for (const element of elements) {
    if (!element.visible) continue;
    const image = getImage(element.image);
    if (!image) continue;
    context.save();
    context.imageSmoothingQuality = "high";
    context.drawImage(image, element.x, element.y, element.w, element.h);
    context.restore();
  }
}
