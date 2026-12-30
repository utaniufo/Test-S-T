import { between, createRandom } from "../random";
import type { GlassParams, Rect } from "./params";

/**
 * Cracks are modelled the way glass actually breaks: every crack runs across one
 * piece and splits it in two. The result is a binary tree of cuts, which the
 * shader walks to find the piece under a pixel and its distance to each crack.
 *
 * A cut is a line (nx, ny, offset) or an arc (cx, cy, radius).
 */
export const MAX_PIECES = 96;
export const MAX_DEPTH = 22;

type Cut = { arc: boolean; a: number; b: number; c: number };
type Point = { x: number; y: number };
type Leaf = { points: Point[]; depth: number };

export type Piece = {
  cx: number;
  cy: number;
  /** Half extent used to normalise the lens curvature. */
  size: number;
  inside: boolean;
  /** Four stable random numbers in -1..1. */
  random: [number, number, number, number];
  /** Middle radius for ring pieces. */
  radius: number;
};

export type Fracture = {
  /** Two texels per node: cut (a, b, c, arc) and children (left, right). */
  nodes: Float32Array;
  nodeCount: number;
  pieces: Piece[];
  origin: Point;
};

type Tree = { cut: Cut; left: Tree | Leaf; right: Tree | Leaf };

const isLeaf = (node: Tree | Leaf): node is Leaf => "points" in node;

export function cutDistance(cut: Cut, x: number, y: number): number {
  return cut.arc
    ? Math.hypot(x - cut.a, y - cut.b) - cut.c
    : x * cut.a + y * cut.b - cut.c;
}

function lineThrough(point: Point, angle: number): Cut {
  const a = -Math.sin(angle);
  const b = Math.cos(angle);
  return { arc: false, a, b, c: point.x * a + point.y * b };
}

/** A gently bent crack: an arc of large radius that passes through the point. */
function bentCut(point: Point, angle: number, bend: number, span: number): Cut {
  if (Math.abs(bend) < 0.02) return lineThrough(point, angle);
  const radius = span / Math.abs(bend);
  const side = Math.sign(bend);
  return {
    arc: true,
    a: point.x - Math.sin(angle) * radius * side,
    b: point.y + Math.cos(angle) * radius * side,
    c: radius,
  };
}

function partition(points: readonly Point[], cut: Cut): [Point[], Point[]] {
  const negative: Point[] = [];
  const positive: Point[] = [];
  for (const point of points) {
    (cutDistance(cut, point.x, point.y) < 0 ? negative : positive).push(point);
  }
  return [negative, positive];
}

function centroid(points: readonly Point[]): Point {
  let x = 0;
  let y = 0;
  for (const point of points) {
    x += point.x;
    y += point.y;
  }
  const count = Math.max(1, points.length);
  return { x: x / count, y: y / count };
}

/** Direction of the longest extent of a piece. */
function longAxis(points: readonly Point[], center: Point): { angle: number; ratio: number } {
  let xx = 0;
  let yy = 0;
  let xy = 0;
  for (const point of points) {
    const dx = point.x - center.x;
    const dy = point.y - center.y;
    xx += dx * dx;
    yy += dy * dy;
    xy += dx * dy;
  }
  const spread = Math.sqrt((xx - yy) ** 2 + 4 * xy * xy);
  const major = xx + yy + spread;
  const minor = Math.max(1e-6, xx + yy - spread);
  return { angle: 0.5 * Math.atan2(2 * xy, xx - yy), ratio: Math.sqrt(major / minor) };
}

/** Balanced tree of ordered cuts, for rings and reeded strips. */
function balanced(points: Point[], cuts: readonly Cut[], depth: number): Tree | Leaf {
  if (cuts.length === 0) return { points, depth };
  const middle = cuts.length >> 1;
  const cut = cuts[middle]!;
  const [negative, positive] = partition(points, cut);
  return {
    cut,
    left: balanced(negative, cuts.slice(0, middle), depth + 1),
    right: balanced(positive, cuts.slice(middle + 1), depth + 1),
  };
}

