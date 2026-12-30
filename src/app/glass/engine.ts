import { drawArt, getArtRect } from "./art";
import { createFracture, MAX_PIECES, type Fracture } from "./fracture";
import {
  getArtShift,
  getOpening,
  getPulseRings,
  getPulseThickness,
  getSweep,
  writePieces,
} from "./motion";
import { MAX_PULSE_RINGS, MAX_QUIET, type GlassParams } from "./params";
import { FRAGMENT_SHADER, VERTEX_SHADER } from "./shader";

const CRACK_INDEX = { shards: 0, impact: 1, rings: 2, reeded: 3 } as const;
const PULSE_INDEX = { smooth: 0, dynamic: 1, brisk: 2, steps: 3 } as const;
const UNIFORMS = [
  "uArt", "uNodes", "uPieces", "uSize", "uPixels", "uArtRect", "uRegion", "uOrigin",
  "uBackground", "uArtColor", "uArtShift", "uTexel", "uUnit", "uRefraction", "uBevel",
  "uDispersion", "uGap", "uFrost", "uShine", "uSoftness", "uSweep", "uLight", "uReed",
  "uCrack", "uMask", "uEllipse", "uQuiet", "uQuietCount", "uQuietAmount",
  "uPulse", "uPulseCount", "uPulseCenter", "uPulseSize", "uPulseStyle",
] as const;
type UniformName = (typeof UNIFORMS)[number];

export type GlassEngine = {
  canvas: HTMLCanvasElement;
  render(params: GlassParams, progress: number, width: number, height: number): void;
  dispose(): void;
};

export function hexToRgb(hex: string): [number, number, number] {
  const value = /^#?([0-9a-f]{6})/i.exec(hex)?.[1] ?? "000000";
  const number = Number.parseInt(value, 16);
  return [(number >> 16) / 255, ((number >> 8) & 255) / 255, (number & 255) / 255];
}

function compile(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type)!;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) {
    throw new Error(`Glass shader failed: ${gl.getShaderInfoLog(shader) ?? "unknown error"}`);
  }
  return shader;
}

