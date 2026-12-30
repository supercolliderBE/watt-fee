// SPDX-License-Identifier: AGPL-3.0-or-later
import { Color, type IUniform, type Material } from "three";
import type { Daylight } from "./daylight.ts";

// Surfaces that mirror the sky and the sun. They do not mirror real things, only the colours of the sky at this time of
// day, and of the ground below it: that is fast, and looks right on everything that is not a perfect mirror.

const MIRRORED = { mirrorLow: { value: new Color() }, mirrorHigh: { value: new Color() }, mirrorGround: { value: new Color() } } satisfies Record<string, IUniform>;

/** Gives everything that shines the sky of this time of day. */
export function mirrorSky({ haze, middle, high, below, aroundPower }: Daylight): void {
  MIRRORED.mirrorLow.value.copy(haze);
  MIRRORED.mirrorHigh.value.copy(middle).lerp(high, 0.4);
  MIRRORED.mirrorGround.value.copy(below).multiplyScalar(0.12 * aroundPower);
}

const SHINE = /* glsl */ `
{
  float mirrors = 1.0, front = 0.04, rough = 0.3;
  vec3 tint = vec3(1.0);
  HOW
  if (mirrors > 0.0) {
    vec3 skyward = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
    // Everything mirrors more when it is seen from low along its surface.
    float part = front + (1.0 - front) * (1.0 - 0.8 * rough) * pow(1.0 - clamp(dot(geometryNormal, geometryViewDir), 0.0, 1.0), 5.0);
    float up = dot(reflect(-geometryViewDir, geometryNormal), skyward);
    vec3 seen = mix(mirrorGround, mix(mirrorLow, mirrorHigh, smoothstep(0.0, 0.8, up)), smoothstep(-rough - 0.03, rough + 0.03, up));
    vec3 bright = seen * part;
    #if NUM_DIR_LIGHTS > 0
      // The sun, which Three.js has just made weaker where there is shadow.
      float sharp = min(900.0, 2.0 / pow(rough, 4.0));
      float spot = pow(max(0.0, dot(geometryNormal, normalize(directLight.direction + geometryViewDir))), sharp) * (sharp + 2.0) / 25.0;
      bright += min(vec3(4.0), directLight.color * max(0.0, dot(geometryNormal, directLight.direction)) * spot * part);
    #endif
    reflectedLight.directDiffuse += mirrors * tint * bright;
  }
}`;

/**
 * Lets a Lambert or Phong material mirror the sky and the sun. `how` is code that may change `mirrors` (how much of all this
 * there is, from 0 to 1), `front` (the part of the light that is mirrored when seen from the front), `rough` (from 0.1, polished, to 1) and `tint`.
 */
export function shiny<M extends Material>(material: M, how: string): M {
  const before = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    Object.assign(shader.uniforms, MIRRORED);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec3 mirrorLow, mirrorHigh, mirrorGround;")
      .replace("#include <lights_fragment_begin>", `#include <lights_fragment_begin>\n${SHINE.replace("HOW", how)}`);
  };
  material.customProgramCacheKey = () => `${key} shiny ${how}`;
  return material;
}

/** Turns the light on what sticks out by `relief` metres, as if it were really there. For after `normal_fragment_maps`. */
export const bend = (relief: string, part = 1) => /* glsl */ `{
  vec3 toRight = dFdx(-vViewPosition), toTop = dFdy(-vViewPosition);
  vec3 r1 = cross(toTop, normal), r2 = cross(normal, toRight);
  float turned = dot(toRight, r1);
  vec3 bent = abs(turned) * normal - sign(turned) * (dFdx(${relief}) * r1 + dFdy(${relief}) * r2);
  if (dot(bent, bent) > 0.0) normal = normalize(mix(normal, normalize(bent), ${part.toFixed(2)}));
}`;
