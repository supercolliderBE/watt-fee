// SPDX-License-Identifier: AGPL-3.0-or-later
import { DataTexture, DoubleSide, LinearFilter, LinearMipmapLinearFilter, MeshLambertMaterial, RedFormat, RepeatWrapping } from "three";

const GRAIN_PIXELS = 1024;

/**
 * Old tarmac that is different everywhere. Only the small stones come from a repeated picture; the
 * graphics card works out wear, repairs and cracks from the place on the road.
 * The shape needs an attribute `road`: metres to the right of the middle, and metres from the start.
 */
export function tarmacMaterial(widthM: number, anisotropy: number): MeshLambertMaterial {
  const material = new MeshLambertMaterial({ side: DoubleSide });
  const grain = grainTexture(anisotropy);
  material.onBeforeCompile = (shader) => {
    shader.uniforms.grain = { value: grain };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec2 road;\nvarying vec2 vRoad;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvRoad = road;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${SURFACE}`)
      .replace("#include <map_fragment>", `diffuseColor.rgb = tarmac(vRoad, ${(widthM / 2).toFixed(2)});`);
  };
  return material;
}

const SURFACE = /* glsl */ `
uniform sampler2D grain;
varying vec2 vRoad;

float chance(vec2 cell) {
  vec3 p = fract(vec3(cell.xyx) * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

// Smooth variation between -1 and 1, about one spot in each unit.
float spots(vec2 p) {
  vec2 cell = floor(p);
  vec2 t = fract(p);
  t = t * t * (3.0 - 2.0 * t);
  return 2.0 * mix(mix(chance(cell), chance(cell + vec2(1, 0)), t.x), mix(chance(cell + vec2(0, 1)), chance(cell + vec2(1, 1)), t.x), t.y) - 1.0;
}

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

vec3 tarmac(vec2 p, float halfWidth) {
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
  if (chance(vec2(part, 1.0)) < 0.45) {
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
`;

/** Small stones: most are dull, some are bright and some are holes. */
function grainTexture(anisotropy: number): DataTexture {
  const pixels = new Uint8Array(GRAIN_PIXELS ** 2);
  let state = 5;
  for (let i = 0; i < pixels.length; i++) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0; // always the same "random" numbers
    const stone = state / 4294967296;
    pixels[i] = 128 + (stone - 0.5) * 70 + (stone > 0.97 ? 75 : 0) - (stone < 0.04 ? 60 : 0);
  }
  const texture = new DataTexture(pixels, GRAIN_PIXELS, GRAIN_PIXELS, RedFormat);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = anisotropy; // keeps it sharp when seen from low above the road
  texture.needsUpdate = true;
  return texture;
}
