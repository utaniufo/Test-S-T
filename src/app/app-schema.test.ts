import { describe, expect, it, vi } from "vitest";

// Path2D only exists in browsers; the schema merely imports modules that use it.
vi.stubGlobal("Path2D", class {});

const { appSchema } = await import("./app-schema");
const { FORMATS, createFormatElements, getFormat, relayoutElements } = await import("./formats");
const { createElement } = await import("./elements");
const { constrain, DEFAULT_PADDING, getBounds, scalePadding } = await import("./layout");
const { DESIGN_DEFAULTS, readGlassParams } = await import("./settings");
const { createFracture, cutDistance, MAX_DEPTH, MAX_PIECES } = await import("./glass/fracture");
const { getSweep, writePieces } = await import("./glass/motion");

describe("schema", () => {
  it("starts with the default format as the canvas size", () => {
    const format = getFormat(DESIGN_DEFAULTS["format.id"])!;
    expect(appSchema.canvas.size).toMatchObject({ width: format.width, height: format.height });
  });
});

describe("formats", () => {
  it("keeps every layer inside its artboard", () => {
    for (const format of FORMATS) {
      for (const element of createFormatElements(format).filter((item) => item.visible)) {
        expect(element.x, `${format.id}/${element.id}`).toBeGreaterThanOrEqual(0);
        expect(element.y, `${format.id}/${element.id}`).toBeGreaterThanOrEqual(0);
        expect(element.x + element.w, `${format.id}/${element.id}`).toBeLessThanOrEqual(format.width);
        expect(element.y + element.h, `${format.id}/${element.id}`).toBeLessThanOrEqual(format.height);
      }
    }
  });

  it("carries text and user-hidden layers across formats", () => {
    const from = getFormat("web-event")!;
    const to = getFormat("ig-square")!;
    const elements = createFormatElements(from).map((element) =>
      element.id === "title"
        ? { ...element, text: "My talk", weight: 700 }
        : element.id === "photo"
          ? { ...element, visible: false }
          : element,
    );
    const next = relayoutElements(elements, { ...from, format: from }, to, (item) => item.size);
    const byId = Object.fromEntries(next.map((element) => [element.id, element]));
    expect(byId.title).toMatchObject({ text: "My talk", weight: 700, x: to.slots.title!.x });
    expect(byId.photo!.visible).toBe(false);
  });
});

describe("padding", () => {
  it("leaves every standard layout untouched at the default padding", () => {
    const from = getFormat(DESIGN_DEFAULTS["format.id"])!;
    for (const format of FORMATS) {
      const padding = scalePadding(DEFAULT_PADDING, from, format);
      const bounds = getBounds(padding, format.width, format.height);
      for (const element of createFormatElements(format).filter((item) => item.visible)) {
        expect(constrain(element, bounds), `${format.id}/${element.id}`).toEqual(element);
      }
    }
  });

  it("keeps any layer inside, and never distorts logos or images", () => {
    const bounds = getBounds({ top: 100, right: 120, bottom: 140, left: 160 }, 1802, 930);
    for (const kind of ["text", "photo", "showtell", "image"] as const) {
      for (const [x, y, w, h] of [[-500, -500, 200, 100], [5000, 5000, 200, 100], [0, 0, 4000, 4000]]) {
        const aspect = kind === "showtell" ? 93 / 64 : 2;
        const locked = kind === "showtell" || kind === "image";
        const element = createElement({
          id: "a", kind, name: "a", x, y, w, h: locked ? w! / aspect : h, aspect: 2,
        });
        const next = constrain(element, bounds);
        expect(next.x).toBeGreaterThanOrEqual(bounds.left);
        expect(next.y).toBeGreaterThanOrEqual(bounds.top);
        expect(next.x + next.w).toBeLessThanOrEqual(bounds.right + 0.01);
        expect(next.y + next.h).toBeLessThanOrEqual(bounds.bottom + 0.01);
        if (locked) expect(next.w / next.h).toBeCloseTo(aspect, 3);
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
    for (const motion of ["sway", "wave", "break", "pulse"]) {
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
