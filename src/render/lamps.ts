// SPDX-License-Identifier: AGPL-3.0-or-later
import { Color, DataTexture, LinearFilter, Vector3, Vector4, type Camera, type Material, type Matrix4 } from "three";
import { glsl } from "./shading.ts";

// The lamps on the bike of the rider in the picture. Lamps of Three.js would make every picture take almost half as long
// again, also by day, because they are worked out for every leaf. These are skipped where and when they do not shine.

const BEAM = { color: new Color(0xfff0d6), reachM: 60 };
const RED = { color: new Color(0xff1a10), power: 0.5, reachM: 4 };

export const STREET_COLOR = new Color(0xffc182);
const STREET = { power: 230, reachM: 26, count: 10, seenM: 260, behindM: 30, fadeM: 25 };

/** Seen from the camera, and the same for all materials. */
const SHARED = { lampsOn: { value: 0 }, beamFrom: { value: new Vector3() }, beamAhead: { value: new Vector3() }, beamUp: { value: new Vector3() }, redFrom: { value: new Vector3() },
  /** Where the nearest street lamps are, and how bright. */
  streetLamps: { value: Array.from({ length: STREET.count }, () => new Vector4()) }, streetCount: { value: 0 }, worldUp: { value: new Vector3() } };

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
  for (int i = 0; i < ${STREET.count}; i++) {
    if (i >= streetCount) break;
    vec3 to = streetLamps[i].xyz - geometryPosition;
    float far = dot(to, to);
    if (far > ${(STREET.reachM ** 2).toFixed(1)}) continue;
    vec3 way = to / sqrt(far);
    // They shine down and to the sides, and fade before their light ends.
    float end = 1.0 - far / ${(STREET.reachM ** 2).toFixed(1)};
    shine += ${glsl(STREET_COLOR)} * ${STREET.power.toFixed(1)} * streetLamps[i].w * end * end * smoothstep(0.02, 0.55, dot(way, worldUp)) * max(0.0, dot(geometryNormal, way)) / (12.0 + far);
  }
  MIRRORED
  reflectedLight.directDiffuse += lampsOn * shine * BRDF_Lambert(material.diffuseColor);
}`;

/** A wet road shows street lamps as long stripes, also from further away than they shine. */
const MIRRORED = /* glsl */ `
  if (glossHere > 0.0) for (int i = 0; i < ${STREET.count}; i++) {
    if (i >= streetCount) break;
    vec3 way = normalize(streetLamps[i].xyz - geometryPosition);
    float stripe = pow(max(0.0, dot(geometryNormal, normalize(way + geometryViewDir))), 70.0);
    reflectedLight.directDiffuse += lampsOn * glossHere * streetLamps[i].w * 0.5 * stripe * ${glsl(STREET_COLOR)};
  }`;

/** Lets the lamps shine on a Lambert or Phong material. */
export function lampLit<M extends Material>(material: M): M {
  const before = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    Object.assign(shader.uniforms, SHARED);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nuniform float lampsOn;\nuniform vec3 beamFrom, beamAhead, beamUp, redFrom, worldUp;\nuniform vec4 streetLamps[${STREET.count}];\nuniform int streetCount;\n${BEAM_CODE}`)
      .replace("#include <lights_fragment_begin>", `#include <lights_fragment_begin>\n${LAMPS.replace("MIRRORED", shader.fragmentShader.includes("glossHere") ? MIRRORED : "")}`);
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

/** Chooses the street lamps that light what the camera sees. They fade in and out with the distance, so that none jumps on. */
export function shineStreetLamps(heads: readonly Vector3[], camera: Camera): void {
  const near = heads.map((head) => head.clone().applyMatrix4(camera.matrixWorldInverse))
    .filter(({ z }) => z < STREET.behindM)
    .map((head) => ({ head, awayM: head.length() }))
    .filter(({ awayM }) => awayM < STREET.seenM).sort((a, b) => a.awayM - b.awayM);
  const endM = near[STREET.count]?.awayM ?? STREET.seenM;
  const chosen = near.slice(0, STREET.count);
  const part = (value: number) => Math.min(1, Math.max(0, value));
  chosen.forEach(({ head, awayM }, i) => SHARED.streetLamps.value[i]!.set(head.x, head.y, head.z, part((endM - awayM) / STREET.fadeM)));
  SHARED.streetCount.value = chosen.length;
  SHARED.worldUp.value.set(0, 1, 0).transformDirection(camera.matrixWorldInverse);
}

/** A soft round spot, brightest in the middle. */
export function glowPicture(): DataTexture {
  const size = 64;
  const pixels = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const away = Math.hypot((i % size) + 0.5 - size / 2, Math.floor(i / size) + 0.5 - size / 2) / (size / 2);
    const bright = 255 * Math.max(0, 1 - away) ** 2.6;
    pixels.set([bright, bright, bright, 255], i * 4);
  }
  const picture = new DataTexture(pixels, size, size);
  picture.magFilter = LinearFilter;
  picture.needsUpdate = true;
  return picture;
}
