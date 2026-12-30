# Plan: Remove all text layers; identity pulse glass effect

## Goal

1. The app becomes an effect generator: **no text layers, no built-in logos, no captions**.
   Only an appended image layer the user adds (e.g. a logo) stays as an object on the artboard.
2. Every glass effect supports the identity idea: **glass radiating from the centre of the
   artboard in pulsing rings, like sound waves**, with controls for pulse style (smooth ↔
   dynamic), wave size, ring count, pulse size and pulse speed.
3. Publish: commit + push to `main` → GitHub Pages workflow deploys.

## Decisions

- `SceneElement` loses the text fields (`text`, `size`, `weight`, `lineHeight`, `letterSpacing`,
  `align`, `valign`) and the `text` / `showtell` / `epam` kinds. Kinds: `photo` (uploaded
  picture) and `image`. `readElements` silently drops old kinds, so saved templates and
  workspace still load.
- Templates in `/templates` are rewritten: text/logo layers removed, `art.quiet` removed,
  new pulse keys added with defaults.
- `layout.ts` loses the text measurement (`TextMeasure`, `fitTextSize`) and the matching
  constrain branch; `elements.ts` loses tracking helpers and `TEXT_WEIGHTS`.
- Shader: new uniforms `uPulse` (4 vec4 = rings × [phase, amplitude, radius, width]) and
  `uPulseCenter` (artboard px, default = region centre). Each ring is a travelling gaussian
  wave in distance from the centre that damps with distance; phase = `progress * cycles * 2π`.
  A ring bends the normal radially (refraction + highlight/shade), opens a hairline gap, and
  adds a faint bright rim, so it reads as glass waves without any artwork behind it.
- `motion.ts` gains the pure function `getPulseRings(params, progress, unit)` so the loop
  continuity is unit-tested; `shader.ts` and `engine.ts` only apply uniforms (no rebuild per
  drag).
- Settings (`settings.ts`):
  - new: `pulse.style` ("smooth" | "dynamic" | "brisk" | "steps"), `pulse.size` 20–220 (%),
    `pulse.rings` 1–8, `pulse.amount` 0–100, `pulse.speed` 1–6, `pulse.width` (%),
    `pulse.shine` (%); removed `art.quiet`; removed `motion.style` "pulse" option.
  - Pulse defaults: style `smooth`, size 60, rings 4, amount 55, speed 2, width 30, shine 60.
- Schema: new "Pulse" section after "Glass"; Pattern loses the "Clear behind text" slider;
  Colors ink label becomes "Logos"; Motion keeps Sway / Wave / Break and still.
- Actions: `randomize` randomizes pulse settings too; theme/fill logic unchanged.
- UI: `layers-editor` loses text/photo/text creation, inspector text branch, double-click
  text editing; `editor-overlay` loses the inline text editor and Enter-to-edit; `scene-canvas`
  and `export-frame` drop font loading and ink boxes; `app-composition` unchanged modules.

## Verification

- `npm run typecheck` (if Node available), unit tests for pulse loop continuity and schema.
- Push → watch GitHub Actions run until the Pages deploy is green.
