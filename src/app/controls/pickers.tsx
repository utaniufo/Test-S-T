import type { ToolcraftCustomControlRendererProps } from "@/toolcraft/runtime/react";
import { Segmented, Select } from "@/toolcraft/ui";
import { applyFill, applyTheme, switchFormat } from "../actions";
import { THEMES, type FillStyle, type ThemeId } from "../brand";
import { FORMATS, getFormat } from "../formats";
import { readText } from "../settings";
import styles from "./controls.module.css";

const FORMAT_OPTIONS = FORMATS.map((format) => ({
  value: format.id,
  label: `${format.group}: ${format.label}`,
}));

export function FormatPicker({ state, dispatch }: ToolcraftCustomControlRendererProps) {
  const id = readText(state.values, "format.id");
  const { width, height } = state.canvas.size;
  const format = getFormat(id);
  const isStandard = format?.width === width && format.height === height;
  return (
    <div className={styles.stack}>
      <Select
        name="Size"
        options={FORMAT_OPTIONS}
        value={id}
        onValueChange={(next) => {
          const target = getFormat(next);
          if (target) switchFormat(state, dispatch, target);
        }}
      />
      <p className={styles.note}>
        {width} × {height} px{isStandard ? "" : " (custom size)"}
      </p>
    </div>
  );
}

export function ThemePicker({ state, dispatch }: ToolcraftCustomControlRendererProps) {
  return (
    <Segmented
      name="Theme"
      options={Object.entries(THEMES).map(([value, theme]) => ({ value, label: theme.label }))}
      value={readText(state.values, "style.theme")}
      onValueChange={(value) => applyTheme(state, dispatch, value as ThemeId)}
    />
  );
}

export function FillPicker({ state, dispatch }: ToolcraftCustomControlRendererProps) {
  return (
    <Segmented
      name="Style"
      options={[
        { value: "outline", label: "Outline" },
        { value: "solid", label: "Solid" },
      ]}
      value={readText(state.values, "art.fill")}
      onValueChange={(value) => applyFill(state, dispatch, value as FillStyle)}
    />
  );
}
