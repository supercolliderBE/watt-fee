// SPDX-License-Identifier: AGPL-3.0-or-later
import { type IUniform, MeshLambertMaterial } from "three";
import { lampLit } from "./lamps.ts";
import { extend, SPOTS } from "./shading.ts";
import { bend, shiny } from "./shine.ts";
import { weathered } from "./weathered.ts";

/**
 * Real rivers and streams. Calm water mirrors the sky. Where it is steep the water is white, runs down in streaks, and leaves
 * stones dry. The shape needs an attribute `flow`: metres from the middle, half the width, metres along the stream, and how steep it is.
 */
export function riverMaterial(time: IUniform<number>): MeshLambertMaterial {
  return shiny(lampLit(weathered(extend(new MeshLambertMaterial({ transparent: true, depthWrite: false }), { time }, {
    common: "attribute vec4 flow;\nvarying vec4 vFlow;\nvarying vec2 vPlace;",
    begin_vertex: "vFlow = flow;\nvPlace = vec2(position.x + modelMatrix[3].x, -position.z - modelMatrix[3].z);",
  }, {
    common: `uniform float time;\nvarying vec4 vFlow;\nvarying vec2 vPlace;\n${SPOTS}`,
    color_fragment: `
      // Things that are finer than a pixel would flicker.
      float pixelM = max(fwidth(vFlow.x), fwidth(vFlow.z));
      float near = 1.0 - smoothstep(0.015, 0.06, pixelM), middle = 1.0 - smoothstep(0.06, 0.2, pixelM), broad = 1.0 - smoothstep(0.25, 0.9, pixelM);
      float falls = smoothstep(0.1, 0.55, vFlow.w + 0.06 * spots(vPlace / 7.0));
      // Banks are never straight.
      float ragged = 0.5 * spots(vPlace / 2.7) + 0.3 * spots(vPlace / 0.9 + 7.0);
      float inside = vFlow.y - abs(vFlow.x) - 0.35 + ragged * min(1.0, 0.45 * vFlow.y);
      float soft = fwidth(vFlow.x);
      diffuseColor.a = smoothstep(-0.12 - soft, 0.12 + soft, inside);
      // Long streaks, each at its own speed, and drops between them.
      vec2 run = vec2(vFlow.x + 0.35 * spots(vec2(vFlow.z / 3.1, 3.0)), vFlow.z);
      float streaks = 0.55 * broad * spots(vec2(run.x * 1.7, (run.y - 2.6 * time) / 3.4)) + 0.45 * middle * spots(vec2(run.x * 3.9 + 9.0, (run.y - 3.7 * time) / 1.7));
      float drops = near * spots(vec2(run.x * 8.0, (run.y - 4.4 * time) * 1.9));
      float foam = falls * smoothstep(-0.55, 0.5, streaks + 0.35 * drops + 0.5 * falls - 0.05);
      float stone = falls * broad * smoothstep(0.42, 0.58, spots(vPlace / 1.3 + 40.0) + 0.25 * middle * spots(vPlace / 0.5));
      float waves = (spots(vPlace / vec2(1.9, 3.3) + time * 0.55) + spots(vPlace / vec2(4.1, 2.3) - time * 0.4)) * (1.0 - smoothstep(60.0, 500.0, vFogDepth));
      vec3 deep = mix(vec3(0.025, 0.085, 0.115), vec3(0.07, 0.12, 0.13), falls);
      diffuseColor.rgb = mix(deep, vec3(0.86, 0.9, 0.92) * (0.9 + 0.2 * streaks), foam);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.1, 0.095, 0.088) * (1.0 + 0.3 * spots(vPlace / 0.3)), stone);
      float riverRelief = mix(0.035 * waves, near * (0.04 * streaks + 0.01 * drops), falls) + 0.05 * near * stone;`,
    normal_fragment_maps: bend("riverRelief"),
  }), "snowHere *= 1.0 - max(1.0 - falls, foam);")), "mirrors = (1.0 - foam) * (1.0 - 0.7 * stone); rough = mix(0.17, 0.35, max(falls, smoothstep(50.0, 600.0, vFogDepth)));");
}
