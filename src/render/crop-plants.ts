// SPDX-License-Identifier: AGPL-3.0-or-later
import { Color, Vector3, type BufferGeometry } from "three";
import type { CropKind } from "../world/fields.ts";
import { Shape } from "./plants.ts";
import { randomNumbers } from "./shading.ts";

// What stands in rows on fields. All sizes are in metres, and the row goes along x.

const at = (x: number, y: number, z: number) => new Vector3(x, y, z);
const UP = at(0, 1, 0);
type Colors = readonly [low: number, high: number, top: number];

/** With leaves of the picture of twigs. The others are only coloured. */
export const LEAFY_CROPS: readonly CropKind[] = ["vines", "tea", "potatoes"];

/** The colour of a field from far away: the plants, and the earth between them. */
export const FIELD_COLORS: Record<CropKind | "hay" | "stubble", number> = {
  wheat: 0xc9a955, maize: 0x6f8f3c, rapeseed: 0xd3c235, sunflower: 0xb7a038, potatoes: 0x66803f, vines: 0x84904c, lavender: 0x8577a6, rice: 0x8fb04a, tea: 0x4f7a34,
  redTulips: 0xb5483a, yellowTulips: 0xd1ae36, pinkTulips: 0xc47f9c, hay: 0x8fa552, stubble: 0xc2ad63,
};

/** Many thin stalks in a square of 1.5 m, each with something at its top. */
function stalks(shape: Shape, count: number, highM: number, wideM: number, [low, high, top]: Colors, topM: number, random: () => number): void {
  for (let i = 0; i < count; i++) {
    const foot = at(1.6 * (((i * 0.618) % 1) - 0.5), -0.15, 1.6 * ((i + 0.5) / count - 0.5));
    const turn = random() * Math.PI;
    const side = at(Math.cos(turn), 0, Math.sin(turn)).multiplyScalar(wideM);
    const end = foot.clone().add(at((random() - 0.5) * 0.25, 0.15 + highM * (0.85 + 0.25 * random()), (random() - 0.5) * 0.25));
    const light = 0.85 + 0.3 * random();
    const [a, b, c] = [low, high, top].map((color) => new Color(color).multiplyScalar(light)) as [Color, Color, Color];
    shape.corner(foot.clone().sub(side), UP, a);
    shape.corner(foot.clone().add(side), UP, a);
    shape.corner(end, UP, b);
    const middle = end.clone().setY(end.y - topM * 0.4);
    const wide = side.clone().multiplyScalar(1.5);
    for (const place of [middle.clone().sub(wide), middle.clone().add(wide), end.clone().setY(end.y + topM * 0.6), middle.clone().add(wide), middle.clone().sub(wide), end.clone().setY(end.y - topM)]) shape.corner(place, UP, c);
  }
}

/** A long leaf that bends down. */
function blade(shape: Shape, foot: Vector3, angle: number, longM: number, riseM: number, wideM: number, low: Color, high: Color, tipM = riseM * 0.35): void {
  const out = at(Math.cos(angle), 0, Math.sin(angle));
  const side = at(-out.z, 0, out.x).multiplyScalar(wideM);
  const middle = foot.clone().addScaledVector(out, longM * 0.55).setY(foot.y + riseM);
  const tip = foot.clone().addScaledVector(out, longM).setY(foot.y + tipM);
  for (const [place, color] of [[foot, low], [middle.clone().sub(side), high], [middle.clone().add(side), high], [middle.clone().sub(side), high], [middle.clone().add(side), high], [tip, high]] as const) shape.corner(place, UP, color);
}

const TULIPS = { redTulips: 0xd2281e, yellowTulips: 0xf2c11c, pinkTulips: 0xe782ac } as const;

