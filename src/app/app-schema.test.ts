import { describe, expect, it, vi } from "vitest";

// Path2D only exists in browsers; the schema merely imports modules that use it.
vi.stubGlobal("Path2D", class {});

const { appSchema } = await import("./app-schema");
const { FORMATS, createFormatElements, getFormat, relayoutElements } = await import("./formats");
const { createElement, readElements } = await import("./elements");
const { constrain, DEFAULT_PADDING, getBounds } = await import("./layout");
const { DESIGN_DEFAULTS, readGlassParams } = await import("./settings");
const { createFracture, cutDistance, MAX_DEPTH, MAX_PIECES } = await import("./glass/fracture");
const { getPulseRings, getSweep, PULSE_REACH, writePieces } = await import("./glass/motion");

describe("schema", () => {
  it("starts with the default format as the canvas size", () => {
    const format = getFormat(DESIGN_DEFAULTS["format.id"])!;
    expect(appSchema.canvas.size).toMatchObject({ width: format.width, height: format.height });
  });

  it("has a pulse section and no text-only controls", () => {
    const sections = appSchema.base.panels.controls.sections;
    const pulse = sections.find((section) => section.id === "pulse");
    expect(pulse).toBeDefined();
    expect(Object.keys(pulse!.controls)).toEqual(
      expect.arrayContaining(["style", "size", "rings", "amount", "speed", "width", "shine", "center"]),
    );
    const motion = sections.find((section) => section.id === "motion")!;
    const style = motion.controls.style as { options: { value: string }[] };
    expect(style.options.map((option) => option.value)).not.toContain("pulse");
  });
});

describe("elements", () => {
  it("drops old text and logo layers when reading saved values", () => {
    const elements = readElements([
      { id: "title", kind: "text", name: "Title", text: "Hello", x: 0, y: 0, w: 100, h: 40 },
      { id: "showtell", kind: "showtell", name: "Logo", x: 0, y: 0, w: 100, h: 40 },
      { id: "pic", kind: "image", name: "Logo", image: `${"a".repeat(20)}.png`, x: 10, y: 20, w: 80, h: 80, aspect: 1 },
    ]);
    expect(elements).toHaveLength(1);
    expect(elements[0]).toMatchObject({ id: "pic", kind: "image", name: "Logo" });
  });
});

describe("formats", () => {
  it("starts every format empty", () => {
    for (const format of FORMATS) expect(createFormatElements(format)).toEqual([]);
  });

  it("scales picture layers across formats", () => {
    const from = getFormat("web-event")!;
    const to = getFormat("ig-square")!;
    const picture = createElement({
      id: "pic", kind: "image", name: "Logo", image: `${"a".repeat(20)}.png`,
      x: 100, y: 100, w: 200, h: 100, aspect: 2,
    });
    const [next] = relayoutElements([picture], from, to);
    expect(next.w / next.h).toBeCloseTo(2, 5);
    expect(next.x + next.w / 2).toBeCloseTo((picture.x + picture.w / 2) * (to.width / from.width), 3);
  });
});

describe("padding", () => {
  it("keeps any layer inside, and never distorts images", () => {
    const bounds = getBounds({ top: 100, right: 120, bottom: 140, left: 160 }, 1802, 930);
    for (const kind of ["photo", "image"] as const) {
      for (const [x, y, w, h] of [[-500, -500, 200, 100], [5000, 5000, 200, 100], [0, 0, 4000, 4000]]) {
        const locked = kind === "image";
        const element = createElement({ id: "a", kind, name: "a", x, y, w, h, aspect: 2 });
        const next = constrain(element, bounds);
        expect(next.x).toBeGreaterThanOrEqual(bounds.left);
        expect(next.y).toBeGreaterThanOrEqual(bounds.top);
        expect(next.x + next.w).toBeLessThanOrEqual(bounds.right + 0.01);
        expect(next.y + next.h).toBeLessThanOrEqual(bounds.bottom + 0.01);
        if (locked) expect(next.w / next.h).toBeCloseTo(2, 3);
      }
    }
  });
});

