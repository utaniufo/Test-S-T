import * as React from "react";
import { FloppyDiskIcon, TrashIcon } from "@phosphor-icons/react";
import type { ToolcraftCustomControlRendererProps } from "@/toolcraft/runtime/react";
import { Button, Switch, TextInput } from "@/toolcraft/ui";
import { applyDesign } from "../actions";
import { readElements } from "../elements";
import { getFormat } from "../formats";
import { fitTextSize } from "../scene/draw-elements";
import { renderDesign } from "../scene/export-frame";
import { select } from "../scene/selection";
import { DESIGN_DEFAULTS, DESIGN_TARGETS, readText, type DesignValues } from "../settings";
import {
  deleteTemplate,
  saveTemplate,
  useTemplates,
  type Template,
} from "../templates/template-store";
import styles from "./controls.module.css";

/** Puts the text and speaker photos now on the artboard into the template's own layout. */
function withCurrentText(templateValues: DesignValues, currentValues: DesignValues): unknown {
  const current = new Map(
    readElements(currentValues["layout.elements"]).map((element) => [element.id, element]),
  );
  return readElements(templateValues["layout.elements"]).map((element) => {
    const source = current.get(element.id);
    if (element.kind === "photo") return { ...element, image: source?.image || element.image };
    if (element.kind !== "text" || !source || source.text === element.text) return element;
    const next = { ...element, text: source.text };
    return { ...next, size: fitTextSize(next) };
  });
}

export function TemplateGallery({ state, dispatch }: ToolcraftCustomControlRendererProps) {
  const { templates, writable } = useTemplates();
  const [name, setName] = React.useState("");
  const [keepText, setKeepText] = React.useState(false);
  const [pendingDelete, setPendingDelete] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await task();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const save = () =>
    run(async () => {
      const format = getFormat(readText(state.values, "format.id"));
      await saveTemplate({
        name: name.trim() || `${format?.label ?? "Template"} ${templates.length + 1}`,
        width: state.canvas.size.width,
        height: state.canvas.size.height,
        durationSeconds: state.timeline.durationSeconds,
        values: Object.fromEntries(
          DESIGN_TARGETS.map((target) => [target, state.values[target] ?? DESIGN_DEFAULTS[target]]),
        ),
      });
      setName("");
    });

  const apply = (template: Template) => {
    select(null);
    const values = { ...DESIGN_DEFAULTS, ...template.values };
    applyDesign(state, dispatch, {
      width: template.width,
      height: template.height,
      durationSeconds: template.durationSeconds,
      values: keepText
        ? { ...values, "layout.elements": withCurrentText(values, state.values) }
        : values,
    });
  };

  return (
    <div className={styles.stack}>
      {writable ? (
        <>
          <TextInput name="Template name" value={name} onValueChange={(value) => setName(value)} />
          <Button disabled={busy} onClick={() => void save()}>
            <FloppyDiskIcon /> Save as template
          </Button>
        </>
      ) : null}
      {error ? <p className={styles.error} role="alert">{error}</p> : null}
      {templates.length > 0 ? (
        <>
          <Switch name="Keep my text and photos" checked={keepText} onCheckedChange={setKeepText} />
          <ul className={styles.gallery} aria-label="Templates">
            {templates.map((template) => (
              <li key={template.id} className={styles.template} onPointerLeave={() => setPendingDelete(null)}>
                <button
                  type="button"
                  className={styles.templateButton}
                  title={`${template.name}, ${template.width} × ${template.height}`}
                  onClick={() => apply(template)}
                >
                  <Thumbnail template={template} />
                  <span className={styles.templateName}>{template.name}</span>
                </button>
                {writable ? (
                  <span className={styles.templateDelete}>
                    {pendingDelete === template.id ? (
                      <Button
                        variant="destructive"
                        size="xs"
                        disabled={busy}
                        onClick={() => void run(() => deleteTemplate(template.id))}
                      >
                        Delete
                      </Button>
                    ) : (
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        aria-label={`Delete ${template.name}`}
                        onClick={() => setPendingDelete(template.id)}
                      >
                        <TrashIcon />
                      </Button>
                    )}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className={styles.note}>Save a design you like and it will appear here.</p>
      )}
    </div>
  );
}

const Thumbnail = React.memo(function Thumbnail({ template }: { template: Template }) {
  const ref = React.useRef<HTMLCanvasElement>(null);
  const { width, height } = template;
  const scale = Math.min(240 / width, 132 / height);

  React.useEffect(() => {
    const context = ref.current?.getContext("2d");
    if (!context) return;
    const values = { ...DESIGN_DEFAULTS, ...template.values };
    // The first paint of the app matters more than the gallery.
    const timer = setTimeout(() => {
      context.setTransform(scale, 0, 0, scale, 0, 0);
      context.fillStyle = readText(values, "appearance.background");
      context.fillRect(0, 0, width, height);
      renderDesign({
        context,
        frame: { x: 0, y: 0, width, height },
        pixelRatio: Math.max(scale * 2, 0.4),
        progress: 0,
        values,
      }).catch(() => undefined);
    }, 120);
    return () => clearTimeout(timer);
  }, [height, scale, template, width]);

  return (
    <span className={styles.thumbnail}>
      <canvas ref={ref} width={Math.round(width * scale)} height={Math.round(height * scale)} />
    </span>
  );
});
