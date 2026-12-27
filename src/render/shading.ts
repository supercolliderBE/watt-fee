// SPDX-License-Identifier: AGPL-3.0-or-later
import { type Color, DataTexture, LinearFilter, LinearMipmapLinearFilter, RedFormat, RepeatWrapping, type IUniform, type Material } from "three";

const GRAIN_PIXELS = 1024;

/** Adds our own steps to one of Three.js's materials. Each step is put behind the part it is named after. */
export function extend<M extends Material>(material: M, uniforms: Record<string, IUniform>, vertex: Record<string, string>, fragment: Record<string, string>): M {
  const add = (code: string, steps: Record<string, string>) =>
    Object.entries(steps).reduce((all, [part, step]) => all.replace(`#include <${part}>`, `#include <${part}>\n${step}`), code);
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = add(shader.vertexShader, vertex);
    shader.fragmentShader = add(shader.fragmentShader, fragment);
  };
  // Three.js would otherwise think that all materials made here are the same.
  material.customProgramCacheKey = () => JSON.stringify([vertex, fragment]);
  return material;
}

/** A color, written in the language of the graphics card. */
export const glsl = ({ r, g, b }: Color) => `vec3(${[r, g, b].map((part) => part.toFixed(4)).join(", ")})`;

/** Variation that never repeats, for use on the graphics card. */
export const SPOTS = /* glsl */ `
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
`;

/** Repeatable "random" numbers from 0 to 1, so that everything always looks the same. */
export function randomNumbers(seed: number): () => number {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/** Fine grains, for a surface seen from close by: most are dull, some are bright and some are holes. */
export function grainTexture(anisotropy: number): DataTexture {
  const random = randomNumbers(5);
  const pixels = Uint8Array.from({ length: GRAIN_PIXELS ** 2 }, () => {
    const grain = random();
    return 128 + (grain - 0.5) * 70 + (grain > 0.97 ? 75 : 0) - (grain < 0.04 ? 60 : 0);
  });
  const texture = new DataTexture(pixels, GRAIN_PIXELS, GRAIN_PIXELS, RedFormat);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = anisotropy; // keeps it sharp when seen from low above the ground
  texture.needsUpdate = true;
  return texture;
}
