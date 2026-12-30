import * as React from "react";
import {
  ArrowDownIcon,
  ArrowUpIcon,
  CopyIcon,
  EyeIcon,
  EyeSlashIcon,
  ImageIcon,
  PlusIcon,
  TextTIcon,
  TrashIcon,
  UserIcon,
} from "@phosphor-icons/react";
import type { ToolcraftCustomControlRendererProps } from "@/toolcraft/runtime/react";
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  FileDrop,
  Segmented,
  Select,
  Slider,
  TextareaControl,
  type ControlChangeMeta,
} from "@/toolcraft/ui";
import {
  getAspect,
  readElements,
  TEXT_WEIGHTS,
  type HorizontalAlign,
  type SceneElement,
  type VerticalAlign,
} from "../elements";
import { getImage, IMAGE_ACCEPT, uploadImage, useImages } from "../images/image-store";
import { addImageLayers, createPhotoLayer, createTextLayer } from "../layers";
import { constrain, getBounds, readPadding, type Bounds } from "../layout";
import { textMeasure } from "../scene/draw-elements";
import { select, useSelection } from "../scene/selection";
import styles from "./controls.module.css";

const STANDARD_IDS = ["title", "meta", "speaker", "role", "eyebrow", "photo", "showtell", "epam"];

function layerName(element: SceneElement): string {
  if (STANDARD_IDS.includes(element.id) || element.kind !== "text") return element.name;
  return element.text.split("\n")[0]?.trim().slice(0, 28) || element.name;
}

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
        element.id === id ? constrain({ ...element, ...patch }, bounds, textMeasure) : element,
      ),
      label,
      meta,
    );

  const add = (element: SceneElement, label: string) => {
    commit([...elements, element], label);
    select(element.id);
  };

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
      textMeasure,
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
      <ul className={styles.layers} aria-label="Layers">
        {elements.map((element) => (
          <li
            key={element.id}
            className={styles.layer}
            data-selected={element.id === selectedId || undefined}
            data-hidden={!element.visible || undefined}
          >
            <button type="button" className={styles.layerName} onClick={() => select(element.id)}>
              {layerName(element)}
            </button>
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label={`${element.visible ? "Hide" : "Show"} ${layerName(element)}`}
              onClick={() =>
                update(element.id, { visible: !element.visible }, element.visible ? "Hide layer" : "Show layer")
              }
            >
              {element.visible ? <EyeIcon /> : <EyeSlashIcon />}
            </Button>
          </li>
        ))}
      </ul>
      <div className={styles.addRow}>
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="secondary" />}>
            <PlusIcon /> Add object
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem
              onClick={() => add(createPhotoLayer(elements, bounds, state.values["format.id"]), "Add speaker photo")}
            >
              <UserIcon /> Speaker photo
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => add(createTextLayer(elements, bounds), "Add text")}>
              <TextTIcon /> Text
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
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
          onDelete={
            STANDARD_IDS.includes(selected.id)
              ? undefined
              : () => {
                  commit(elements.filter((element) => element.id !== selected.id), "Delete layer");
                  select(null);
                }
          }
        />
      ) : (
        <p className={styles.note}>
          Select a layer here or on the artboard. Drag to move it, double-click text to edit it.
        </p>
      )}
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
  onDelete?: () => void;
}): React.JSX.Element {
  const aspect = getAspect(element);
  const isText = element.kind === "text";
  const slider = (
    name: string,
    key: "x" | "y" | "w" | "h" | "size" | "lineHeight" | "letterSpacing",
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
      {isText ? (
        <>
          <TextareaControl
            name="Text"
            value={element.text}
            onValueChange={(text, meta) => onChange({ text }, "Edit text", meta)}
          />
          <Select
            name="Weight"
            options={TEXT_WEIGHTS}
            value={String(element.weight)}
            onValueChange={(weight) => onChange({ weight: Number(weight) }, "Text weight")}
          />
          {slider("Font size", "size", 8, 240)}
          {slider("Line height", "lineHeight", 0.8, 2.4, { step: 0.05, unit: "" })}
          {slider("Letter spacing", "letterSpacing", -10, 50, { step: 0.5, unit: "%" })}
          <Segmented
            name="Align"
            options={[
              { value: "left", label: "Left" },
              { value: "center", label: "Center" },
              { value: "right", label: "Right" },
            ]}
            value={element.align}
            onValueChange={(align) => onChange({ align: align as HorizontalAlign }, "Text align")}
          />
          <Segmented
            name="In box"
            options={[
              { value: "top", label: "Top" },
              { value: "middle", label: "Middle" },
              { value: "bottom", label: "Bottom" },
            ]}
            value={element.valign}
            onValueChange={(valign) => onChange({ valign: valign as VerticalAlign }, "Vertical align")}
          />
        </>
      ) : null}
      {slider(isText ? "Box width" : "Width", "w", 24, Math.max(25, Math.floor(bounds.right - bounds.left)))}
      {aspect ? null : slider(isText ? "Box height" : "Height", "h", 16, Math.max(17, Math.floor(bounds.bottom - bounds.top)))}
      {position("X", "x", bounds.left, bounds.right - element.w, width)}
      {position("Y", "y", bounds.top, bounds.bottom - element.h, height)}
      {element.kind === "photo" || element.kind === "image" ? (
        <ImageFile element={element} onChange={onChange} onError={onError} />
      ) : null}
      {element.kind === "photo" ? <PhotoCrop element={element} onChange={onChange} /> : null}
      <div className={styles.row}>
        <Button variant="secondary" size="icon" aria-label="Bring forward" onClick={() => onReorder(1)}>
          <ArrowUpIcon />
        </Button>
        <Button variant="secondary" size="icon" aria-label="Send backward" onClick={() => onReorder(-1)}>
          <ArrowDownIcon />
        </Button>
        {["text", "photo", "image"].includes(element.kind) ? (
          <Button variant="secondary" size="icon" aria-label="Duplicate layer" onClick={onDuplicate}>
            <CopyIcon />
          </Button>
        ) : null}
        {onDelete ? (
          <Button variant="destructive" size="icon" aria-label="Delete layer" onClick={onDelete}>
            <TrashIcon />
          </Button>
        ) : null}
      </div>
    </div>
  );
}

