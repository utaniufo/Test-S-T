import * as React from "react";
import { useToolcraftDispatch, useToolcraftSelector } from "@/toolcraft/runtime/react";
import { FONT_FAMILY } from "../brand";
import { getTracking, getAspect, getTrackingShift, type SceneElement } from "../elements";
import { readNumber, type DesignTarget } from "../settings";
import { addImageLayers } from "../layers";
import { constrain, getBounds, readPadding, type Bounds } from "../layout";
import { uploadImage } from "../images/image-store";
import { textMeasure } from "./draw-elements";
import { AREA_ID, select, useSelection } from "./selection";
import styles from "./editor-overlay.module.css";

type Box = { x: number; y: number; w: number; h: number };
type Handle = "move" | "e" | "s" | "w" | "n" | "se" | "sw" | "ne" | "nw";
type Drag = {
  pointerId: number;
  handle: Handle;
  startX: number;
  startY: number;
  box: Box;
  group: string;
  moved: boolean;
  scale: number;
};

const CORNERS: readonly Handle[] = ["nw", "ne", "sw", "se"];
const ALL_HANDLES: readonly Handle[] = ["n", "e", "s", "w", ...CORNERS];
const AREA_TARGETS = { x: "area.x", y: "area.y", w: "area.w", h: "area.h" } as const satisfies Record<
  keyof Box,
  DesignTarget
>;
let gesture = 0;

function resize(
  box: Box,
  handle: Handle,
  dx: number,
  dy: number,
  aspect?: number,
  bounds?: Bounds,
): Box {
  if (handle === "move") return { ...box, x: box.x + dx, y: box.y + dy };
  const next = { ...box };
  if (handle.includes("e")) next.w = Math.max(24, box.w + dx);
  if (handle.includes("s")) next.h = Math.max(16, box.h + dy);
  if (handle.includes("w")) next.w = Math.max(24, box.w - dx);
  if (handle.includes("n")) next.h = Math.max(16, box.h - dy);
  if (bounds) {
    // The dragged edge stops at the padding; the opposite edge never moves.
    const roomW = handle.includes("w") ? box.x + box.w - bounds.left : bounds.right - box.x;
    const roomH = handle.includes("n") ? box.y + box.h - bounds.top : bounds.bottom - box.y;
    next.w = Math.min(next.w, Math.max(24, aspect ? Math.min(roomW, roomH * aspect) : roomW));
    next.h = Math.min(next.h, Math.max(16, roomH));
  }
  if (aspect) next.h = next.w / aspect;
  if (handle.includes("w")) next.x = box.x + box.w - next.w;
  if (handle.includes("n")) next.y = box.y + box.h - next.h;
  return next;
}

/** Snaps box edges and centre to the artboard edges, centre and other layers. */
function snap(box: Box, linesX: readonly number[], linesY: readonly number[], reach: number) {
  const find = (start: number, size: number, lines: readonly number[]) => {
    let best: { delta: number; line: number } | null = null;
    for (const line of lines) {
      for (const point of [start, start + size / 2, start + size]) {
        const delta = line - point;
        if (Math.abs(delta) <= reach && (!best || Math.abs(delta) < Math.abs(best.delta))) {
          best = { delta, line };
        }
      }
    }
    return best;
  };
  const x = find(box.x, box.w, linesX);
  const y = find(box.y, box.h, linesY);
  return {
    box: { ...box, x: box.x + (x?.delta ?? 0), y: box.y + (y?.delta ?? 0) },
    guideX: x?.line ?? null,
    guideY: y?.line ?? null,
  };
}

