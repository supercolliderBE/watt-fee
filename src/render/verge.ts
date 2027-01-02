// SPDX-License-Identifier: AGPL-3.0-or-later
import { MeshLambertMaterial, type Texture } from "three";
import { lampLit } from "./lamps.ts";
import { PHOTO, uniformsOf, type CloseUp } from "./close-up.ts";
import { extend, SPOTS } from "./shading.ts";
import { weathered } from "./weathered.ts";

/** How far the verge lies over the road, and beside it. */
export const VERGE_OVER_M = 0.5;
export const VERGE_WIDE_M = 2.4;

/**
 * The edge of a road, where tarmac, dirt, loose stones and grass run into each other. It lies over both, and is clear
 * where they show. The shape needs an attribute `verge`: metres from the edge (less than 0 is on the road), and metres
 * along it, different on both sides. `isInSnow`: what blows over it is snow, and nothing grows. `soil`: its colour, from region-land.ts.
 */
export function vergeMaterial(grain: Texture, isInSnow = false, closeUp?: CloseUp, hasLimestone = false, soil = "vec3(1.0)"): MeshLambertMaterial {
  return lampLit(weathered(extend(new MeshLambertMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -8 }), { grain: { value: grain }, ...(closeUp && uniformsOf(closeUp, "loose")) }, {
    common: "attribute vec2 verge;\nvarying vec2 vVerge;",
    begin_vertex: "vVerge = verge;",
  }, {
    common: `uniform sampler2D grain;\nvarying vec2 vVerge;\n${SPOTS}${closeUp ? `uniform sampler2D loosePhoto;\n${PHOTO}` : ""}`,
    color_fragment: `
      vec2 p = vVerge;
      float pixel = max(fwidth(p.x), fwidth(p.y));
      float near = 1.0 - smoothstep(0.03, 0.15, pixel);
      float fine = texture2D(grain, p / 2.9).r - 0.5;
      float coarse = texture2D(grain, vec2(p.x * 0.8 - p.y * 0.6, p.x * 0.6 + p.y * 0.8) / 11.0).r - 0.5;
      float wide = spots(vec2(1.0, p.y / 9.0));
      float ragged = 0.5 * spots(p * vec2(0.9, 0.55)) + 0.3 * spots(p * 2.1 + 20.0) + 0.2 * near * spots(p * 6.7 + 50.0);

      // Earth, with stones that cars threw off the road.
      vec3 earth = mix(vec3(0.17, 0.125, 0.075), vec3(0.27, 0.22, 0.15), 0.5 + 0.5 * spots(p * vec2(0.8, 0.3) + 70.0));
      earth *= 1.0 + 1.5 * fine + 1.1 * coarse;
      // Turned and bent, or one would see that they lie in rows.
      vec2 lies = (vec2(p.x * 0.8 - p.y * 0.6, p.x * 0.6 + p.y * 0.8) + 0.05 * vec2(spots(p * 6.0), spots(p * 6.0 + 9.0))) / 0.06;
      vec2 cell = floor(lies);
      vec2 from = fract(lies) - 0.5 - 0.6 * (vec2(chance(cell + 3.0), chance(cell + 7.0)) - 0.5);
      float many = 0.42 - 0.25 * smoothstep(0.1, 1.2, p.x) + 0.35 * ragged;
      float size = 0.14 + 0.2 * chance(cell + 19.0);
      float stone = 0.85 * near * step(1.0 - many, chance(cell)) * (1.0 - smoothstep(size, size + 0.14, length(from * vec2(1.0, 0.8 + 0.6 * chance(cell + 23.0)))));
      vec3 stoneColor = vec3(0.34, 0.32, 0.29) * (0.5 + 0.6 * chance(cell + 11.0) + 0.5 * from.x);
      earth = mix(earth, stoneColor, stone);
      // The average of those stones, where they are too small to see.
      earth = mix(earth, vec3(0.27, 0.25, 0.21), (1.0 - near) * 0.35);
      ${closeUp ? `earth = ${hasLimestone ? "vec3(0.2, 0.185, 0.155)" : "mix(vec3(0.2, 0.165, 0.12), vec3(0.24, 0.21, 0.165), 0.5 + 0.5 * spots(p * vec2(0.8, 0.3) + 70.0))"} * photo(loosePhoto, p, 1.9).rgb;` : ""}
      earth *= ${soil};
      // Some green comes through.
      float moss = smoothstep(0.15, 0.6, spots(p * 1.1 + 110.0) + 0.5 * fine) * smoothstep(-0.2, 0.5, p.x);
      earth = mix(earth, ${isInSnow ? "vec3(0.86, 0.9, 0.95)" : "vec3(0.13, 0.19, 0.06) * (1.0 + fine)"}, ${isInSnow ? "max(moss, smoothstep(0.3, 1.1, p.x))" : "0.65 * moss"});
      diffuseColor.rgb = earth;

      float soft = 0.05 + pixel;
      float onRoad = smoothstep(-soft, soft, p.x + 0.08 + 0.2 * ragged); // it creeps over the tarmac here and there
      float dust = 0.4 * smoothstep(-${VERGE_OVER_M.toFixed(2)}, 0.0, p.x) * (0.6 + ragged);
      float outside = max(0.62 + 0.1 * ragged, ${closeUp ? "0.45" : "0.75"} + 0.4 * wide + 0.75 * ragged); // never so narrow that the bare side of the road shows
      float onGrass = 1.0 - smoothstep(outside - 0.25 - soft, outside + 0.25 + soft, p.x);
      diffuseColor.a = max(onRoad, clamp(dust, 0.0, 1.0)) * onGrass;`,
  }), "snowHere *= smoothstep(-0.1, 0.3, vVerge.x);"));
}
