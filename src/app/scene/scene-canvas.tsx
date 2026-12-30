import * as React from "react";
import {
  useToolcraftProductSceneFrame,
  useToolcraftSelector,
  useToolcraftViewportInteractionActive,
} from "@/toolcraft/runtime/react";
import { getToolcraftTimelineLoopProgress } from "@/toolcraft/runtime";
import { readElements, type SceneElement } from "../elements";
import { createGlassEngine, type GlassEngine } from "../glass/engine";
import { useImages } from "../images/image-store";
import { DESIGN_TARGETS, readGlassParams, readText, type DesignValues } from "../settings";
import { drawElements, getInkBoxes, loadFonts } from "./draw-elements";
import { EditorOverlay } from "./editor-overlay";
import { useSelection } from "./selection";
import styles from "./scene-canvas.module.css";
import { useFitArtboard } from "./use-fit-artboard";

const MAX_BACKING = 4096;

function sameDesign(previous: DesignValues, next: DesignValues): boolean {
  return (
    previous === next || DESIGN_TARGETS.every((target) => Object.is(previous[target], next[target]))
  );
}

/** Backing pixels that match what is on screen, capped so deep zoom stays fast. */
function useBackingScale(width: number, height: number): number {
  const zoom = useToolcraftSelector((state) => state.canvas.zoom);
  const interacting = useToolcraftViewportInteractionActive();
  const renderScale = useToolcraftSelector((state) => Number(state.values["canvas.renderScale"]) || 1);
  const wanted = (zoom / 100) * renderScale * (globalThis.devicePixelRatio || 1);
  const scale = Math.min(wanted, MAX_BACKING / Math.max(width, height, 1));
  const settled = React.useRef(scale);
  if (!interacting) settled.current = scale;
  return settled.current;
}

function GlassLayer({ width, height, scale }: { width: number; height: number; scale: number }) {
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const engineRef = React.useRef<GlassEngine | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [revision, redraw] = React.useReducer((value: number) => value + 1, 0);
  const values = useToolcraftSelector((state) => state.values, sameDesign);
  const progress = useToolcraftSelector((state) => getToolcraftTimelineLoopProgress(state.timeline));
  const elements = values["layout.elements"];
  const inkBoxes = React.useMemo(() => getInkBoxes(readElements(elements)), [elements]);
  const params = React.useMemo(
    () => readGlassParams(values, { width, height }, inkBoxes),
    [values, width, height, inkBoxes],
  );

  React.useLayoutEffect(() => {
    const canvas = canvasRef.current!;
    try {
      engineRef.current = createGlassEngine(canvas);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The glass effect could not start.");
      return;
    }
    const restored = () => redraw();
    canvas.addEventListener("webglcontextrestored", restored);
    redraw();
    return () => {
      canvas.removeEventListener("webglcontextrestored", restored);
      engineRef.current?.dispose();
      engineRef.current = null;
    };
  }, []);

  React.useLayoutEffect(() => {
    engineRef.current?.render(
      params,
      progress,
      Math.max(1, Math.round(width * scale)),
      Math.max(1, Math.round(height * scale)),
    );
  }, [params, progress, width, height, scale, revision]);

  return (
    <>
      <canvas ref={canvasRef} className={styles.layer} />
      {error ? <p className={styles.error}>{error}</p> : null}
    </>
  );
}

function ElementsLayer({
  elements,
  ink,
  width,
  height,
  scale,
  images,
}: {
  elements: readonly SceneElement[];
  ink: string;
  width: number;
  height: number;
  scale: number;
  images: number;
}) {
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const { id, editing } = useSelection();
  const skipId = editing ? id : null;
  const [fontRevision, fontReady] = React.useReducer((value: number) => value + 1, 0);
  const text = elements.map((element) => element.text).join("");

  React.useEffect(() => {
    let active = true;
    void loadFonts(elements).then(() => active && fontReady());
    return () => {
      active = false;
    };
    // Only new characters can require another font file.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  React.useLayoutEffect(() => {
    const canvas = canvasRef.current!;
    const pixelWidth = Math.max(1, Math.round(width * scale));
    const pixelHeight = Math.max(1, Math.round(height * scale));
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
    const context = canvas.getContext("2d")!;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, pixelWidth, pixelHeight);
    context.setTransform(pixelWidth / width, 0, 0, pixelHeight / height, 0, 0);
    drawElements(context, elements, { ink, skipId });
  }, [elements, ink, width, height, scale, images, skipId, fontRevision]);

  return <canvas ref={canvasRef} className={styles.layer} />;
}

export function SceneCanvas(): React.JSX.Element | null {
  const frame = useToolcraftProductSceneFrame();
  const rawElements = useToolcraftSelector((state) => state.values["layout.elements"]);
  const ink = useToolcraftSelector((state) => readText(state.values, "style.ink"));
  const elements = React.useMemo(() => readElements(rawElements), [rawElements]);
  const images = useImages(elements);
  const width = frame.kind === "ready" ? frame.rect.width : 1;
  const height = frame.kind === "ready" ? frame.rect.height : 1;
  const scale = useBackingScale(width, height);
  useFitArtboard(width, height);
  if (frame.kind !== "ready") return null;
  return (
    <div className={styles.scene}>
      <GlassLayer width={width} height={height} scale={scale} />
      <ElementsLayer
        elements={elements}
        ink={ink}
        width={width}
        height={height}
        scale={scale}
        images={images}
      />
      <EditorOverlay elements={elements} ink={ink} width={width} height={height} />
    </div>
  );
}