export function EditorOverlay({
  elements,
  ink,
  width,
  height,
}: {
  elements: readonly SceneElement[];
  ink: string;
  width: number;
  height: number;
}): React.JSX.Element {
  const dispatch = useToolcraftDispatch();
  const zoom = useToolcraftSelector((state) => state.canvas.zoom);
  const selection = useSelection();
  const padding = useToolcraftSelector((state) => state.values["layout.padding"]);
  const bounds = React.useMemo(() => getBounds(readPadding(padding), width, height), [padding, width, height]);
  const elementsRef = React.useRef(elements);
  elementsRef.current = elements;
  const [dropError, setDropError] = React.useState<string | null>(null);
  const dragRef = React.useRef<Drag | null>(null);
  const [guides, setGuides] = React.useState<{ x: number | null; y: number | null }>({ x: null, y: null });
  const isArea = useToolcraftSelector((state) => state.values["area.coverage"] === "area");
  const areaKey = useToolcraftSelector((state) =>
    Object.values(AREA_TARGETS).map((target) => readNumber(state.values, target)).join("|"),
  );
  const area = React.useMemo<Box>(() => {
    const [x, y, w, h] = areaKey.split("|").map(Number);
    return {
      x: (x! / 100) * width,
      y: (y! / 100) * height,
      w: (w! / 100) * width,
      h: (h! / 100) * height,
    };
  }, [areaKey, width, height]);

  const commitElement = React.useCallback(
    (id: string, patch: Partial<SceneElement>, group: string, label: string) => {
      dispatch({
        type: "controls.setValue",
        target: "layout.elements",
        value: elements.map((element) =>
          element.id === id ? constrain({ ...element, ...patch }, bounds, textMeasure) : element,
        ),
        history: "merge",
        historyGroup: group,
        label,
      });
    },
    [bounds, dispatch, elements],
  );

  const commitArea = (box: Box, group: string) => {
    dispatch({
      type: "controls.apply",
      values: {
        [AREA_TARGETS.x]: Math.round((box.x / width) * 1000) / 10,
        [AREA_TARGETS.y]: Math.round((box.y / height) * 1000) / 10,
        [AREA_TARGETS.w]: Math.round((box.w / width) * 1000) / 10,
        [AREA_TARGETS.h]: Math.round((box.h / height) * 1000) / 10,
      },
      history: "merge",
      historyGroup: group,
      label: "Glass area",
    });
  };

  const begin = (event: React.PointerEvent<HTMLElement>, id: string, handle: Handle, box: Box) => {
    if (event.button !== 0) return;
    event.stopPropagation();
    event.preventDefault();
    (document.activeElement as HTMLElement | null)?.blur?.();
    event.currentTarget.setPointerCapture(event.pointerId);
    gesture += 1;
    // Measured, so it stays right whatever transform the canvas uses.
    const scene = event.currentTarget.closest(`.${styles.overlay}`)!.getBoundingClientRect();
    dragRef.current = {
      pointerId: event.pointerId,
      handle,
      startX: event.clientX,
      startY: event.clientY,
      box,
      group: `artboard:${gesture}`,
      moved: false,
      scale: scene.width / width,
    };
    select(id);
  };

  const move = (event: React.PointerEvent<HTMLElement>, id: string, aspect?: number) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    event.stopPropagation();
    let dx = (event.clientX - drag.startX) / drag.scale;
    let dy = (event.clientY - drag.startY) / drag.scale;
    if (!drag.moved && Math.hypot(dx, dy) * drag.scale < 3) return;
    drag.moved = true;
    if (event.shiftKey && drag.handle === "move") {
      if (Math.abs(dx) > Math.abs(dy)) dy = 0;
      else dx = 0;
    }
    let box = resize(drag.box, drag.handle, dx, dy, aspect, id === AREA_ID ? undefined : bounds);
    if (drag.handle === "move" && !event.altKey) {
      const others = elements.filter((element) => element.visible && element.id !== id);
      const snapped = snap(
        box,
        [...(id === AREA_ID ? [0, width] : [bounds.left, bounds.right]), width / 2, ...others.flatMap((item) => [item.x, item.x + item.w])],
        [...(id === AREA_ID ? [0, height] : [bounds.top, bounds.bottom]), height / 2, ...others.flatMap((item) => [item.y, item.y + item.h])],
        6 / drag.scale,
      );
      box = snapped.box;
      setGuides({ x: snapped.guideX, y: snapped.guideY });
    }
    if (id === AREA_ID) {
      commitArea(box, drag.group);
      return;
    }
    const rounded = {
      x: Math.round(box.x),
      y: Math.round(box.y),
      w: Math.round(box.w),
      h: aspect ? Math.round(box.w) / aspect : Math.round(box.h),
    };
    const element = elements.find((item) => item.id === id);
    // Corner handles scale the type with the box; side handles only reflow it.
    const patch =
      element?.kind === "text" && CORNERS.includes(drag.handle) && event.metaKey
        ? { ...rounded, size: Math.max(8, Math.round(element.size * (rounded.w / element.w))) }
        : rounded;
    commitElement(id, patch, drag.group, drag.handle === "move" ? "Move layer" : "Resize layer");
  };

  const end = (event: React.PointerEvent<HTMLElement>) => {
    if (dragRef.current?.pointerId !== event.pointerId) return;
    event.stopPropagation();
    dragRef.current = null;
    setGuides({ x: null, y: null });
  };

  const selected = elements.find((element) => element.id === selection.id);

  React.useEffect(() => {
    if (!selected || selection.editing) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest("input,textarea,button,[role=slider],[contenteditable=true],[role=combobox]")) return;
      const step = event.shiftKey ? 10 : 1;
      const offsets: Record<string, [number, number]> = {
        ArrowLeft: [-step, 0],
        ArrowRight: [step, 0],
        ArrowUp: [0, -step],
        ArrowDown: [0, step],
      };
      const offset = offsets[event.key];
      if (offset) {
        event.preventDefault();
        commitElement(
          selected.id,
          { x: selected.x + offset[0], y: selected.y + offset[1] },
          `nudge:${selected.id}`,
          "Nudge layer",
        );
      } else if (event.key === "Escape") {
        select(null);
      } else if (event.key === "Enter" && selected.kind === "text") {
        event.preventDefault();
        select(selected.id, true);
      } else if (event.key === "Backspace" || event.key === "Delete") {
        event.preventDefault();
        commitElement(selected.id, { visible: false }, `hide:${selected.id}`, "Hide layer");
        select(null);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [commitElement, selected, selection.editing]);

  /** Files dropped on an avatar replace its photo; anywhere else they become layers. */
  const drop = async (event: React.DragEvent<HTMLElement>) => {
    const files = [...event.dataTransfer.files];
    if (!files.length) return;
    event.preventDefault();
    event.stopPropagation();
    setDropError(null);
    const scene = event.currentTarget.getBoundingClientRect();
    const point = {
      x: ((event.clientX - scene.left) / scene.width) * width,
      y: ((event.clientY - scene.top) / scene.height) * height,
    };
    const id = (event.target as HTMLElement).closest<HTMLElement>("[data-element-id]")?.dataset.elementId;
    const photo = elements.find((element) => element.id === id && element.kind === "photo");
    const save = (value: SceneElement[], label: string) =>
      dispatch({ type: "controls.setValue", target: "layout.elements", value, label });
    try {
      if (photo) {
        const { image } = await uploadImage(files[0]!);
        save(
          elementsRef.current.map((element) => (element.id === photo.id ? { ...element, image } : element)),
          "Speaker photo",
        );
        select(photo.id);
        return;
      }
      const result = await addImageLayers(files, () => elementsRef.current, bounds, point);
      if (result.lastId) {
        save(result.elements, "Add image");
        select(result.lastId);
      }
      setDropError(result.error);
    } catch (reason) {
      setDropError(reason instanceof Error ? reason.message : "The image could not be added.");
    }
  };

  const boxStyle = (box: Box): React.CSSProperties => ({
    left: box.x,
    top: box.y,
    width: box.w,
    height: box.h,
  });

  const handles = (id: string, box: Box, list: readonly Handle[], aspect?: number) =>
    list.map((handle) => (
      <span
        key={handle}
        className={styles.handle}
        data-handle={handle}
        onPointerDown={(event) => begin(event, id, handle, box)}
        onPointerMove={(event) => move(event, id, aspect)}
        onPointerUp={end}
        onPointerCancel={end}
      />
    ));

  return (
    <div
      className={styles.overlay}
      style={{ "--ui": 100 / zoom } as React.CSSProperties}
      onPointerDown={(event) => {
        // Empty artboard: deselect, and let the canvas start panning.
        if (event.target === event.currentTarget) select(null);
        setDropError(null);
      }}
      onDragOver={(event) => {
        if (event.dataTransfer.types.includes("Files")) event.preventDefault();
      }}
      onDrop={(event) => void drop(event)}
    >
      {selection.id !== null && selection.id !== AREA_ID ? (
        <i
          className={styles.padding}
          style={boxStyle({
            x: bounds.left,
            y: bounds.top,
            w: bounds.right - bounds.left,
            h: bounds.bottom - bounds.top,
          })}
        />
      ) : null}
      {dropError ? <p className={styles.dropError} role="alert">{dropError}</p> : null}
      {isArea ? (
        <div className={styles.area} data-selected={selection.id === AREA_ID || undefined} style={boxStyle(area)}>
          <span
            className={styles.areaTag}
            onPointerDown={(event) => begin(event, AREA_ID, "move", area)}
            onPointerMove={(event) => move(event, AREA_ID)}
            onPointerUp={end}
            onPointerCancel={end}
          >
            Glass area
          </span>
          {selection.id === AREA_ID ? handles(AREA_ID, area, ALL_HANDLES) : null}
        </div>
      ) : null}

      {elements.map((element) => {
        if (!element.visible) return null;
        const isSelected = element.id === selection.id;
        const aspect = getAspect(element);
        if (isSelected && selection.editing && element.kind === "text") {
          return (
            <InlineTextEditor
              key={element.id}
              element={element}
              ink={ink}
              onChange={(text) => commitElement(element.id, { text }, `type:${element.id}`, "Edit text")}
            />
          );
        }
        return (
          <div
            key={element.id}
            className={styles.element}
            data-element-id={element.id}
            data-selected={isSelected || undefined}
            data-empty={(element.kind === "photo" && !element.image) || undefined}
            style={boxStyle(element)}
            onPointerDown={(event) => begin(event, element.id, "move", element)}
            onPointerMove={(event) => move(event, element.id)}
            onPointerUp={end}
            onPointerCancel={end}
            onDoubleClick={() => element.kind === "text" && select(element.id, true)}
          >
            {isSelected ? handles(element.id, element, aspect ? CORNERS : ALL_HANDLES, aspect) : null}
          </div>
        );
      })}
      {guides.x === null ? null : <i className={styles.guideX} style={{ left: guides.x }} />}
      {guides.y === null ? null : <i className={styles.guideY} style={{ top: guides.y }} />}
    </div>
  );
}

