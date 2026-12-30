import { MAX_QUIET } from "./params";
import { MAX_DEPTH } from "./fracture";

export const VERTEX_SHADER = `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

/**
 * Glass model, per pixel:
 *  1. Walk the crack tree: which piece is this, how far is each of its edges.
 *  2. Build the surface normal: piece tilt + slight lens belly + ground bevels.
 *  3. Refract through a thin plate, once per wavelength (Cauchy dispersion).
 *  4. Add light: plate shading, a softbox reflection, bevel glints, crack lines.
 *  5. Un-composite from the background, so the layer stays truly transparent.
 */
export const FRAGMENT_SHADER = `#version 300 es
precision highp float;
precision highp int;

uniform sampler2D uArt;
uniform sampler2D uNodes;   // 2 texels per cut
uniform sampler2D uPieces;  // 3 texels per piece
uniform vec2 uSize;         // artboard, px
uniform vec2 uPixels;       // backing store, px
uniform vec4 uArtRect;      // artwork texture in artboard px
uniform vec4 uRegion;
uniform vec2 uOrigin;
uniform vec3 uBackground;
uniform vec4 uArtColor;     // rgb, opacity
uniform vec2 uArtShift;
uniform float uTexel;       // artwork texels per artboard px
uniform float uUnit;        // reference length, px
uniform float uRefraction;
uniform float uBevel;       // px
uniform float uDispersion;
uniform float uGap;         // px
uniform float uFrost;
uniform float uShine;
uniform float uSoftness;
uniform float uSweep;       // softbox offset, or 99 when parked
uniform vec2 uLight;
uniform vec2 uReed;
uniform int uCrack;         // 0 shards, 1 impact, 2 rings, 3 reeded
uniform int uMask;          // 0 none, 1 soft, 2 clean, 3 shards
uniform int uEllipse;
uniform vec4 uQuiet[${MAX_QUIET}]; // boxes where the lettering steps back
uniform int uQuietCount;
uniform float uQuietAmount;
out vec4 outColor;

