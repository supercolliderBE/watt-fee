// SPDX-License-Identifier: AGPL-3.0-or-later
import { BufferGeometry, Color, Float32BufferAttribute, Group, LineSegments, Points, ShaderMaterial, Vector3, type PerspectiveCamera } from "three";
import { randomNumbers } from "./shading.ts";

const BOX = { x: 26, y: 16, z: 26 }; // metres around the camera. What leaves it on one side comes back on the other
const [DROPS, FLAKES] = [9000, 14000];
const RAIN_FALL = new Vector3(1.4, -9.5, 0.6); // metres a second
const SNOW_FALL = new Vector3(0.7, -1.25, 0.3);
const SHUTTER_S = 0.036; // a drop is as long as its way in this time

/** Rain and snow around the camera. */
export class Precipitation {
  readonly group = new Group();
  private rain = fallingMaterial(true);
  private snow = fallingMaterial(false);
  /** How far everything fell, in the box. */
  private fallen = { rain: new Vector3(), snow: new Vector3() };
  private last = new Vector3(Infinity, 0, 0);
  private speed = new Vector3();
  private lines: LineSegments;
  private flakes: Points;

  constructor() {
    this.lines = new LineSegments(shapeOf(DROPS, 2), this.rain);
    this.flakes = new Points(shapeOf(FLAKES, 1), this.snow);
    for (const things of [this.lines, this.flakes]) {
      things.frustumCulled = false;
      things.renderOrder = 10;
      this.group.add(things);
    }
  }

  /** Until the returned function is called, both are drawn, also in dry weather. */
  showAnyway(): () => void {
    const things = [this.lines, this.flakes];
    const were = things.map(({ visible }) => visible);
    for (const thing of things) thing.visible = true;
    return () => things.forEach((thing, i) => (thing.visible = were[i]!));
  }

  /** `amount` and `snowPart` go from 0 to 1. */
  update(camera: PerspectiveCamera, amount: number, snowPart: number, color: Color, pixelsHigh: number, elapsedS: number): void {
    if (elapsedS > 0) {
      const moved = camera.position.clone().sub(this.last).divideScalar(elapsedS);
      // Not after a jump to another place.
      if (moved.length() < 40) this.speed.lerp(moved, 1 - Math.exp(-elapsedS * 6));
      this.last.copy(camera.position);
    }
    for (const [things, material, share, fall, fallen] of [[this.lines, this.rain, 1 - snowPart, RAIN_FALL, this.fallen.rain], [this.flakes, this.snow, snowPart, SNOW_FALL, this.fallen.snow]] as const) {
      fallen.addScaledVector(fall, elapsedS);
      for (const side of ["x", "y", "z"] as const) fallen[side] %= BOX[side];
      things.visible = amount * share > 0.01;
      const { uniforms } = material;
      uniforms.amount!.value = amount * share;
      uniforms.fallen!.value.copy(fallen);
      uniforms.streak!.value.copy(fall).sub(this.speed).multiplyScalar(SHUTTER_S);
      uniforms.color!.value.copy(color);
      uniforms.time!.value += elapsedS;
      uniforms.pixels!.value = pixelsHigh / (2 * Math.tan((camera.fov * Math.PI) / 360));
    }
  }
}

function shapeOf(count: number, ends: number): BufferGeometry {
  const random = randomNumbers(41 + ends);
  const [places, kinds]: [number[], number[]] = [[], []];
  for (let i = 0; i < count; i++) {
    const place = [random() * BOX.x, random() * BOX.y, random() * BOX.z];
    const kind = random();
    for (let end = 0; end < ends; end++) {
      places.push(...place);
      kinds.push(kind, end);
    }
  }
  const shape = new BufferGeometry();
  shape.setAttribute("position", new Float32BufferAttribute(places, 3));
  shape.setAttribute("kind", new Float32BufferAttribute(kinds, 2));
  return shape;
}

const fallingMaterial = (isRain: boolean) => new ShaderMaterial({
  transparent: true, depthWrite: false,
  uniforms: { amount: { value: 0 }, fallen: { value: new Vector3() }, streak: { value: new Vector3() }, color: { value: new Color() }, time: { value: 0 }, pixels: { value: 1 } },
  vertexShader: `
    attribute vec2 kind;
    uniform vec3 fallen, streak;
    uniform float amount, time, pixels;
    varying float vShown;
    void main() {
      vec3 box = vec3(${BOX.x.toFixed(1)}, ${BOX.y.toFixed(1)}, ${BOX.z.toFixed(1)});
      vec3 at = position + fallen;
      ${isRain ? "" : "at += 0.35 * vec3(sin(time * 0.9 + kind.x * 60.0), 0.0, cos(time * 0.7 + kind.x * 90.0));"}
      at = mod(at - cameraPosition + 0.5 * box, box) - 0.5 * box;
      float away = length(at);
      ${isRain ? "at += streak * kind.y;" : ""}
      // The lighter it rains, the fewer drops there are. None right in front of the eyes, and none at the end of the box.
      vShown = step(kind.x, amount) * smoothstep(0.8, 2.5, away) * (1.0 - smoothstep(9.0, 13.0, away));
      gl_Position = projectionMatrix * viewMatrix * vec4(cameraPosition + at, 1.0);
      ${isRain ? "vShown *= mix(1.0, 0.35, kind.y);" : "gl_PointSize = clamp(pixels * (0.022 + 0.03 * fract(kind.x * 57.0)) / gl_Position.w, 1.5, 22.0);"}
    }`,
  fragmentShader: `
    uniform vec3 color;
    varying float vShown;

    void main() {
      float shown = vShown * ${isRain ? "0.7" : "0.9 * (1.0 - smoothstep(0.45, 1.0, 2.0 * length(gl_PointCoord - 0.5)))"};
      if (shown < 0.01) discard;
      gl_FragColor = vec4(color, shown);
      #include <colorspace_fragment>
    }`,
});
