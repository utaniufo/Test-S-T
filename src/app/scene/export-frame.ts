import type { ToolcraftProductExportFrameContext } from "@/toolcraft/runtime";
import { readElements } from "../elements";
import { createGlassEngine, type GlassEngine } from "../glass/engine";
import { readGlassParams, type DesignValues } from "../settings";
import { loadImages } from "../images/image-store";
import { drawElements } from "./draw-elements";

/** One extra engine, shared by export and template thumbnails, created on demand. */
let engine: GlassEngine | null = null;

export async function renderDesign({
  context,
  frame,
  pixelRatio,
  progress,
  values,
}: {
  context: CanvasRenderingContext2D;
  frame: { x: number; y: number; width: number; height: number };
  pixelRatio: number;
  progress: number;
  values: DesignValues;
}): Promise<void> {
  const elements = readElements(values["layout.elements"]);
  await loadImages(elements);
  engine ??= createGlassEngine();
  // Beyond this size the glass is upscaled; pictures are always drawn at full size.
  const ratio = Math.min(pixelRatio, 8192 / Math.max(frame.width, frame.height));
  const boxes = elements
    .filter((element) => element.visible && element.image)
    .map(({ x, y, w, h }) => ({ x, y, w, h }));
  engine.render(
    readGlassParams(values, frame, boxes),
    progress,
    Math.max(1, Math.round(frame.width * ratio)),
    Math.max(1, Math.round(frame.height * ratio)),
  );
  context.save();
  context.imageSmoothingQuality = "high";
  context.drawImage(engine.canvas, frame.x, frame.y, frame.width, frame.height);
  context.beginPath();
  context.rect(frame.x, frame.y, frame.width, frame.height);
  context.clip();
  context.translate(frame.x, frame.y);
  drawElements(context, elements);
  context.restore();
}

export async function exportFrame(request: ToolcraftProductExportFrameContext): Promise<void> {
  request.signal.throwIfAborted();
  await renderDesign({
    context: request.context,
    frame: request.frame,
    pixelRatio: request.pixelRatio,
    progress: request.timelineProgress,
    values: request.state.values as DesignValues,
  });
}
