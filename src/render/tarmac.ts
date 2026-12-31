// SPDX-License-Identifier: AGPL-3.0-or-later
import { DoubleSide, MeshLambertMaterial, type Texture } from "three";
import { lampLit } from "./lamps.ts";
import { PHOTO, uniformsOf, type CloseUp } from "./close-up.ts";
import { extend, SPOTS } from "./shading.ts";
import { bend, shiny } from "./shine.ts";
import { weathered } from "./weathered.ts";

/**
 * The surface of a road: gravel, cobbles, or old tarmac that is different everywhere. Only the small stones come from a repeated picture; the
 * graphics card works out wear, repairs and cracks from the place on the road.
 * The shape needs an attribute `road`: metres to the right of the middle, and metres from the start. And `surface`: how much
 * of it is gravel, and cobbles, and metres along the road again, counted from close by because small stones need exact numbers.
 * `roofed` is 1 in a tunnel, where it stays dry.
 */
export function tarmacMaterial(widthM: number, lengthM: number, grain: Texture, isInSnow = false, closeUp?: CloseUp, hasChips = false): MeshLambertMaterial {
  return shiny(lampLit(weathered(extend(new MeshLambertMaterial({ side: DoubleSide }), { grain: { value: grain }, ...(closeUp && uniformsOf(closeUp, "road")) }, {
    common: "attribute vec2 road;\nattribute vec3 surface;\nattribute float roofed;\nvarying vec2 vRoad;\nvarying vec3 vSurface;\nvarying float vRoofed;",
    begin_vertex: "vRoad = road;\nvSurface = surface;\nvRoofed = roofed;",
  }, {
    common: isInSnow ? SURFACE.replace(GRASS_ON_GRAVEL, "vec3(1.5, 1.57, 1.65)") : closeUp ? (hasChips ? CHIPS : SMOOTH) : SURFACE,
    emissivemap_fragment: WET,
    normal_fragment_maps: bend("roadRelief"),
    map_fragment: `diffuseColor.rgb = surfaceOf(vRoad, vSurface, ${(widthM / 2).toFixed(2)}, ${lengthM.toFixed(1)});`,
  }), WEATHER.replace("HALF", (widthM / 2).toFixed(2)))), GLOSS);
}

/** Wheels keep the middle of the road free of snow. A wet road is darker, and shows the sky in its puddles. */
const WEATHER = /* glsl */ `
    snowHere *= (1.0 - vRoofed) * smoothstep(0.72, 1.0, abs(vRoad.x) / HALF + 0.2 * spots(vRoad * vec2(0.9, 0.35)) + 0.12 * spots(vRoad * 2.7));
`;
const WET = /* glsl */ `
  float wetHere = wetness * (1.0 - vRoofed) * (1.0 - 0.8 * vSurface.x) * (1.0 - snowHere);
  if (wetHere > 0.0) {
    float puddle = smoothstep(0.25, 0.7, spots(vRoad * vec2(0.55, 0.22) + 11.0) + 0.35 * spots(vRoad * 1.9)) * smoothstep(0.2, 0.9, wetHere);
    diffuseColor.rgb *= 1.0 - wetHere * (0.42 + 0.2 * puddle);
    glossHere = wetHere * mix(0.45, 1.0, puddle);
  }`;

/** Dry tarmac only shines a little, towards the sun. Cobbles are polished by wheels, and gravel is dull. */
const GLOSS = /* glsl */ `
  float dry = (1.0 - vRoofed) * (1.0 - snowHere);
  mirrors = dry * mix(mix(0.3, 0.55, vSurface.y) * (1.0 - vSurface.x), 1.0, glossHere);
  rough = mix(mix(0.62, 0.5, vSurface.y), 0.16, glossHere);`;

