import type * as React from "react";
import type { ToolcraftCommand, ToolcraftState } from "@/toolcraft/runtime";
import { THEMES, type FillStyle, type ThemeId } from "./brand";
import { readElements } from "./elements";
import { relayoutElements, type Format } from "./formats";
import { between, createRandom } from "./random";
import { constrain, getBounds, readPadding, scalePadding, type Padding } from "./layout";
import { readText, type DesignTarget, type DesignValues } from "./settings";

type Dispatch = React.Dispatch<ToolcraftCommand>;
type Patch = Partial<Record<DesignTarget, unknown>>;

/** Applies values, artboard size and duration together, as one undo step. */
export function applyDesign(
  state: ToolcraftState,
  dispatch: Dispatch,
  design: { values: Patch; width: number; height: number; durationSeconds?: number },
): void {
  const wasPlaying = state.timeline.isPlaying;
  dispatch({
    type: "settings.apply",
    settings: {
      assets: state.mediaAssets,
      canvas: { mode: "finite", size: { width: design.width, height: design.height, unit: "px" } },
      timeline: {
        currentTimeSeconds: state.timeline.currentTimeSeconds,
        durationSeconds: design.durationSeconds ?? state.timeline.durationSeconds,
        expanded: state.timeline.expanded,
        isLooping: state.timeline.isLooping,
        isPlaying: false,
      },
      values: design.values as DesignValues,
    },
  });
  if (wasPlaying) dispatch({ type: "timeline.setPlaying", isPlaying: true });
}

export function switchFormat(state: ToolcraftState, dispatch: Dispatch, format: Format): void {
  const { width, height } = state.canvas.size;
  const padding = scalePadding(readPadding(state.values["layout.padding"]), { width, height }, format);
  const bounds = getBounds(padding, format.width, format.height);
  const elements = relayoutElements(
    readElements(state.values["layout.elements"]),
    { width, height },
    format,
  ).map((element) => constrain(element, bounds));
  applyDesign(state, dispatch, {
    width: format.width,
    height: format.height,
    values: {
      "format.id": format.id,
      "layout.elements": elements,
      "layout.padding": padding,
      "area.x": format.area.x,
      "area.y": format.area.y,
      "area.w": format.area.w,
      "area.h": format.area.h,
    },
  });
}

/** Changes the padding and pulls every layer back inside it, as one undo step. */
export function applyPadding(state: ToolcraftState, dispatch: Dispatch, padding: Padding): void {
  const { width, height } = state.canvas.size;
  const bounds = getBounds(padding, width, height);
  dispatch({
    type: "controls.apply",
    label: "Padding",
    values: {
      "layout.padding": padding,
      "layout.elements": readElements(state.values["layout.elements"]).map((element) =>
        constrain(element, bounds),
      ),
    },
  });
}

export function applyTheme(state: ToolcraftState, dispatch: Dispatch, id: ThemeId): void {
  const theme = THEMES[id];
  const fill = readText(state.values, "art.fill") as FillStyle;
  dispatch({
    type: "controls.apply",
    label: `${theme.label} theme`,
    values: {
      "style.theme": id,
      "appearance.background": theme.background,
      "style.ink": theme.ink,
      "art.color": theme.pattern[fill],
    },
  });
}

export function applyFill(state: ToolcraftState, dispatch: Dispatch, fill: FillStyle): void {
  const theme = THEMES[readText(state.values, "style.theme") as ThemeId] ?? THEMES.yellow;
  dispatch({
    type: "controls.apply",
    label: `${fill === "solid" ? "Solid" : "Outline"} pattern`,
    values: { "art.fill": fill, "art.color": theme.pattern[fill] },
  });
}

/** Tuned ranges per crack style, so random results stay on brand. */
export function createRandomPattern(seed: number): Patch {
  const random = createRandom(seed);
  const pick = <T,>(items: readonly T[]): T => items[Math.floor(random() * items.length)]!;
  const round = (min: number, max: number) => Math.round(between(random, min, max));
  const position = (reach: number) => ({
    x: Math.round(between(random, -reach, reach) * 100) / 100,
    y: Math.round(between(random, -reach, reach) * 100) / 100,
  });
  const crack = pick(["shards", "shards", "shards", "impact", "impact", "rings", "reeded"] as const);
  const source = pick(["logo", "logo", "logo", "show", "tell", "ampersand"] as const);
  const pieces = { shards: [7, 34], impact: [18, 58], rings: [10, 34], reeded: [7, 26] }[crack];
  const pulseStyle = pick(["smooth", "smooth", "dynamic", "dynamic", "brisk", "steps"] as const);
  const pulseSize = pulseStyle === "steps" ? round(30, 70) : pulseStyle === "dynamic" ? round(25, 75) : round(45, 90);
  return {
    "glass.seed": 1 + Math.floor(random() * 999),
    "glass.crack": crack,
    "glass.pieces": round(pieces[0]!, pieces[1]!),
    "glass.curve": round(crack === "reeded" ? 0 : 15, crack === "reeded" ? 60 : 85),
    "glass.impact": position(crack === "rings" ? 1 : 0.7),
    "glass.angle": round(-50, 50),
    "glass.refraction": round(30, crack === "reeded" ? 60 : 75),
    "glass.misalign": round(18, crack === "shards" ? 70 : 48),
    "glass.bevel": round(20, 60),
    "glass.dispersion": round(25, 75),
    "glass.gap": random() < 0.7 ? 0 : round(5, 25),
    "glass.frost": random() < 0.75 ? 0 : round(10, 45),
    "glass.shine": round(45, 80),
    "glass.light": round(-130, -20),
    "pulse.style": pulseStyle,
    "pulse.size": pulseSize,
    "pulse.rings": round(2, 6),
    "pulse.amount": round(40, 90),
    "pulse.speed": round(1, 4),
    "pulse.width": round(15, 70),
    "pulse.shine": round(40, 85),
    "pulse.center": position(0.6),
    "art.source": source,
    "art.scale": source === "logo" ? round(75, 150) : source === "ampersand" ? round(60, 95) : round(80, 125),
    "art.position": position(0.35),
    "art.rotation": round(-18, 18),
    "art.scatter": random() < 0.6 ? 0 : round(10, 55),
  };
}

export function randomize(dispatch: Dispatch): void {
  dispatch({
    type: "controls.apply",
    label: "Randomize pattern",
    values: createRandomPattern(1 + Math.floor(Math.random() * 1e6)),
  });
}

export function newCracks(dispatch: Dispatch): void {
  dispatch({
    type: "controls.apply",
    label: "New cracks",
    values: { "glass.seed": 1 + Math.floor(Math.random() * 999) },
  });
}