/** Preview, replace and remove for the picture inside a photo or image layer. */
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
  const isPhoto = element.kind === "photo";
  const replace = async (file: File) => {
    onError(null);
    try {
      const { image, width, height } = await uploadImage(file);
      const aspect = width / height;
      changeRef.current(
        isPhoto ? { image, focusX: 0.5, focusY: 0.35, zoom: 1 } : { image, aspect, h: element.w / aspect },
        isPhoto ? "Speaker photo" : "Replace image",
      );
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
      onClear={isPhoto ? () => onChange({ image: "" }, "Remove photo") : undefined}
    />
  );
}

function PhotoCrop({ element, onChange }: { element: SceneElement; onChange: Change }) {
  return (
    <>
      <Slider
        name="Photo zoom"
        min={100}
        max={300}
        unit="%"
        value={Math.round(element.zoom * 100)}
        onValueChange={(value, meta) => onChange({ zoom: value / 100 }, "Photo zoom", meta)}
      />
      <Slider
        name="Photo left / right"
        min={0}
        max={100}
        unit="%"
        value={Math.round(element.focusX * 100)}
        onValueChange={(value, meta) => onChange({ focusX: value / 100 }, "Photo crop", meta)}
      />
      <Slider
        name="Photo up / down"
        min={0}
        max={100}
        unit="%"
        value={Math.round(element.focusY * 100)}
        onValueChange={(value, meta) => onChange({ focusY: value / 100 }, "Photo crop", meta)}
      />
    </>
  );
}