function InlineTextEditor({
  element,
  ink,
  onChange,
}: {
  element: SceneElement;
  ink: string;
  onChange: (text: string) => void;
}): React.JSX.Element {
  const ref = React.useRef<HTMLTextAreaElement>(null);
  const [contentHeight, setContentHeight] = React.useState(element.h);

  React.useLayoutEffect(() => {
    const node = ref.current!;
    node.style.height = "0px";
    setContentHeight(node.scrollHeight);
    node.style.height = "";
  }, [element.text, element.size, element.w, element.lineHeight, element.letterSpacing, element.weight]);

  React.useEffect(() => {
    ref.current?.focus({ preventScroll: true });
    ref.current?.select();
  }, []);

  const offset =
    element.valign === "bottom"
      ? element.h - contentHeight
      : element.valign === "middle"
        ? (element.h - contentHeight) / 2
        : 0;

  return (
    <textarea
      ref={ref}
      className={styles.editor}
      aria-label={`Edit ${element.name}`}
      spellCheck={false}
      value={element.text}
      style={{
        left: element.x + getTrackingShift(element),
        top: element.y + offset,
        width: element.w,
        height: contentHeight,
        color: ink,
        caretColor: ink,
        fontFamily: `"${FONT_FAMILY}", monospace`,
        fontSize: element.size,
        fontWeight: element.weight,
        lineHeight: element.lineHeight,
        letterSpacing: getTracking(element),
        textAlign: element.align,
      }}
      onBlur={() => select(element.id)}
      onChange={(event) => onChange(event.target.value)}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === "Escape") event.currentTarget.blur();
      }}
      onPointerDown={(event) => event.stopPropagation()}
    />
  );
}