/** From close by, or simple. */
export function cropShape(kind: CropKind, isNear: boolean): BufferGeometry {
  const random = randomNumbers(61);
  const shape = new Shape();
  const ball = (middle: Vector3, radius: Vector3, twigs: number, twigSize: number, dark: number, light: number, isRound = false) =>
    shape.leaves(middle, radius, at(middle.x, 0, 0), twigs, twigSize, new Color(dark), new Color(light), random, isRound);
  switch (kind) {
    case "wheat": stalks(shape, isNear ? 46 : 15, 0.85, isNear ? 0.02 : 0.07, [0x8c7a3a, 0xc9a450, 0xe2c06a], 0.16, random); break;
    case "rapeseed": stalks(shape, isNear ? 42 : 15, 1.05, isNear ? 0.025 : 0.08, [0x4d6a2c, 0x7c9438, 0xf0d61e], isNear ? 0.26 : 0.42, random); break;
    case "rice": stalks(shape, isNear ? 48 : 15, 0.7, isNear ? 0.022 : 0.08, [0x4c7a2c, 0x8fbb48, 0xb9cc62], 0.14, random); break;
    case "maize":
      for (const x of isNear ? [-0.45, 0, 0.43] : [-0.3, 0.3]) {
        const foot = at(x, -0.1, 0.1 * (random() - 0.5));
        const [dark, light] = [new Color(0x3f6425), new Color(0x8fb04a)];
        if (isNear) shape.stick(foot, foot.clone().setY(2), 0.018, 0.01, new Color(0x6c8a3a));
        const count = isNear ? 9 : 5;
        for (let i = 0; i < count; i++) blade(shape, foot.clone().setY(0.25 + (1.5 * i) / count), i * 2.6 + random(), 0.75, 0.38, isNear ? 0.05 : 0.11, dark, light);
        for (let i = 0; i < 3; i++) blade(shape, foot.clone().setY(1.95), i * 2.1, 0.2, 0.28, 0.025, light, new Color(0xcdb56a));
      }
      break;
    case "sunflower":
      for (const x of [-0.3, 0.3]) {
        const highM = 1.55 + 0.25 * random();
        const [foot, neck] = [at(x, -0.1, 0), at(x, highM, 0)];
        const [stem, leaf, pale] = [new Color(0x5f7c34), new Color(0x284a1c), new Color(0x557c33)];
        if (isNear) shape.stick(foot, neck, 0.02, 0.015, stem);
        for (let i = 0; i < (isNear ? 10 : 5); i++) blade(shape, at(x, 0.16 + 0.135 * i * (isNear ? 1 : 2), 0), i * 2.4 + random(), 0.4, 0.08, isNear ? 0.15 : 0.2, leaf, pale, -0.16);
        // All heads look the same way, and a little down.
        const face = at(0.1 * (random() - 0.5), -0.28, 1).normalize();
        const side = at(1, 0, 0);
        const up = side.clone().cross(face).normalize().negate();
        const middle = neck.clone().addScaledVector(face, 0.06);
        const edge = (angle: number, radius: number, lift = 0) => middle.clone().addScaledVector(side, Math.cos(angle) * radius).addScaledVector(up, Math.sin(angle) * radius).addScaledVector(face, lift);
        const disc = (radius: number, lift: number, count: number, color: Color) => {
          for (let i = 0; i < count; i++) for (const place of [edge(0, 0, lift), edge((i / count) * 6.283, radius, lift), edge(((i + 1) / count) * 6.283, radius, lift)]) shape.corner(place, UP, color);
        };
        const petals = isNear ? 13 : 5;
        if (isNear) for (let i = 0; i < petals; i++) for (const [angle, radius] of [[-0.4, 0.09], [0.4, 0.09], [0, 0.29]] as const) shape.corner(edge((i / petals) * 6.283 + angle, radius), UP, new Color(radius > 0.1 ? 0xffd012 : 0xf0a80c));
        else disc(0.23, 0, petals, new Color(0xf2b81a));
        disc(0.1, 0.02, isNear ? 9 : 4, new Color(0x4a2f16));
      }
      break;
    case "lavender": {
      ball(at(0, 0.16, 0), at(0.56, 0.22, 0.42), 0, 0, 0x5d6b52, isNear ? 0x93a184 : 0x9a86c4);
      const count = isNear ? 64 : 12;
      for (let i = 0; i < count; i++) {
        const [around, away] = [i * 2.39996, Math.sqrt((i + 0.5) / count)];
        const out = at(Math.cos(around) * away, 0, Math.sin(around) * away);
        const foot = at(out.x * 0.4, 0.2, out.z * 0.28);
        const end = at(out.x * 0.72, 0.68 - 0.2 * away ** 2 + 0.06 * random(), out.z * 0.56);
        const side = at(-out.z, 0, out.x).normalize().multiplyScalar(isNear ? 0.022 : 0.075);
        const half = foot.clone().lerp(end, 0.5);
        const [stem, deep, pale] = [new Color(0x7e9170), new Color(0x5b459c), new Color(0xa68ddb).multiplyScalar(0.9 + 0.25 * random())];
        for (const [place, color] of [[foot, stem], [half.clone().sub(side), deep], [half.clone().add(side), deep], [half.clone().sub(side), deep], [half.clone().add(side), deep], [end, pale]] as const) shape.corner(place, UP, color);
      }
      break;
    }
    case "vines":
      if (isNear) {
        shape.stick(at(0, -0.15, 0), at(0.05, 0.8, 0), 0.035, 0.025, new Color(0x5b4838));
        shape.stick(at(-0.75, -0.15, 0), at(-0.75, 1.75, 0), 0.03, 0.03, new Color(0x8d8272));
        for (const [x, y] of [[-0.45, 0.92], [0.4, 0.98], [-0.1, 1.42], [0.55, 1.4]] as const) ball(at(x, y, 0), at(0.55, 0.42, 0.26), 17, 0.19, 0x3c5a22, 0x9ab553);
      } else ball(at(0, 1.12, 0), at(0.98, 0.72, 0.3), 9, 0.3, 0x3c5a22, 0x9ab553);
      break;
    case "tea":
      // Cut smooth, in one long round hedge.
      ball(at(0, 0.25, 0), at(1.35, 0.58, 0.76), 0, 0, 0x2f5a22, 0x8cbb45, isNear);
      if (isNear) ball(at(0, 0.3, 0), at(1.3, 0.63, 0.82), 54, 0.1, 0x3f6f28, 0xa3cf52);
      break;
    case "potatoes":
      ball(at(0, 0.22, 0), at(0.55, 0.32, 0.45), isNear ? 22 : 7, isNear ? 0.17 : 0.26, 0x35592a, 0x86a854);
      if (isNear) shape.blossoms(at(0, 0.26, 0), at(0.55, 0.36, 0.45), 7, 0.035, new Color(0xf3eef5), random);
      break;
    default: {
      const petal = new Color(TULIPS[kind]);
      const count = isNear ? 15 : 9;
      for (let i = 0; i < count; i++) {
        const [x, z] = [1.15 * ((i + 0.5) / count - 0.5), 0.75 * (((i * 0.618) % 1) - 0.5)];
        const top = 0.36 + 0.08 * random();
        const [leaf, pale] = [new Color(0x4f7a4a), new Color(0x8bab7a)];
        for (let n = 0; n < (isNear ? 3 : 1); n++) blade(shape, at(x, -0.05, z), n * 2.1 + i, 0.17, 0.3, isNear ? 0.03 : 0.07, leaf, pale);
        // A cup: wide in the middle, and with a few points.
        const sides = isNear ? 5 : 3;
        const wide = isNear ? 0.045 : 0.06;
        for (let n = 0; n < sides; n++) {
          const edge = (k: number, y: number, radius: number) => at(x + Math.cos((k / sides) * 6.283) * radius, top + y, z + Math.sin((k / sides) * 6.283) * radius);
          const [dark, light] = [petal.clone().multiplyScalar(0.75), petal.clone().multiplyScalar(0.95 + 0.2 * random())];
          for (const [place, color] of [[at(x, top, z), dark], [edge(n, 0.05, wide), petal], [edge(n + 1, 0.05, wide), petal], [edge(n, 0.05, wide), petal], [edge(n + 1, 0.05, wide), petal], [edge(n + 0.5, 0.12, wide * 0.7), light]] as const) shape.corner(place, UP, color);
        }
        if (isNear) for (const [dx, y] of [[-0.006, 0], [0.006, 0], [0, top + 0.02]] as const) shape.corner(at(x + dx, y, z), UP, leaf);
      }
    }
  }
  return shape.build();
}
