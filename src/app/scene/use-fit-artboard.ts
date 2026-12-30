import * as React from "react";
import {
  useToolcraftCanvasViewportFrame,
  useToolcraftDispatch,
  useToolcraftSelector,
} from "@/toolcraft/runtime/react";

/** Space taken by the floating controls panel, timeline and toolbar. */
const PANEL_WIDTH = 316;
const TOP = 96;
const BOTTOM = 76;
const MARGIN = 28;

/** Centres the artboard in the free space whenever its size changes. */
export function useFitArtboard(width: number, height: number): void {
  const dispatch = useToolcraftDispatch();
  const viewport = useToolcraftCanvasViewportFrame();
  const isUntouched = useToolcraftSelector(
    ({ canvas }) => canvas.zoom === 100 && canvas.offset.x === 0 && canvas.offset.y === 0,
  );
  const fitted = React.useRef<string | null>(null);
  const size = `${width}x${height}`;
  const ready = viewport.kind === "ready";
  const viewWidth = ready ? viewport.viewport.width : 0;
  const viewHeight = ready ? viewport.viewport.height : 0;

  React.useEffect(() => {
    if (!viewWidth || !viewHeight || width <= 1) return;
    // A restored workspace keeps the zoom the user left it at.
    const restored = fitted.current === null && !isUntouched;
    if (fitted.current === size) return;
    fitted.current = size;
    if (restored) return;
    const panel = viewWidth > 900 ? PANEL_WIDTH : 0;
    const zoom = Math.min(
      (viewWidth - panel - MARGIN * 2) / width,
      (viewHeight - TOP - BOTTOM) / height,
      1,
    );
    dispatch({
      type: "canvas.setViewport",
      zoom: Math.max(5, Math.floor(zoom * 100)),
      offset: { x: -panel / 2, y: (TOP - BOTTOM) / 2 },
    });
  }, [dispatch, height, isUntouched, size, viewHeight, viewWidth, width]);

  // Duration and scrubbing matter for video, so the full timeline starts open.
  const timelineUnset = useToolcraftSelector((state) => state.panels.timeline.extended === undefined);
  React.useEffect(() => {
    if (timelineUnset) {
      dispatch({ type: "panels.update", panelId: "timeline", patch: { extended: true } });
    }
  }, [dispatch, timelineUnset]);
}