const int WAVES = 14;

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
             mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y) * 2.0 - 1.0;
}
float art(vec2 p, float lod) {
  vec2 uv = (p - uArtRect.xy) / uArtRect.zw;
  if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return 0.0;
  return textureLod(uArt, uv, lod).r;
}
// Smooth overlapping response curves for t: 0 = red end, 1 = violet end.
vec3 spectrum(float t) {
  vec3 d = (vec3(t) - vec3(0.17, 0.5, 0.83)) / 0.23;
  return exp(-d * d);
}
// How much lettering survives at p: 1 in the open, less next to text and logos.
float lettering(vec2 p) {
  float open_ = 1.0;
  float reach = uUnit * 0.14;
  for (int i = 0; i < uQuietCount; i++) {
    vec4 box = uQuiet[i];
    vec2 q = max(abs(p - box.xy - box.zw * 0.5) - box.zw * 0.5, 0.0);
    float near = 1.0 - smoothstep(0.0, reach, length(q) - uUnit * 0.006);
    open_ *= 1.0 - near * near;
  }
  float near = 1.0 - open_;
  return 1.0 - near * uQuietAmount;
}
float regionDistance(vec2 p) {
  vec2 half_ = uRegion.zw * 0.5;
  vec2 q = abs(p - uRegion.xy - half_);
  if (uEllipse == 1) {
    float k = length(q / half_);
    return (k - 1.0) * min(half_.x, half_.y);
  }
  vec2 e = q - half_;
  return length(max(e, 0.0)) + min(max(e.x, e.y), 0.0);
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, uPixels.y - gl_FragCoord.y) * uSize / uPixels;
  float px = uSize.x / uPixels.x;

  float mask = 1.0;
  if (uMask == 1 || uMask == 2) {
    float edge = regionDistance(p);
    float feather = uMask == 1 ? max(1.0, uSoftness * min(uRegion.z, uRegion.w) * 0.5) : px;
    mask = uMask == 1 ? 1.0 - smoothstep(-feather, 0.0, edge) : 1.0 - smoothstep(-px, px, edge);
    if (mask <= 0.0) { outColor = vec4(0.0); return; }
  }

  // Real cracks are never ruler-straight.
  vec2 wobble = vec2(noise(p / uUnit * 9.0), noise(p / uUnit * 9.0 + 31.7)) * uUnit * 0.0022
              + vec2(noise(p / uUnit * 46.0 + 7.0), noise(p / uUnit * 46.0 + 71.0)) * uUnit * 0.0006;
  if (uCrack > 1) wobble *= 0.0;
  vec2 w = p + wobble;

  // 1. Find the piece. Every ancestor cut bounds it, so bevels add up at corners.
  float nearest = 1e9;
  vec2 slope = vec2(0.0);
  vec2 edgeNormal = vec2(0.0);
  float bevelWidth = max(uBevel, 0.001);
  int node = 0;
  for (int i = 0; i < ${MAX_DEPTH + 2}; i++) {
    vec4 cut = texelFetch(uNodes, ivec2(node * 2, 0), 0);
    vec2 next = texelFetch(uNodes, ivec2(node * 2 + 1, 0), 0).xy;
    float d; vec2 n;
    if (cut.w > 0.5) {
      vec2 r = w - cut.xy;
      float l = max(length(r), 1e-4);
      d = l - cut.z; n = r / l;
    } else {
      d = dot(w, cut.xy) - cut.z; n = cut.xy;
    }
    float side = d < 0.0 ? -1.0 : 1.0;
    float inner = abs(d);
    vec2 outward = -n * side;
    if (inner < nearest) { nearest = inner; edgeNormal = outward; }
    float k = 1.0 - clamp((inner - uGap * 0.5) / bevelWidth, 0.0, 1.0);
    slope += outward * k * k * (3.0 - 2.0 * k);
    float child = d < 0.0 ? next.x : next.y;
    if (child < 0.0) { node = int(-child + 0.5) - 1; break; }
    node = int(child + 0.5);
  }
  vec4 pieceA = texelFetch(uPieces, ivec2(node * 3, 0), 0);     // centre, size, inside
  vec4 pieceB = texelFetch(uPieces, ivec2(node * 3 + 1, 0), 0); // tilt, rotation, ring radius
  vec4 pieceC = texelFetch(uPieces, ivec2(node * 3 + 2, 0), 0); // shift, extra gap, random
  if (uMask == 3 && pieceA.w < 0.5) { outColor = vec4(0.0); return; }

  float gap = (uGap + pieceC.z) * 0.5;
  float inside = nearest - gap;
  float plate = smoothstep(-px, px, inside);
  if (gap <= 0.0) plate = 1.0;

  // 2. Surface normal (paraxial, so xy slopes simply add).
  vec2 belly;
  if (uCrack == 2) {
    vec2 r = p - uOrigin; float l = max(length(r), 1e-3);
    belly = r / l * clamp((l - pieceB.w) / pieceA.z, -1.2, 1.2);
  } else if (uCrack == 3) {
    belly = uReed * clamp(dot(p - pieceA.xy, uReed) / pieceA.z, -1.2, 1.2);
    // Curved reeds: recover the cross position from the two edges instead.
    belly = uReed * sign(dot(edgeNormal, uReed)) * clamp(1.0 - nearest / pieceA.z, 0.0, 1.2);
  } else {
    belly = (p - pieceA.xy) / pieceA.z;
  }
  float bellyAmount = uCrack == 3 ? 0.9 : uCrack == 2 ? 0.55 : 0.2;
  vec2 ripple = vec2(noise(p / uUnit * 3.1 + pieceC.w * 40.0),
                     noise(p / uUnit * 3.1 - pieceC.w * 40.0 + 13.0)) * 0.1;
  float bevelLevel = min(1.0, uBevel / (uUnit * 0.01));
  vec2 bevel = slope * bevelLevel;
  vec2 normal = pieceB.xy + belly * bellyAmount + ripple + bevel * 1.15;

  // 3. Thin plate refraction per wavelength.
  float s = sin(pieceB.z), c = cos(pieceB.z);
  vec2 local = p - pieceA.xy;
  vec2 base = pieceA.xy + vec2(c * local.x - s * local.y, s * local.x + c * local.y)
            - pieceC.xy - uArtShift;
  float depth = uRefraction * uUnit * 0.115;
  float haze = uFrost * uUnit * 0.014 + length(bevel) * uFrost * uUnit * 0.012;
  float dither = hash(gl_FragCoord.xy);
  float lod = log2(max(1.0, haze * 0.55 * uTexel));
  vec3 sum = vec3(0.0), weight = vec3(0.0);
  for (int i = 0; i < WAVES; i++) {
    float t = (float(i) + dither) / float(WAVES);
    float ior = 1.0 + (t - 0.5) * uDispersion * 0.62;
    vec2 q = base - normal * depth * ior;
    float a = 6.2831853 * fract(float(i) * 0.618034 + dither);
    float r = sqrt((float(i) + 0.5) / float(WAVES));
    q += vec2(cos(a), sin(a)) * r * haze;
    vec3 k = spectrum(t);
    sum += k * art(q, lod);
    weight += k;
  }
  float strength = uArtColor.a * lettering(p);
  vec3 cover = sum / weight * strength;
  vec3 color = mix(uBackground, uArtColor.rgb, cover);

  // 4. Light. Shade drops blue first, so yellow turns golden instead of grey.
  float darkness = 1.0 - dot(uBackground, vec3(0.299, 0.587, 0.114));
  float facing = dot(normal, uLight);
  float shade = clamp(-facing, 0.0, 1.0);
  float lit = clamp(facing, 0.0, 1.0);
  float shine = uShine;
  const vec3 SHADE = vec3(0.30, 0.36, 0.62);
  color *= 1.0 - SHADE * clamp(shade * 0.36 * shine, 0.0, 0.6);

  vec2 view = (p - uRegion.xy - uRegion.zw * 0.5) / uUnit;
  float across = dot(view + normal * 1.5, uLight);
  float parked = exp(-pow((across - 0.42) / 0.16, 2.0)) * 0.55
               + exp(-pow((across + 0.5) / 0.05, 2.0)) * 0.3;
  float moving = uSweep > 50.0 ? 0.0 : exp(-pow((across - uSweep) / 0.13, 2.0));
  float softbox = parked + moving;
  float glassLight = (0.05 + lit * 0.16 + softbox * 0.72) * mix(1.0, 0.3, darkness);
  color += (1.0 - color) * clamp(glassLight * shine, 0.0, 0.9);

  // Ground edges: one side catches the light, the other falls into shade.
  float rim = dot(bevel, uLight);
  float ground = clamp(length(bevel), 0.0, 1.0);
  float glint = pow(clamp(rim, 0.0, 1.0), 2.2) * (0.55 + 0.45 * noise(p / uUnit * 6.0 + pieceC.w * 9.0));
  color += (1.0 - color) * clamp(glint * shine * mix(0.95, 0.7, darkness), 0.0, 1.0);
  color *= 1.0 - SHADE * clamp(clamp(-rim, 0.0, 1.0) * ground * 0.85 * shine, 0.0, 1.0);

  // Crack face: a hairline whose brightness varies along its length.
  float hair = exp(-pow(max(inside, 0.0) / max(px * 0.9, uUnit * 0.0011), 2.0));
  float sparkle = smoothstep(-0.35, 0.85, noise(p / uUnit * 7.0 + 3.0) + dot(edgeNormal, uLight) * 0.7);
  color += (1.0 - color) * hair * (0.16 + 0.84 * sparkle) * clamp(shine * 1.3, 0.0, 1.0) * mix(0.95, 0.6, darkness);

  // Where the bevel meets the flat face, a thin inner line gives the glass its depth.
  float seam = exp(-pow((inside - uBevel) / max(px * 0.9, uUnit * 0.0012), 2.0)) * bevelLevel;
  float seamLight = 0.25 + 0.75 * smoothstep(-0.3, 0.8, dot(edgeNormal, -uLight));
  color += (1.0 - color) * clamp(seam * seamLight * shine * 0.8, 0.0, 1.0) * mix(1.0, 0.45, darkness);

  // Between separated pieces the bare artwork shows, slightly in shadow.
  if (plate < 1.0) {
    vec3 bare = mix(uBackground, uArtColor.rgb, art(p - uArtShift, 0.0) * strength);
    bare *= 1.0 - SHADE * 0.6;
    if (uMask == 3) bare = uBackground;
    color = mix(bare, color, plate);
  }
  color = clamp(mix(uBackground, color, mask), 0.0, 1.0);

  // 5. Smallest alpha that reproduces this colour exactly over the background.
  vec3 up = (color - uBackground) / max(1.0 - uBackground, 1e-4);
  vec3 down = (uBackground - color) / max(uBackground, 1e-4);
  vec3 need = max(up, down);
  float alpha = clamp(max(need.r, max(need.g, need.b)), 0.0, 1.0);
  outColor = vec4(clamp(color - uBackground * (1.0 - alpha), 0.0, alpha), alpha);
}`;