const GRASS_ON_GRAVEL = "vec3(0.62, 0.72, 0.38)";
const SURFACE = /* glsl */ `
uniform sampler2D grain;
varying vec2 vRoad;
varying vec3 vSurface;
varying float vRoofed;
float glossHere = 0.0; // how wet it shines
float roadRelief = 0.0; // metres that a place sticks out

${SPOTS}
// 1 on a thin wandering line, which gets fainter where it is too thin to draw.
float line(float value, float halfWidth, float pixel) {
  return (1.0 - smoothstep(halfWidth, halfWidth + pixel, abs(value))) * min(1.0, halfWidth * 2.0 / max(pixel, 0.0001));
}

// The distance to the nearest border between irregular areas, like those in dried mud.
float toEdge(vec2 p) {
  vec2 cell = floor(p);
  vec2 inCell = fract(p);
  vec2 nearest = vec2(9.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 next = vec2(x, y);
    vec2 to = next + vec2(chance(cell + next), chance(cell + next + 57.0)) - inCell;
    if (dot(to, to) < dot(nearest, nearest)) nearest = to;
  }
  float edge = 9.0;
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
    vec2 next = vec2(x, y);
    vec2 to = next + vec2(chance(cell + next), chance(cell + next + 57.0)) - inCell;
    if (dot(to - nearest, to - nearest) > 0.00001) edge = min(edge, dot(0.5 * (nearest + to), normalize(to - nearest)));
  }
  return edge;
}

vec3 tarmac(vec2 p, float halfWidth, float lengthM) {
  vec2 pixel = fwidth(p); // how much road one pixel shows

  // The same stones in two sizes and directions, so that their pattern never comes back.
  float stones = texture2D(grain, p / 3.7).r - 0.5;
  float larger = texture2D(grain, vec2(p.x * 0.8 - p.y * 0.6, p.x * 0.6 + p.y * 0.8) / 8.3 + 0.37).r - 0.5;

  // Old and new stretches, then stains, then small unevenness.
  float tone = 0.325 + 0.03 * spots(vec2(3.0, p.y / 70.0));
  tone += 0.022 * spots(p * vec2(0.22, 0.09)) + 0.018 * spots(p * vec2(0.9, 0.45) + 40.0) + 0.012 * spots(p * 3.1 + 90.0);
  float rough = 1.0;

  // Two wheel tracks in each lane. They wander, and are clearer in some places than in others.
  float inLane = abs(abs(p.x + 0.12 * spots(vec2(7.0, p.y / 23.0))) - halfWidth * 0.5);
  tone += 0.03 * (0.6 + 0.6 * spots(vec2(11.0, p.y / 31.0))) * exp(-pow((inLane - 0.8) / 0.3, 2.0));

  // Repairs: in some stretches of 26 metres, a rectangle of newer and darker tarmac.
  float part = floor(p.y / 26.0);
  float seal = 0.0;
  if (chance(vec2(part, 1.0)) < 0.22 && (part + 1.0) * 26.0 < lengthM) {
    vec2 size = vec2(0.4 + 0.8 * chance(vec2(part, 2.0)), 0.6 + 4.0 * pow(chance(vec2(part, 3.0)), 2.0));
    vec2 middle = vec2((chance(vec2(part, 4.0)) * 2.0 - 1.0) * (halfWidth - 1.8), (part + 0.25 + 0.5 * chance(vec2(part, 5.0))) * 26.0);
    vec2 away = abs(p - middle + 0.03 * vec2(spots(p.yy * 2.0), spots(p.xx * 2.0))) - size;
    float edge = max(away.x, away.y);
    float soft = max(away.x > away.y ? pixel.x : pixel.y, 0.01);
    float inside = 1.0 - smoothstep(-soft, soft, edge);
    tone = mix(tone, 0.27 + 0.05 * chance(vec2(part, 6.0)) + 0.012 * spots(p * 1.7), inside);
    rough = mix(1.0, 0.65, inside);
    seal = 0.6 * line(edge, 0.018, soft);
  }

  // Cracks, only where the road is old, and with gaps. Bending the place first makes them jagged.
  float cracks = 0.0;
  float old = smoothstep(0.2, 0.55, spots(p * vec2(0.13, 0.05) + 200.0));
  old *= smoothstep(0.0, 8.0, min(p.y, lengthM - p.y)); // none where the lap closes, because they would not fit together
  if (old > 0.0) {
    vec2 bent = p + 0.3 * vec2(spots(p * 1.7), spots(p * 1.7 + 17.0)) + 0.025 * vec2(spots(p * 11.0), spots(p * 11.0 + 5.0));
    float gaps = smoothstep(-0.1, 0.25, spots(p * 0.45 + 70.0));
    float size = 2.3; // metres between cracks
    cracks = old * gaps * line(toEdge(bent / size) * size, 0.004 + 0.003 * spots(p * 2.3 + 30.0), 0.5 * (pixel.x + pixel.y));
  }

  tone += rough * (0.34 * stones + 0.16 * larger);
  tone -= 0.05 * exp(-(halfWidth - abs(p.x)) / 0.15); // dirt along the edges
  tone *= 1.0 - 0.55 * max(cracks * rough, seal);
  return pow(max(tone, 0.0) * vec3(1.0, 1.01, 1.03), vec3(2.2));
}

// Rows of worn stones across the road, no two the same. Far away, where a stone is smaller than a pixel, only their average is left.
vec3 cobbles(vec2 p, vec2 pixel, float halfWidth) {
  vec2 size = vec2(0.17, 0.125);
  vec2 bent = p + 0.012 * vec2(spots(p * 2.7), spots(p * 2.7 + 31.0));
  float row = floor(bent.y / size.y);
  float across = bent.x / size.x + chance(vec2(row, 3.0));
  vec2 stone = vec2(floor(across), row);
  vec2 inside = vec2(fract(across), fract(bent.y / size.y)) - 0.5;
  float edge = min((0.5 - abs(inside.x)) * size.x, (0.5 - abs(inside.y)) * size.y);
  float near = 1.0 - smoothstep(0.07, 0.24, max(pixel.x, pixel.y));
  float joint = 1.0 - smoothstep(0.004, 0.022 + 0.5 * max(pixel.x, pixel.y), edge);

  roadRelief = near * 0.012 * smoothstep(0.0, 0.045, edge);
  float tone = 0.45 + 0.04 * spots(p * vec2(0.5, 0.13)) + 0.02 * spots(p * 1.3 + 50.0);
  tone += 0.07 * (1.0 - near) * spots(p * vec2(2.6, 0.9) + 12.0) * (1.0 - smoothstep(0.3, 1.2, pixel.y)); // uneven, also where the stones are too small to see
  tone += near * (0.13 * (chance(stone) - 0.5) + 0.1 * inside.y - 0.06 * inside.x); // each stone is round, so one side catches the light
  tone += 0.16 * near * (texture2D(grain, p / 2.9).r - 0.5);
  tone -= mix(0.05, 0.22 * joint, near);
  vec3 color = mix(vec3(1.0, 0.97, 0.92), vec3(0.93, 0.97, 1.03), chance(stone + 9.0) * near);
  // Moss and dirt between the stones, most where nobody rides.
  float quiet = smoothstep(0.35, 1.0, abs(p.x) / halfWidth) + 0.5 * exp(-pow(p.x / 0.5, 2.0));
  color = mix(color, vec3(0.78, 0.86, 0.55), clamp(quiet * (0.25 + 0.6 * joint * near) * (0.7 + 0.5 * spots(p * 0.6 + 80.0)), 0.0, 0.8));
  return pow(max(tone, 0.0) * color, vec3(2.2));
}

// Loose stones on packed earth, pressed flat where wheels go.
vec3 gravel(vec2 p, vec2 pixel, float halfWidth) {
  float inLane = abs(abs(p.x + 0.2 * spots(vec2(5.0, p.y / 17.0))) - halfWidth * 0.42);
  float track = exp(-pow(inLane / 0.45, 2.0));
  float near = 1.0 - smoothstep(0.02, 0.09, max(pixel.x, pixel.y));
  float tone = 0.6 + 0.035 * spots(p * vec2(0.3, 0.1) + 20.0) + 0.03 * spots(p * 1.4 + 60.0) + 0.02 * spots(p * 5.0);
  float loose = 1.0 - 0.6 * track;
  tone += loose * 0.34 * (texture2D(grain, p / 5.1).r - 0.5) + 0.22 * (texture2D(grain, vec2(p.x * 0.8 - p.y * 0.6, p.x * 0.6 + p.y * 0.8) / 13.0).r - 0.5);
  // Bigger stones lie about, each with its own shade.
  vec2 cell = floor(p / 0.07);
  vec2 from = fract(p / 0.07) - 0.5 - 0.35 * (vec2(chance(cell + 3.0), chance(cell + 7.0)) - 0.5);
  float pebble = step(0.5, chance(cell)) * (1.0 - smoothstep(0.2, 0.34, length(from)));
  tone += near * loose * pebble * (0.3 * (chance(cell + 11.0) - 0.4) + 0.25 * from.y);
  tone -= 0.05 * track;
  vec3 color = mix(vec3(1.0, 0.93, 0.8), vec3(0.95, 0.87, 0.72), 0.5 + 0.5 * spots(p * 0.21 + 33.0));
  float grass = smoothstep(0.8, 1.0, abs(p.x) / halfWidth + 0.12 * spots(p * 1.9));
  color = mix(color, ${GRASS_ON_GRAVEL}, 0.75 * grass);
  return pow(max(tone, 0.0) * color, vec3(2.2));
}

vec3 surfaceOf(vec2 p, vec3 kind, float halfWidth, float lengthM) {
  vec2 close = vec2(p.x, kind.z);
  vec2 pixel = fwidth(close); // how much road one pixel shows. The graphics card only knows this outside of an "if"
  float ragged = 0.25 * spots(close * 2.3);
  vec3 color = tarmac(p, halfWidth, lengthM);
  if (kind.x > 0.0) color = mix(color, gravel(close, pixel, halfWidth), smoothstep(0.4, 0.6, kind.x + ragged * (1.0 - kind.x)));
  if (kind.y > 0.0) color = mix(color, cobbles(close, pixel, halfWidth), smoothstep(0.49, 0.51, kind.y));
  return color;
}
`;

/** The same road, with stones from a photograph. `seen` is how clear they are, and `tone` how light the road is. */
const photographed = (tone: number, seen: number) => SURFACE
  .replace("vec3 tarmac(vec2 p", () => `uniform sampler2D roadPhoto;\n${PHOTO}\nvec3 tarmac(vec2 p`)
  .replace("float tone = 0.325", `vec4 chips = photo(roadPhoto, p, 1.15);\n  float tone = ${tone}`)
  .replace("tone += rough * (0.34 * stones + 0.16 * larger);", `tone += rough * (0.1 * larger + ${seen} * (min(chips.g, 1.9) - 1.0));\n  roadRelief = 0.004 * chips.a * (1.0 - smoothstep(0.004, 0.02, max(pixel.x, pixel.y)));`);
/** A country road in Ireland is sealed with chips of pale stone. */
const [SMOOTH, CHIPS] = [photographed(0.335, 0.085), photographed(0.385, 0.13)];