function samplePoints(area: Rect, random: () => number): Point[] {
  const target = 5200;
  const step = Math.sqrt((area.w * area.h) / target);
  const columns = Math.max(2, Math.ceil(area.w / step));
  const rows = Math.max(2, Math.ceil(area.h / step));
  const points: Point[] = [];
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      points.push({
        x: area.x + ((column + random()) / columns) * area.w,
        y: area.y + ((row + random()) / rows) * area.h,
      });
    }
  }
  return points;
}

/** Keeps splitting the largest piece, so sizes vary but none dominates. */
function shatter(
  root: Leaf,
  pieces: number,
  span: number,
  curve: number,
  random: () => number,
): Tree | Leaf {
  const holder: { tree: Tree | Leaf } = { tree: root };
  type Slot = { leaf: Leaf; weight: number; replace: (tree: Tree) => void };
  const open: Slot[] = [
    { leaf: root, weight: root.points.length, replace: (tree) => (holder.tree = tree) },
  ];
  let count = 1;
  while (count < pieces && open.length > 0) {
    open.sort((left, right) => right.weight - left.weight);
    const slot = open.shift()!;
    const { points, depth } = slot.leaf;
    if (points.length < 14 || depth >= MAX_DEPTH - 1) continue;
    const center = centroid(points);
    const axis = longAxis(points, center);
    // Long pieces snap across; compact ones break in any direction.
    const freedom = axis.ratio > 2.1 ? 0.45 : 1.25;
    const angle = axis.angle + Math.PI / 2 + between(random, -freedom, freedom);
    const anchor = points[Math.floor(random() * points.length)]!;
    const pull = between(random, 0.12, 0.5);
    const through = {
      x: center.x + (anchor.x - center.x) * pull,
      y: center.y + (anchor.y - center.y) * pull,
    };
    const bend = between(random, -1, 1) * curve * 1.5;
    const cut = bentCut(through, angle, bend, span);
    const [negative, positive] = partition(points, cut);
    if (Math.min(negative.length, positive.length) < 5) {
      slot.weight *= 0.6;
      if (slot.weight > 8) open.push(slot);
      continue;
    }
    const left: Leaf = { points: negative, depth: depth + 1 };
    const right: Leaf = { points: positive, depth: depth + 1 };
    const tree: Tree = { cut, left, right };
    slot.replace(tree);
    // The random factor is what leaves a few big plates among small splinters.
    open.push(
      {
        leaf: left,
        weight: negative.length * between(random, 0.35, 1.3),
        replace: (next) => (tree.left = next),
      },
      {
        leaf: right,
        weight: positive.length * between(random, 0.35, 1.3),
        replace: (next) => (tree.right = next),
      },
    );
    count += 1;
  }
  return holder.tree;
}