function createDataTexture(gl: WebGL2RenderingContext): WebGLTexture {
  const texture = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, texture);
  for (const [name, value] of [
    [gl.TEXTURE_MIN_FILTER, gl.NEAREST],
    [gl.TEXTURE_MAG_FILTER, gl.NEAREST],
    [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
    [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
  ] as const) gl.texParameteri(gl.TEXTURE_2D, name, value);
  return texture;
}

/**
 * One retained WebGL2 context. Crack geometry and the artwork texture are only
 * rebuilt when an input they depend on changes; the rest are plain uniforms.
 */
export function createGlassEngine(canvas = document.createElement("canvas")): GlassEngine {
  const context = canvas.getContext("webgl2", {
    alpha: true,
    antialias: false,
    premultipliedAlpha: true,
    preserveDrawingBuffer: true,
  });
  if (!context) throw new Error("This browser does not support WebGL 2, which the glass effect needs.");
  const gl = context;

  const artCanvas = document.createElement("canvas");
  const artContext = artCanvas.getContext("2d")!;
  const pieceData = new Float32Array(MAX_PIECES * 12);
  let fracture: Fracture | null = null;
  let fractureKey = "";
  let artKey = "";
  let texel = 1;
  let program!: WebGLProgram;
  let uniforms!: Record<UniformName, WebGLUniformLocation | null>;
  let artTexture!: WebGLTexture;
  let nodeTexture!: WebGLTexture;
  let pieceTexture!: WebGLTexture;
  const maxTexture = Math.min(4096, gl.getParameter(gl.MAX_TEXTURE_SIZE) as number);

  function setup(): void {
    program = gl.createProgram()!;
    const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
    const fragment = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) {
      throw new Error(`Glass shader failed to link: ${gl.getProgramInfoLog(program) ?? ""}`);
    }
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    uniforms = Object.fromEntries(
      UNIFORMS.map((name) => [name, gl.getUniformLocation(program, name)]),
    ) as typeof uniforms;
    artTexture = createDataTexture(gl);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    nodeTexture = createDataTexture(gl);
    pieceTexture = createDataTexture(gl);
    fractureKey = "";
    artKey = "";
  }
  setup();

  const onLost = (event: Event) => event.preventDefault();
  canvas.addEventListener("webglcontextlost", onLost);
  canvas.addEventListener("webglcontextrestored", setup);

  function updateFracture(params: GlassParams): Fracture {
    const key = JSON.stringify([
      params.width, params.height, params.region, params.coverage, params.edge, params.shape,
      params.crack, params.seed, params.pieces, params.curve, params.impactX, params.impactY,
      params.angle,
    ]);
    if (fracture && key === fractureKey) return fracture;
    fracture = createFracture(params);
    fractureKey = key;
    gl.bindTexture(gl.TEXTURE_2D, nodeTexture);
    gl.texImage2D(
      gl.TEXTURE_2D, 0, gl.RGBA32F, fracture.nodeCount * 2, 1, 0, gl.RGBA, gl.FLOAT, fracture.nodes,
    );
    return fracture;
  }

  function updateArt(params: GlassParams, pixelScale: number): void {
    const rect = getArtRect(params);
    const limit = maxTexture / Math.max(rect.w, rect.h);
    // Steps of 0.5 keep canvas zoom from re-rasterising the artwork constantly.
    const scale = Math.min(limit, Math.max(1, Math.ceil(pixelScale * 2) / 2));
    const key = JSON.stringify([
      params.width, params.height, params.region, params.artSource, params.artFill,
      params.artScale, params.artX, params.artY, params.artRotation, params.artScatter,
      params.strokeWidth, params.artScatter > 0 ? params.seed : 0, scale,
    ]);
    if (key === artKey) return;
    artKey = key;
    texel = scale;
    const width = Math.max(1, Math.round(rect.w * scale));
    const height = Math.max(1, Math.round(rect.h * scale));
    if (artCanvas.width !== width || artCanvas.height !== height) {
      artCanvas.width = width;
      artCanvas.height = height;
    }
    drawArt(artContext, params, scale);
    gl.bindTexture(gl.TEXTURE_2D, artTexture);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, artCanvas);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.generateMipmap(gl.TEXTURE_2D);
  }

  return {
    canvas,
    render(params, progress, width, height) {
      if (gl.isContextLost()) return;
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      const bufferWidth = gl.drawingBufferWidth;
      const bufferHeight = gl.drawingBufferHeight;
      const unit = Math.sqrt(params.region.w * params.region.h);
      const cracks = updateFracture(params);
      updateArt(params, bufferWidth / params.width);

      writePieces(pieceData, cracks.pieces, cracks.origin, params, progress, unit);
      gl.bindTexture(gl.TEXTURE_2D, pieceTexture);
      gl.texImage2D(
        gl.TEXTURE_2D, 0, gl.RGBA32F, MAX_PIECES * 3, 1, 0, gl.RGBA, gl.FLOAT, pieceData,
      );

      gl.viewport(0, 0, bufferWidth, bufferHeight);
      gl.disable(gl.BLEND);
      gl.useProgram(program);
      [artTexture, nodeTexture, pieceTexture].forEach((texture, index) => {
        gl.activeTexture(gl.TEXTURE0 + index);
        gl.bindTexture(gl.TEXTURE_2D, texture);
      });
      gl.activeTexture(gl.TEXTURE0);

      const u = uniforms;
      const art = getArtRect(params);
      const shift = getArtShift(params, progress, unit);
      const mask =
        params.coverage === "full" ? 0 : params.edge === "soft" ? 1 : params.edge === "clean" ? 2 : 3;
      gl.uniform1i(u.uArt, 0);
      gl.uniform1i(u.uNodes, 1);
      gl.uniform1i(u.uPieces, 2);
      gl.uniform2f(u.uSize, params.width, params.height);
      gl.uniform2f(u.uPixels, bufferWidth, bufferHeight);
      gl.uniform4f(u.uArtRect, art.x, art.y, art.w, art.h);
      gl.uniform4f(u.uRegion, params.region.x, params.region.y, params.region.w, params.region.h);
      gl.uniform2f(u.uOrigin, cracks.origin.x, cracks.origin.y);
      gl.uniform3fv(u.uBackground, hexToRgb(params.background));
      gl.uniform4f(u.uArtColor, ...hexToRgb(params.artColor), params.artOpacity);
      gl.uniform2f(u.uArtShift, shift.x, shift.y);
      gl.uniform1f(u.uTexel, texel);
      gl.uniform1f(u.uUnit, unit);
      gl.uniform1f(u.uRefraction, params.refraction);
      gl.uniform1f(u.uBevel, params.bevel * unit * 0.045);
      gl.uniform1f(u.uDispersion, params.dispersion);
      gl.uniform1f(u.uGap, (params.gap * 0.022 + getOpening(params, progress) * 0.03) * unit);
      gl.uniform1f(u.uFrost, params.frost);
      gl.uniform1f(u.uShine, params.shine);
      gl.uniform1f(u.uSoftness, params.softness);
      gl.uniform1f(u.uSweep, getSweep(params, progress));
      gl.uniform2f(u.uLight, Math.cos(params.lightAngle), Math.sin(params.lightAngle));
      gl.uniform2f(u.uReed, Math.cos(params.angle), Math.sin(params.angle));
      gl.uniform1i(u.uCrack, CRACK_INDEX[params.crack]);
      gl.uniform1i(u.uMask, mask);
      gl.uniform1i(u.uEllipse, params.shape === "ellipse" ? 1 : 0);
      const quiet = params.quiet.slice(0, MAX_QUIET);
      if (quiet.length) gl.uniform4fv(u.uQuiet, quiet.flatMap((box) => [box.x, box.y, box.w, box.h]));
      gl.uniform1i(u.uQuietCount, quiet.length);
      gl.uniform1f(u.uQuietAmount, params.quietAmount);
      const pulseThickness = getPulseThickness(params, unit);
      gl.uniform4fv(u.uPulse, getPulseRings(params, progress, unit));
      gl.uniform1i(
        u.uPulseCount,
        Math.max(0, Math.min(MAX_PULSE_RINGS, Math.round(params.pulseRings))),
      );
      gl.uniform2f(u.uPulseCenter, params.pulseCenterX, params.pulseCenterY);
      // Radius of the wave pattern inside a ring: not coarser than the ring
      // itself, so at least one whole wave always fits inside it (as the ring
      // grows, crests stretch out with it).
      gl.uniform1f(u.uPulseSize, Math.max(unit * 0.01, pulseThickness));
      gl.uniform1i(u.uPulseStyle, PULSE_INDEX[params.pulseStyle]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    dispose() {
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", setup);
      gl.deleteTexture(artTexture);
      gl.deleteTexture(nodeTexture);
      gl.deleteTexture(pieceTexture);
      gl.deleteProgram(program);
    },
  };
}
