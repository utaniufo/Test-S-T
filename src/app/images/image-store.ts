import * as React from "react";
import type { SceneElement } from "../elements";

const ENDPOINT = "/show-tell-images";
export const IMAGE_ACCEPT = "image/png,image/jpeg,image/svg+xml,image/webp,image/gif,image/avif";

export type UploadedImage = { image: string; width: number; height: number; isVector: boolean };

/** Decoded pictures by file name, shared by the preview, thumbnails and export. */
const ready = new Map<string, HTMLImageElement>();
const pending = new Map<string, Promise<void>>();

export function getImage(name: string): HTMLImageElement | null {
  return ready.get(name) ?? null;
}

async function decode(url: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}

function load(name: string): Promise<void> {
  if (ready.has(name)) return Promise.resolve();
  let task = pending.get(name);
  if (!task) {
    task = decode(`${ENDPOINT}/${name}`).then(
      (image) => void ready.set(name, image),
      () => undefined, // A missing file shows as an empty layer instead of breaking the design.
    ).finally(() => pending.delete(name));
    pending.set(name, task);
  }
  return task;
}

const namesOf = (elements: readonly SceneElement[]) =>
  [...new Set(elements.flatMap((element) => (element.image ? [element.image] : [])))].sort();

export async function loadImages(elements: readonly SceneElement[]): Promise<void> {
  await Promise.all(namesOf(elements).map(load));
}

/** Loads what the elements need; the number changes when there is more to draw. */
export function useImages(elements: readonly SceneElement[]): number {
  const [revision, loaded] = React.useReducer((value: number) => value + 1, 0);
  const key = namesOf(elements).join("|");
  React.useEffect(() => {
    let active = true;
    for (const name of key ? key.split("|") : []) {
      if (!ready.has(name)) void load(name).then(() => active && loaded());
    }
    return () => {
      active = false;
    };
  }, [key]);
  return revision;
}

/**
 * Browsers refuse to export a canvas once an SVG with embedded HTML was drawn on
 * it. Figma adds such blocks for background blur, where they hold nothing visible.
 */
async function cleanSvg(file: File): Promise<File> {
  const document_ = new DOMParser().parseFromString(await file.text(), "image/svg+xml");
  const blocks = [...document_.getElementsByTagNameNS("http://www.w3.org/2000/svg", "foreignObject")];
  if (blocks.some((block) => block.textContent?.trim())) {
    throw new Error(`"${file.name}" contains web page text. Convert its text to outlines and export it again.`);
  }
  if (!blocks.length) return file;
  blocks.forEach((block) => block.remove());
  return new File([new XMLSerializer().serializeToString(document_)], file.name, { type: file.type });
}

export async function uploadImage(source: File): Promise<UploadedImage> {
  const file = source.type === "image/svg+xml" ? await cleanSvg(source) : source;
  const url = URL.createObjectURL(file);
  let width: number;
  let height: number;
  try {
    ({ naturalWidth: width, naturalHeight: height } = await decode(url));
  } catch {
    throw new Error(`"${file.name}" could not be read. Use a PNG, JPG, SVG, WebP, GIF or AVIF image.`);
  } finally {
    URL.revokeObjectURL(url);
  }
  const response = await fetch(ENDPOINT, {
    method: "POST",
    headers: { "content-type": file.type },
    body: file,
  });
  if (!response.headers.get("content-type")?.includes("application/json")) {
    throw new Error("Images can only be added while the app runs locally.");
  }
  const body = (await response.json()) as { name?: string; error?: string };
  if (!response.ok || !body.name) throw new Error(body.error ?? "The image could not be added.");
  await load(body.name);
  return {
    image: body.name,
    width: width || 100,
    height: height || 100,
    isVector: file.type === "image/svg+xml",
  };
}