/** Spokes from the point of impact, joined by short chords like a spider web. */
function impact(
  root: Leaf,
  origin: Point,
  pieces: number,
  span: number,
  curve: number,
  random: () => number,
): Tree | Leaf {
  const spokes = Math.max(5, Math.min(22, Math.round(Math.sqrt(pieces) * 2.1)));
  // Every spoke yields one piece per ring plus the outer remainder.
  const rings = Math.max(1, Math.min(Math.floor(MAX_PIECES / spokes), Math.round(pieces / spokes)) - 1);
  const angles = Array.from(
    { length: spokes },
    (_, index) => ((index + between(random, -0.36, 0.36)) / spokes) * Math.PI * 2,
  ).sort((left, right) => left - right);

  const chords = (points: Point[], depth: number, middle: number, level: number): Tree | Leaf => {
    if (level >= rings || points.length < 12 || depth >= MAX_DEPTH - 1) return { points, depth };
    const reach = span * 0.62;
    const radius = reach * Math.pow((level + 1) / (rings + 0.6), 1.55) * between(random, 0.78, 1.25);
    const tangent = middle + Math.PI / 2 + between(random, -0.32, 0.32);
    const through = {
      x: origin.x + Math.cos(middle) * radius,
      y: origin.y + Math.sin(middle) * radius,
    };
    let cut = bentCut(through, tangent, between(random, 0.1, 1) * curve * 1.4, span);
    if (cutDistance(cut, origin.x, origin.y) > 0) {
      cut = lineThrough(through, tangent);
      if (cutDistance(cut, origin.x, origin.y) > 0) cut = { ...cut, a: -cut.a, b: -cut.b, c: -cut.c };
    }
    const [near, far] = partition(points, cut);
    return {
      cut,
      left: { points: near, depth: depth + 1 },
      right: chords(far, depth + 1, middle, level + 1),
    };
  };

  // Each split separates neighbouring wedges with one line through the origin.
  const wedges = (points: Point[], from: number, to: number, depth: number): Tree | Leaf => {
    if (to - from === 1) {
      const start = angles[from % spokes]! + (from >= spokes ? Math.PI * 2 : 0);
      const end = angles[to % spokes]! + (to >= spokes ? Math.PI * 2 : 0);
      return chords(points, depth, (start + end) / 2, 0);
    }
    const middle = (from + to) >> 1;
    const angle = angles[middle % spokes]!;
    const cut = lineThrough(origin, angle);
    const [negative, positive] = partition(points, cut);
    return {
      cut,
      left: wedges(negative, from, middle, depth + 1),
      right: wedges(positive, middle, to, depth + 1),
    };
  };

  // Two half planes first, so every later wedge is narrower than 180 degrees.
  const half = angles.findIndex((angle) => angle > angles[0]! + Math.PI);
  const split = half < 0 ? spokes >> 1 : half;
  const first = lineThrough(origin, angles[0]!);
  angles[split] = angles[0]! + Math.PI;
  const [negative, positive] = partition(root.points, first);
  return {
    cut: first,
    left: wedges(negative, split, spokes, 1),
    right: wedges(positive, 0, split, 1),
  };
}

function rings(
  root: Leaf,
  origin: Point,
  pieces: number,
  area: Rect,
  random: () => number,
): Tree | Leaf {
  const corners = [
    [area.x, area.y],
    [area.x + area.w, area.y],
    [area.x, area.y + area.h],
    [area.x + area.w, area.y + area.h],
  ].map(([x, y]) => Math.hypot(x! - origin.x, y! - origin.y));
  const reach = Math.max(...corners);
  const count = Math.max(2, Math.min(40, Math.round(pieces * 0.4)));
  const widths = Array.from({ length: count + 1 }, () => between(random, 0.55, 1.45));
  const total = widths.reduce((sum, width) => sum + width, 0);
  let radius = 0;
  const cuts = widths.slice(0, count).map((width): Cut => {
    radius += (width / total) * reach;
    return { arc: true, a: origin.x, b: origin.y, c: radius };
  });
  return balanced(root.points, cuts, 0);
}

function reeded(root: Leaf, pieces: number, area: Rect, angle: number, curve: number): Tree | Leaf {
  const count = Math.max(2, Math.min(MAX_PIECES - 1, pieces));
  const a = Math.cos(angle);
  const b = Math.sin(angle);
  const center = { x: area.x + area.w / 2, y: area.y + area.h / 2 };
  const reach = (Math.abs(a) * area.w + Math.abs(b) * area.h) / 2;
  // Curved reeds share a far-away centre, so they bow without ever crossing.
  const radius = curve > 0.02 ? (reach * 3) / curve : 0;
  const cuts = Array.from({ length: count - 1 }, (_, index): Cut => {
    const offset = -reach + ((index + 1) / count) * reach * 2;
    return radius > 0
      ? { arc: true, a: center.x - a * radius, b: center.y - b * radius, c: radius + offset }
      : { arc: false, a, b, c: center.x * a + center.y * b + offset };
  });
  return balanced(root.points, cuts, 0);
}

function shapeDistance(params: GlassParams, x: number, y: number): number {
  const { region } = params;
  const dx = Math.abs(x - region.x - region.w / 2) / (region.w / 2);
  const dy = Math.abs(y - region.y - region.h / 2) / (region.h / 2);
  return params.shape === "ellipse" ? Math.hypot(dx, dy) : Math.max(dx, dy);
}