describe("fracture", () => {
  const size = { width: 1802, height: 930 };
  const params = (patch: Record<string, unknown>) =>
    readGlassParams({ ...DESIGN_DEFAULTS, ...patch }, size);

  it("reaches a valid piece everywhere, within the shader's loop limit", () => {
    for (const crack of ["shards", "impact", "rings", "reeded"]) {
      for (const pieces of [2, 16, 90]) {
        for (const seed of [1, 26, 500]) {
          const fracture = createFracture(
            params({ "glass.crack": crack, "glass.pieces": pieces, "glass.seed": seed }),
          );
          expect(fracture.pieces.length).toBeLessThanOrEqual(MAX_PIECES);
          for (let sample = 0; sample < 400; sample += 1) {
            const x = ((sample * 37) % 100) * 18.02;
            const y = ((sample * 61) % 100) * 9.3;
            let node = 0;
            let steps = 0;
            while (node >= 0) {
              const [a, b, c, arc, left, right] = fracture.nodes.slice(node * 8, node * 8 + 6);
              const distance = cutDistance({ a: a!, b: b!, c: c!, arc: arc === 1 }, x, y);
              node = distance < 0 ? left! : right!;
              steps += 1;
              expect(steps).toBeLessThanOrEqual(MAX_DEPTH + 2);
            }
            expect(fracture.pieces[-node - 1]).toBeDefined();
          }
        }
      }
    }
  });

  it("loops every movement without a jump", () => {
    for (const motion of ["sway", "wave", "break"]) {
      const glass = params({ "motion.style": motion, "motion.amount": 100, "motion.cycles": 2 });
      const fracture = createFracture(glass);
      const start = new Float32Array(MAX_PIECES * 12);
      const end = new Float32Array(MAX_PIECES * 12);
      writePieces(start, fracture.pieces, fracture.origin, glass, 0, 1200);
      writePieces(end, fracture.pieces, fracture.origin, glass, 0.99999, 1200);
      start.forEach((value, index) => expect(Math.abs(value - end[index]!)).toBeLessThan(0.05));
      expect(Math.abs(getSweep(glass, 0))).toBeGreaterThan(2);
    }
  });
});

describe("pulse", () => {
  const size = { width: 1802, height: 930 };
  const params = (patch: Record<string, unknown>) =>
    readGlassParams({ ...DESIGN_DEFAULTS, ...patch }, size);

  it("loops every pulse without a jump", () => {
    for (const style of ["smooth", "dynamic", "brisk", "steps"]) {
      for (const speed of [1, 3]) {
        for (const rings of [1, 4, 8]) {
          const glass = params({ "pulse.style": style, "pulse.speed": speed, "pulse.rings": rings });
          const start = getPulseRings(glass, 0, 1200);
          const end = getPulseRings(glass, 0.99999, 1200);
          for (let ring = 0; ring < rings; ring += 1) {
            const offset = ring * 4;
            // A ring that is fading out at the edge of its turn is invisible
            // on both sides of the seam, so only visible rings need to agree.
            if (start[offset]! <= 0.02 && end[offset]! <= 0.02) continue;
            // Amplitude and thickness must agree closely, the radius within a pixel;
            // the rocking phase only within its small own step at the seam.
            const tolerances = [0.02, 1, 0.02, 0.05];
            tolerances.forEach((tolerance, field) => {
              const index = offset + field;
              expect(Math.abs(start[index]! - end[index]!), `${style}/${speed}/${rings}#${index}`)
                .toBeLessThan(tolerance);
            });
          }
        }
      }
    }
  });

  it("sends rings outwards from the centre and stays inside the reach", () => {
    const glass = params({ "pulse.rings": 4, "pulse.speed": 1, "pulse.amount": 100 });
    const unit = 1200;
    for (const progress of [0, 0.2, 0.5, 0.9]) {
      const rings = getPulseRings(glass, progress, unit);
      const active = [0, 4, 8, 12].some((offset) => rings[offset]! > 0.1);
      expect(active).toBe(true);
      for (let i = 0; i < 4; i += 1) {
        expect(rings[i * 4]!).toBeGreaterThanOrEqual(0);
        expect(rings[i * 4 + 1]!).toBeLessThanOrEqual(PULSE_REACH * unit);
        expect(rings[i * 4 + 2]!).toBeGreaterThan(0);
      }
    }
  });

  it("reads the pulse centre from the settings, defaulting to the artboard centre", () => {
    const glass = params({});
    expect(glass.pulseCenterX).toBeCloseTo(size.width / 2, 3);
    expect(glass.pulseCenterY).toBeCloseTo(size.height / 2, 3);
    const shifted = params({ "pulse.center": { x: 0.5, y: -0.5 } });
    expect(shifted.pulseCenterX).toBeCloseTo(size.width * 0.75, 3);
    expect(shifted.pulseCenterY).toBeCloseTo(size.height * 0.25, 3);
  });
});
