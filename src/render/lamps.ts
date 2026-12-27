// SPDX-License-Identifier: AGPL-3.0-or-later
import { Color, Vector3, type Material, type Matrix4 } from "three";
import { glsl } from "./shading.ts";

// The lamps on the bike of the rider in the picture. Lamps of Three.js would make every picture take almost half as long
// again, also by day, because they are worked out for every leaf. These are skipped where and when they do not shine.

const BEAM = { color: new Color(0xfff0d6), reachM: 60 };
const RED = { color: new Color(0xff1a10), power: 0.5, reachM: 4 };

/** Seen from the camera, and the same for all materials. */
const SHARED = { lampsOn: { value: 0 }, beamFrom: { value: new Vector3() }, beamAhead: { value: new Vector3() }, beamUp: { value: new Vector3() }, redFrom: { value: new Vector3() } };

/**
 * A good bike lamp shines down on the road, and is cut off at the top so that it blinds nobody. `aside` and `up` are
 * slopes, seen from the lamp: the road is at -0.09 ten metres ahead.
 */
const BEAM_CODE = /* glsl */ `
float beam(float aside, float up) {
  float cut = 1.0 - smoothstep(-0.045, -0.012, up + 0.006 * sin(aside * 9.0));
  // The bright part lies far ahead, a weaker one around it, and a wide weak one close by.
  float bright = exp(-pow(aside / 0.13, 2.0)) * smoothstep(-0.2, -0.07, up);
  float around = exp(-pow(abs(aside) / 0.3, 2.4)) * smoothstep(-0.42, -0.1, up);
  float wide = exp(-pow(aside / 0.75, 2.0)) * smoothstep(-1.1, -0.2, up);
  // No lens is perfect: there are streaks and weaker spots.
  float streaks = 1.0 + 0.13 * sin(aside * 17.0 + 1.3) * sin(up * 47.0 + aside * 6.0) + 0.04 * sin(aside * 43.0 + up * 25.0);
  return (24.0 * bright + 11.0 * around + 4.0 * wide) * streaks * cut + 0.3 * exp(-6.0 * aside * aside) * (1.0 - cut);
}`;

const LAMPS = /* glsl */ `
if (lampsOn > 0.0) {
  vec3 fromBeam = geometryPosition - beamFrom, toRed = redFrom - geometryPosition;
  float beamM = length(fromBeam), redM = length(toRed), aheadM = dot(fromBeam, beamAhead);
  vec3 shine = vec3(0.0);
  if (beamM < ${BEAM.reachM.toFixed(1)} && aheadM > 0.1) {
    float power = beam(dot(fromBeam, cross(beamAhead, beamUp)) / aheadM, dot(fromBeam, beamUp) / aheadM);
    float end = 1.0 - pow(beamM / ${BEAM.reachM.toFixed(1)}, 4.0);
    // Weaker differences than in reality, where eyes get used to them.
    shine += ${glsl(BEAM.color)} * power * end * sqrt(max(0.0, dot(geometryNormal, -fromBeam / beamM))) / (1.0 + beamM * beamM / 81.0);
  }
  if (redM < ${RED.reachM.toFixed(1)}) {
    float end = 1.0 - pow(redM / ${RED.reachM.toFixed(1)}, 4.0);
    shine += ${glsl(RED.color)} * ${RED.power.toFixed(2)} * end * end * max(0.0, dot(geometryNormal, toRed / redM)) / pow(max(redM, 0.1), 1.6);
  }
  reflectedLight.directDiffuse += lampsOn * shine * BRDF_Lambert(material.diffuseColor);
}`;

/** Lets the lamps shine on a Lambert or Phong material. */
export function lampLit<M extends Material>(material: M): M {
  const before = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    Object.assign(shader.uniforms, SHARED);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nuniform float lampsOn;\nuniform vec3 beamFrom, beamAhead, beamUp, redFrom;\n${BEAM_CODE}`)
      .replace("#include <lights_fragment_begin>", `#include <lights_fragment_begin>\n${LAMPS}`);
  };
  material.customProgramCacheKey = () => `${key} with lamps`;
  return material;
}

/**
 * Puts the lamps in their place, in the world: `beamAhead` and `beamUp` are directions. `on` goes from 0 to 1, and
 * `view` is what turns the world to the camera.
 */
export function shineLamps(on: number, places: { beamFrom: Vector3; beamAhead: Vector3; beamUp: Vector3; redFrom: Vector3 }, view: Matrix4): void {
  SHARED.lampsOn.value = on;
  for (const name of ["beamFrom", "redFrom"] as const) SHARED[name].value.copy(places[name]).applyMatrix4(view);
  for (const name of ["beamAhead", "beamUp"] as const) SHARED[name].value.copy(places[name]).transformDirection(view);
}