export function getOrigin(params: GlassParams): Point {
  return {
    x: params.region.x + params.region.w * params.impactX,
    y: params.region.y + params.region.h * params.impactY,
  };
}

export function createFracture(params: GlassParams): Fracture {
  const random = createRandom(params.seed);
  const origin = getOrigin(params);
  const broken = params.coverage === "area" && params.edge === "shards";
  // Break a larger sheet than the visible area, so the outline is made of cracks.
  const bleed = broken ? 0.3 : 0.06;
  const area: Rect = {
    x: params.region.x - params.region.w * bleed,
    y: params.region.y - params.region.h * bleed,
    w: params.region.w * (1 + bleed * 2),
    h: params.region.h * (1 + bleed * 2),
  };
  const span = Math.hypot(area.w, area.h);
  const root: Leaf = { points: samplePoints(area, random), depth: 0 };
  const pieces = Math.max(2, Math.min(MAX_PIECES - 6, Math.round(params.pieces)));

  let tree: Tree | Leaf;
  switch (params.crack) {
    case "impact":
      tree = impact(root, origin, pieces, span, params.curve, random);
      break;
    case "rings":
      tree = rings(root, origin, pieces, area, random);
      break;
    case "reeded":
      tree = reeded(root, pieces, area, params.angle, params.curve);
      break;
    default:
      tree = shatter(root, pieces, span, params.curve, random);
  }

  const cuts: Cut[] = [];
  const children: [number, number][] = [];
  const output: Piece[] = [];

  const addPiece = (leaf: Leaf): number => {
    const center = leaf.points.length > 0 ? centroid(leaf.points) : origin;
    let extent = 0;
    let radius = 0;
    let nearest = Number.POSITIVE_INFINITY;
    let farthest = 0;
    for (const point of leaf.points) {
      extent = Math.max(extent, Math.hypot(point.x - center.x, point.y - center.y));
      const distance = Math.hypot(point.x - origin.x, point.y - origin.y);
      radius += distance;
      nearest = Math.min(nearest, distance);
      farthest = Math.max(farthest, distance);
    }
    const isRing = params.crack === "rings";
    const isReed = params.crack === "reeded";
    const reedWidth =
      (Math.abs(Math.cos(params.angle)) * area.w + Math.abs(Math.sin(params.angle)) * area.h) /
      Math.max(2, pieces) / 2;
    const jitter = between(random, -0.12, 0.2);
    output.push({
      cx: center.x,
      cy: center.y,
      size: Math.max(6, isRing ? (farthest - nearest) / 2 : isReed ? reedWidth : extent),
      radius: leaf.points.length > 0 ? radius / leaf.points.length : 0,
      inside:
        leaf.points.length > 0 &&
        (!broken || shapeDistance(params, center.x, center.y) < 1 + jitter),
      random: [random() * 2 - 1, random() * 2 - 1, random() * 2 - 1, random() * 2 - 1],
    });
    return -output.length;
  };

  const visit = (node: Tree | Leaf): number => {
    if (isLeaf(node)) return addPiece(node);
    const index = cuts.push(node.cut) - 1;
    children.push([0, 0]);
    children[index] = [visit(node.left), visit(node.right)];
    return index;
  };
  if (isLeaf(tree)) {
    // A single uncut sheet still needs one node: put a cut far outside the art.
    tree = {
      cut: { arc: false, a: 1, b: 0, c: area.x + area.w + span * 10 },
      left: tree,
      right: { points: [], depth: 1 },
    };
  }
  visit(tree);

  const nodes = new Float32Array(cuts.length * 8);
  cuts.forEach((cut, index) => {
    nodes.set([cut.a, cut.b, cut.c, cut.arc ? 1 : 0], index * 8);
    nodes.set([children[index]![0], children[index]![1], 0, 0], index * 8 + 4);
  });
  return { nodes, nodeCount: cuts.length, pieces: output, origin };
}
