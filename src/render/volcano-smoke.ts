// SPDX-License-Identifier: AGPL-3.0-or-later
import { BufferGeometry, Color, Float32BufferAttribute, Mesh, ShaderMaterial, Vector3, type IUniform } from "three";
import type { Volcano } from "../world/volcano.ts";
import type { Daylight } from "./daylight.ts";
import { randomNumbers, SPOT_UNIFORMS, SPOTS } from "./shading.ts";

const PUFFS = 46;
const RISES_S = 150; // from the crater until a puff is gone
const RISES_M = 1500;
const DRIFTS_M = new Vector3(1300, 0, 500); // with the wind, in that time
const SMALL_M = 90;
const LARGE_M = 520;

/**
 * The smoke above a crater. Every puff is a flat round picture that looks at the camera, so all of it is equally far away:
 * the scene of the landscape or that of the land far away draws it, and the other leaves it out.
 */
export class VolcanoSmoke {
  /** For the scene of the landscape, and for that of the land far away. */
  readonly near: Mesh;
  readonly far: Mesh;
  private shared: Record<"time" | "light" | "shade" | "haze" | "glow" | "hazePart", IUniform> = {
    time: { value: 1000 }, light: { value: new Color() }, shade: { value: new Color() }, haze: { value: new Color() }, glow: { value: 0 }, hazePart: { value: 0 },
  };

  /** `borderM` is where the landscape ends. */
  constructor({ crater }: Volcano, borderM: number) {
    const shape = puffs();
    const make = (isNear: boolean) => {
      const mesh = new Mesh(shape, smokeMaterial(this.shared, isNear, borderM));
      mesh.position.set(crater.east, crater.height - 10, -crater.north);
      mesh.frustumCulled = false; // the puffs only get their places on the graphics card
      mesh.renderOrder = 1;
      return mesh;
    };
    this.near = make(true);
    this.far = make(false);
  }

  /** `density` is that of the haze. */
  update(daylight: Daylight, density: number, elapsedS: number): void {
    const { time, light, shade, haze, glow, hazePart } = this.shared;
    time.value += elapsedS;
    light.value.copy(daylight.light).multiplyScalar(0.16 * daylight.lightPower * (1 - 0.6 * daylight.clouds)).add(shade.value.copy(daylight.above).multiplyScalar(0.24 * daylight.aroundPower));
    shade.value.copy(daylight.above).multiplyScalar(0.17 * daylight.aroundPower);
    haze.value.copy(daylight.haze);
    glow.value = 0.3 + 0.7 * daylight.lamps;
    hazePart.value = density;
  }
}

function puffs(): BufferGeometry {
  const random = randomNumbers(5);
  const [positions, kinds, indices]: [number[], number[], number[]] = [[], [], []];
  // The oldest first: they are the highest, and mostly behind.
  for (let i = 0; i < PUFFS; i++) {
    const kind = [(i + 0.7 * random()) / PUFFS, random(), random()];
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      positions.push(x!, y!, 0);
      kinds.push(...kind);
    }
    indices.push(...[0, 1, 2, 0, 2, 3].map((corner) => i * 4 + corner));
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("kind", new Float32BufferAttribute(kinds, 3));
  geometry.setIndex(indices);
  return geometry;
}

const smokeMaterial = (shared: Record<string, IUniform>, isNear: boolean, borderM: number) => new ShaderMaterial({
  transparent: true, depthWrite: false,
  uniforms: { ...SPOT_UNIFORMS, ...shared },
  vertexShader: `
    attribute vec3 kind;
    uniform float time;
    varying vec2 vAt;
    varying vec3 vKind;
    varying float vAge, vAway;
    void main() {
      float age = fract(kind.x + time / ${RISES_S.toFixed(1)});
      float size = mix(${SMALL_M.toFixed(1)}, ${LARGE_M.toFixed(1)}, pow(age, 0.8)) * (0.75 + 0.5 * kind.y);
      vec3 middle = vec3(kind.y - 0.5, 0.0, kind.z - 0.5) * (120.0 + 500.0 * age);
      // It shoots up first, and later the wind takes it.
      middle += vec3(${DRIFTS_M.x.toFixed(1)}, 0.0, ${DRIFTS_M.z.toFixed(1)}) * age * age;
      middle.y += ${RISES_M.toFixed(1)} * (1.0 - pow(1.0 - age, 1.8)) + 0.3 * size;
      vec4 seen = modelViewMatrix * vec4(middle, 1.0);
      vAt = position.xy;
      vKind = kind;
      vAge = age;
      vAway = -seen.z;
      bool isNear = vAway < ${(0.97 * borderM).toFixed(1)};
      seen.xy += position.xy * size;
      gl_Position = ${isNear ? "isNear" : "!isNear"} ? projectionMatrix * seen : vec4(0.0, 0.0, 2.0, 1.0);
    }`,
  fragmentShader: `
    uniform vec3 light, shade, haze;
    uniform float glow, hazePart, time;
    varying vec2 vAt;
    varying vec3 vKind;
    varying float vAge, vAway;
    ${SPOTS}
    void main() {
      vec2 p = vAt * 1.7 + vKind.yz * 90.0;
      float curls = 0.5 * spots(p + time * 0.02) + 0.3 * spots(p * 2.3 - time * 0.03) + 0.16 * spots(p * 5.1);
      float thick = smoothstep(0.0, 0.75, 1.0 - length(vAt) + 0.42 * curls);
      // Close by it is too thin to see, or a rider would look at a flat picture.
      float shown = 0.62 * thick * smoothstep(0.0, 0.05, vAge) * pow(1.0 - vAge, 1.3) * smoothstep(60.0, 400.0, vAway);
      if (shown < 0.004) discard;
      vec3 color = mix(shade, light, smoothstep(-0.7, 0.9, vAt.y + 0.9 * curls)) * vec3(0.92, 0.88, 0.86);
      color += glow * vec3(0.95, 0.27, 0.02) * pow(1.0 - vAge, 9.0) * (0.75 - 0.5 * vAt.y);
      color = mix(haze, color, exp(-pow(vAway * hazePart, 2.0)));
      gl_FragColor = vec4(color, shown);
      #include <colorspace_fragment>
    }`,
});
