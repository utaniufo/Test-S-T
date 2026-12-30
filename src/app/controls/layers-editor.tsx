import * as React from "react";
import {
  ArrowDownIcon,
  ArrowUpIcon,
  CopyIcon,
  EyeIcon,
  EyeSlashIcon,
  ImageIcon,
  TrashIcon,
} from "@phosphor-icons/react";
import type { ToolcraftCustomControlRendererProps } from "@/toolcraft/runtime/react";
import {
  Button,
  FileDrop,
  Slider,
  type ControlChangeMeta,
} from "@/toolcraft/ui";
import { getAspect, readElements, type SceneElement } from "../elements";
import { getImage, IMAGE_ACCEPT, uploadImage, useImages } from "../images/image-store";
import { addImageLayers } from "../layers";
import { constrain, getBounds, readPadding, type Bounds } from "../layout";
import { select, useSelection } from "../scene/selection";
import styles from "./controls.module.css";

export function LayersEditor({ value, state, dispatch }: ToolcraftCustomControlRendererProps) {
  const elements = React.useMemo(() => readElements(value), [value]);
  const { id: selectedId } = useSelection();
  const selected = elements.find((element) => element.id === selectedId);
  const { width, height } = state.canvas.size;
  const bounds = getBounds(readPadding(state.values["layout.padding"]), width, height);
  const latest = React.useRef(elements);
  latest.current = elements;
  const pickerRef = React.useRef<HTMLDivElement>(null);
  const [uploading, setUploading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  useImages(elements);

  const commit = (next: SceneElement[], label: string, meta?: ControlChangeMeta) =>
    dispatch({
      type: "controls.setValue",
      target: "layout.elements",
      value: next,
      label,
      history: meta?.history,
      historyGroup: meta?.historyGroup,
    });
  const update = (id: string, patch: Partial<SceneElement>, label: string, meta?: ControlChangeMeta) =>
    commit(
      elements.map((element) =>
        element.id === id ? constrain({ ...element, ...patch }, bounds) : element,
      ),
      label,
      meta,
    );

  const addImages = async (files: File[]) => {
    setUploading(true);
    setError(null);
    const result = await addImageLayers(files, () => latest.current, bounds);
    setUploading(false);
    setError(result.error);
    if (!result.lastId) return;
    commit(result.elements, "Add image");
    select(result.lastId);
  };

  const duplicate = (element: SceneElement) => {
    const copy = constrain(
      { ...element, id: crypto.randomUUID(), x: element.x + 24, y: element.y + 24 },
      bounds,
    );
    commit([...elements, copy], "Duplicate layer");
    select(copy.id);
  };

  const reorder = (id: string, direction: 1 | -1) => {
    const from = elements.findIndex((element) => element.id === id);
    const to = from + direction;
    if (to < 0 || to >= elements.length) return;
    const next = [...elements];
    [next[from], next[to]] = [next[to]!, next[from]!];
    commit(next, "Reorder layers");
  };

  return (
    <div className={styles.stack}>
      {elements.length ? (
        <ul className={styles.layers} aria-label="Layers">
          {elements.map((element) => (
            <li
              key={element.id}
              className={styles.layer}
              data-selected={element.id === selectedId || undefined}
              data-hidden={!element.visible || undefined}
            >
              <button type="button" className={styles.layerName} onClick={() => select(element.id)}>
                {element.name}
              </button>
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label={`${element.visible ? "Hide" : "Show"} ${element.name}`}
                onClick={() =>
                  update(element.id, { visible: !element.visible }, element.visible ? "Hide layer" : "Show layer")
                }
              >
                {element.visible ? <EyeIcon /> : <EyeSlashIcon />}
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className={styles.note}>
          No pictures yet. The effect is drawn by the glass and Pulse settings; add a logo or
          picture here if you want one on the artboard.
        </p>
      )}
      <div className={styles.addRow}>
        <Button
          variant="secondary"
          loading={uploading}
          onClick={() =>
            pickerRef.current?.querySelector<HTMLElement>("[data-slot=file-upload-input]")?.click()
          }
        >
          <ImageIcon /> Add image
        </Button>
      </div>
      <div ref={pickerRef} hidden>
        <FileDrop multiple accept={IMAGE_ACCEPT} onFilesSelect={(files) => void addImages(files)} />
      </div>
      {error ? <p className={styles.error} role="alert">{error}</p> : null}
      {selected ? (
        <Inspector
          key={selected.id}
          element={selected}
          width={width}
          height={height}
          bounds={bounds}
          onError={setError}
          onChange={(patch, label, meta) => update(selected.id, patch, label, meta)}
          onDuplicate={() => duplicate(selected)}
          onReorder={(direction) => reorder(selected.id, direction)}
          onDelete={() => {
            commit(elements.filter((element) => element.id !== selected.id), "Delete layer");
            select(null);
          }}
        />
      ) : null}
    </div>
  );
}

type Change = (patch: Partial<SceneElement>, label: string, meta?: ControlChangeMeta) => void;

function Inspector({
  element,
  width,
  height,
  bounds,
  onError,
  onChange,
  onDuplicate,
  onReorder,
  onDelete,
}: {
  element: SceneElement;
  width: number;
  height: number;
  bounds: Bounds;
  onError: (message: string | null) => void;
  onChange: Change;
  onDuplicate: () => void;
  onReorder: (direction: 1 | -1) => void;
  onDelete: () => void;
}): React.JSX.Element {
  const aspect = getAspect(element);
  const slider = (
    name: string,
    key: "x" | "y" | "w" | "h",
    min: number,
    max: number,
    options: { step?: number; unit?: string } = {},
  ) => (
    <Slider
      name={name}
      min={min}
      max={max}
      step={options.step ?? 1}
      unit={options.unit ?? "px"}
      value={Math.round(element[key] * 100) / 100}
      onValueChange={(value, meta) => {
        const patch = key === "w" && aspect ? { w: value, h: value / aspect } : { [key]: value };
        onChange(patch, name, meta);
      }}
    />
  );
  /** The track ends where the padding stops the layer. A layer that fills it has nowhere to go. */
  const position = (name: string, key: "x" | "y", from: number, to: number, size: number) => {
    const min = Math.ceil(Math.min(from, element[key]));
    const max = Math.floor(Math.max(to, element[key]));
    return max > min ? slider(name, key, min, Math.min(max, size)) : null;
  };
  return (
    <div className={styles.inspector}>
      {slider("Width", "w", 24, Math.max(25, Math.floor(bounds.right - bounds.left)))}
      {aspect ? null : slider("Height", "h", 16, Math.max(17, Math.floor(bounds.bottom - bounds.top)))}
      {position("X", "x", bounds.left, bounds.right - element.w, width)}
      {position("Y", "y", bounds.top, bounds.bottom - element.h, height)}
      <ImageFile element={element} onChange={onChange} onError={onError} />
      <div className={styles.row}>
        <Button variant="secondary" size="icon" aria-label="Bring forward" onClick={() => onReorder(1)}>
          <ArrowUpIcon />
        </Button>
        <Button variant="secondary" size="icon" aria-label="Send backward" onClick={() => onReorder(-1)}>
          <ArrowDownIcon />
        </Button>
        <Button variant="secondary" size="icon" aria-label="Duplicate layer" onClick={onDuplicate}>
          <CopyIcon />
        </Button>
        <Button variant="destructive" size="icon" aria-label="Delete layer" onClick={onDelete}>
          <TrashIcon />
        </Button>
      </div>
    </div>
  );
}

/** Preview, replace and remove for the picture inside a layer. */
function ImageFile({
  element,
  onChange,
  onError,
}: {
  element: SceneElement;
  onChange: Change;
  onError: (message: string | null) => void;
}) {
  const changeRef = React.useRef(onChange);
  changeRef.current = onChange;
  const replace = async (file: File) => {
    onError(null);
    try {
      const { image, width, height } = await uploadImage(file);
      const aspect = width / height;
      changeRef.current({ image, aspect, h: element.w / aspect }, "Replace image");
    } catch (reason) {
      onError(reason instanceof Error ? reason.message : "The image could not be added.");
    }
  };
  const src = getImage(element.image)?.src;
  return (
    <FileDrop
      accept={IMAGE_ACCEPT}
      preview={src ? { src, id: element.image, alt: element.name } : undefined}
      onFileSelect={(file) => void replace(file)}
    />
  );
}
