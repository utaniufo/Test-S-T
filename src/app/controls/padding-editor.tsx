import * as React from "react";
import type { ToolcraftCustomControlRendererProps } from "@/toolcraft/runtime/react";
import { Switch, TextInput } from "@/toolcraft/ui";
import { applyPadding } from "../actions";
import { PADDING_SIDES, readPadding, type Padding } from "../layout";
import { PADDING_ID, select, useSelection } from "../scene/selection";
import styles from "./controls.module.css";

const LABELS = { top: "Top", right: "Right", bottom: "Bottom", left: "Left" } as const;

export function PaddingEditor({ value, state, dispatch }: ToolcraftCustomControlRendererProps) {
  const padding = readPadding(value);
  const isEven = PADDING_SIDES.every((side) => Math.round(padding[side]) === Math.round(padding.top));
  const [wantsSeparate, setWantsSeparate] = React.useState(false);
  const linked = isEven && !wantsSeparate;
  const { id: selectedId } = useSelection();
  const { width, height } = state.canvas.size;

  // Enter commits and then blurs, which reports the same value a second time.
  const applied = React.useRef("");
  applied.current = JSON.stringify(padding);
  const apply = (next: Padding) => {
    const key = JSON.stringify(next);
    if (key === applied.current) return;
    applied.current = key;
    applyPadding(state, dispatch, next);
  };

  const field = (name: string, sides: readonly (keyof Padding)[]) => ({
    name,
    commitOnBlur: true,
    value: String(Math.round(padding[sides[0]!])),
    onValueChange: (text: string) => {
      const amount = Number(text.replace(/px$/i, "").trim().replace(",", "."));
      if (!Number.isFinite(amount) || amount < 0) return;
      const next = { ...padding };
      for (const side of sides) {
        const size = side === "left" || side === "right" ? width : height;
        next[side] = Math.min(Math.round(amount), Math.floor(size / 2) - 20);
      }
      apply(next);
    },
  });

  return (
    <div
      className={styles.stack}
      onFocusCapture={() => selectedId === null && select(PADDING_ID)}
      onBlurCapture={() => selectedId === PADDING_ID && select(null)}
    >
      <Switch
        name="Same on all sides"
        checked={linked}
        onCheckedChange={(checked) => {
          setWantsSeparate(!checked);
          if (checked && !isEven) {
            apply({
              top: padding.top, right: padding.top, bottom: padding.top, left: padding.top,
            });
          }
        }}
      />
      {linked ? (
        <TextInput {...field("Padding, px", PADDING_SIDES)} />
      ) : (
        <TextInput
          inputsPerRow={2}
          inputs={PADDING_SIDES.map((side) => field(`${LABELS[side]}, px`, [side]))}
        />
      )}
      <p className={styles.note}>Text, logos and images stay inside this border.</p>
    </div>
  );
}
