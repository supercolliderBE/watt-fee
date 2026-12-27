// SPDX-License-Identifier: AGPL-3.0-or-later
import { Color, Vector3, type Material, type Matrix4 } from "three";
import { glsl } from "./shading.ts";

// The lamps on the bike of the rider in the picture. Lamps of Three.js would make every picture take almost half as long
// again, also by day, because they are worked out for every leaf. These are skipped where and when they do not shine.

const BEAM = { color: new Color(0xfff0d6), power: 420, reachM: 90, wide: 0.27, soft: 0.85 };
const RED = { color: new Color(0xff1a10), power: 0.5, reachM: 4 };

/** Seen from the camera, and the same for all materials. */
const SHARED = { lampsOn: { value: 0 }, beamFrom: { value: new Vector3() }, beamTo: { value: new Vector3() }, redFrom: { value: new Vector3() } };

const LAMPS = /* glsl */ `
if (lampsOn > 0.0) {
  vec3 toBeam = beamFrom - geometryPosition, toRed = redFrom - geometryPosition;
  float beamM = length(toBeam), redM = length(toRed);
  vec3 shine = vec3(0.0);
  if (beamM < ${BEAM.reachM.toFixed(1)}) {
    float inBeam = smoothstep(${Math.cos(BEAM.wide).toFixed(5)}, ${Math.cos(BEAM.wide * (1 - BEAM.soft)).toFixed(5)}, dot(normalize(beamFrom - beamTo), toBeam / beamM));
    float end = 1.0 - pow(beamM / ${BEAM.reachM.toFixed(1)}, 4.0);
    shine += ${glsl(BEAM.color)} * ${BEAM.power.toFixed(1)} * inBeam * end * end * max(0.0, dot(geometryNormal, toBeam / beamM)) / pow(max(beamM, 1.0), 1.35);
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
      .replace("#include <common>", "#include <common>\nuniform float lampsOn;\nuniform vec3 beamFrom, beamTo, redFrom;")
      .replace("#include <lights_fragment_begin>", `#include <lights_fragment_begin>\n${LAMPS}`);
  };
  material.customProgramCacheKey = () => `${key} with lamps`;
  return material;
}

/** Puts the lamps in their place, in the world. `on` goes from 0 to 1, and `view` is what turns the world to the camera. */
export function shineLamps(on: number, places: { beamFrom: Vector3; beamTo: Vector3; redFrom: Vector3 }, view: Matrix4): void {
  SHARED.lampsOn.value = on;
  for (const name of ["beamFrom", "beamTo", "redFrom"] as const) SHARED[name].value.copy(places[name]).applyMatrix4(view);
}
