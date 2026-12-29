// SPDX-License-Identifier: AGPL-3.0-or-later
import { BoxGeometry, ConeGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshPhongMaterial } from "three";
import type { TrophyShape } from "../core/ride/prize.ts";
import { lampLit } from "./lamps.ts";
import { ball, eyes, modelOf, put, round, treatParts, tube } from "./treats.ts";

const GOLD = lampLit(new MeshPhongMaterial({ color: 0xe9a911, specular: 0xfff0b0, shininess: 70, emissive: 0x4a2c00, side: DoubleSide }));
const PALE_GOLD = lampLit(new MeshPhongMaterial({ color: 0xffd75e, specular: 0xffffff, shininess: 90, emissive: 0x4a2c00, side: DoubleSide }));
const WOOD = 0x4a2d1c;
const PEDESTAL_M = 0.42;
const MANY = 20; // a snack of so many parts, such as the banana, would get stripes

/** About 1 high, with the front along z. */
const SHAPES: Record<TrophyShape, (group: Group) => void> = {
  duck: treatParts("duck"),
  pot(group) {
    put(group, round([0, 0], [0.4, 0], [0.47, 0.1], [0.47, 0.5]), 0, [0, 0.05, 0]);
    put(group, round([0.5, 0], [0.4, 0.13], [0, 0.18]), 1, [0, 0.56, 0], [0, 0, 0.12]);
    put(group, ball(0.07), 0, [-0.03, 0.8, 0]);
    for (const side of [-1, 1]) put(group, tube([[side * 0.45, 0.42, 0], [side * 0.62, 0.42, 0], [side * 0.62, 0.28, 0], [side * 0.45, 0.28, 0]], 0.035), 1);
    eyes(group, 0.38, 0.47, 0.09);
  },
  banana: treatParts("banana"),
  bottle(group) {
    put(group, round([0, 0], [0.19, 0], [0.2, 0.03], [0.2, 0.42], [0.08, 0.68], [0.075, 0.82], [0, 0.82]), 0);
    put(group, round([0.09, 0], [0.085, 0.14], [0, 0.14]), 1, [0, 0.68, 0]);
    // The cork is on its way.
    put(group, round([0, 0], [0.055, 0], [0.055, 0.08], [0.09, 0.1], [0.085, 0.16], [0, 0.19]), 1, [0.12, 0.98, 0], [0, 0, -0.5]);
    for (const [x, y] of [[0, 0.9], [0.07, 0.94], [-0.06, 0.96], [-0.02, 1.03]] as const) put(group, ball(0.025), 1, [x, y, 0.02]);
    eyes(group, 0.34, 0.19);
  },
  slipper(group) {
    put(group, ball(0.5), 0, [0, 0.12, 0]).scale.set(0.5, 0.18, 1);
    put(group, ball(0.36), 1, [0, 0.24, 0.17]).scale.set(0.72, 0.75, 0.85);
    for (const side of [-1, 1]) put(group, ball(0.09), 0, [side * 0.16, 0.56, 0.12]).scale.set(0.6, 1.9, 0.5); // a rabbit slipper
    eyes(group, 0.36, 0.42, 0.085);
  },
  clock(group) {
    put(group, new CylinderGeometry(0.4, 0.4, 0.22, 36), 0, [0, 0.5, 0], [Math.PI / 2, 0, 0]);
    put(group, new CylinderGeometry(0.33, 0.33, 0.24, 36), 1, [0, 0.5, 0], [Math.PI / 2, 0, 0]);
    for (const side of [-1, 1]) {
      put(group, ball(0.16), 1, [side * 0.24, 0.93, 0], [0, 0, -side * 0.5]).scale.set(1, 0.7, 1);
      put(group, new CylinderGeometry(0.035, 0.05, 0.25, 10), 0, [side * 0.25, 0.1, 0], [0, 0, side * 0.45]);
    }
    put(group, new BoxGeometry(0.035, 0.24, 0.02), WOOD, [0.05, 0.42, 0.13], [0, 0, 0.6]);
    put(group, new BoxGeometry(0.035, 0.17, 0.02), WOOD, [-0.06, 0.38, 0.13], [0, 0, -0.9]);
    eyes(group, 0.62, 0.13, 0.08);
  },
  house(group) {
    put(group, new BoxGeometry(0.7, 0.5, 0.5), 0, [0, 0.25, 0]);
    put(group, new ConeGeometry(0.6, 0.38, 4), 1, [0.08, 0.86, 0], [0, Math.PI / 4, 0.16]); // the roof is loose
    put(group, new BoxGeometry(0.14, 0.24, 0.03), WOOD, [0, 0.12, 0.25]);
    eyes(group, 0.36, 0.26, 0.085);
  },
  mountain(group) {
    for (const side of [-1, 1]) {
      put(group, new CylinderGeometry(0.06, 0.05, 0.3, 12), 0, [side * 0.18, 0.17, 0]);
      put(group, ball(0.1), 1, [side * 0.18, 0.05, 0.06]).scale.set(1, 0.6, 1.6);
    }
    put(group, new ConeGeometry(0.5, 0.75, 7), 0, [0, 0.66, 0]);
    put(group, new ConeGeometry(0.19, 0.28, 7), 1, [0, 0.91, 0]);
    eyes(group, 0.58, 0.3, 0.085);
  },
  ship(group) {
    put(group, ball(0.5), 0, [0, 0.27, 0]).scale.set(1.1, 0.42, 0.55);
    put(group, new CylinderGeometry(0.52, 0.5, 0.05, 28), 1, [0, 0.38, 0]).scale.set(1.1, 1, 0.58);
    put(group, new CylinderGeometry(0.025, 0.03, 0.75, 10), WOOD, [0, 0.74, 0]);
    put(group, new ConeGeometry(0.36, 0.6, 3), 1, [0.02, 0.8, 0], [0, Math.PI / 6, 0]).scale.set(1, 1, 0.12);
    eyes(group, 0.25, 0.27, 0.08);
  },
};

/** A golden thing on a wooden block. It looks back at the rider. */
export function trophyModel(shape: TrophyShape, sizeM: number): Group {
  return modelOf((group) => {
    const thing = new Group();
    SHAPES[shape](thing);
    thing.position.y = PEDESTAL_M;
    // Everything becomes gold, but the eyes and what is made of wood stay as they are.
    const kept = new Set([0xffffff, 0x14161a, WOOD]);
    let count = 0;
    thing.traverse((part) => {
      if (!(part instanceof Mesh) || kept.has(part.material.color?.getHex())) return;
      const color = part.material.color.getHex();
      part.material = color === 1 || (thing.children.length < MANY && color !== 0 && count++ % 3 === 2) ? PALE_GOLD : GOLD;
    });
    group.add(thing);
    put(group, new CylinderGeometry(0.36, 0.44, PEDESTAL_M - 0.06, 28), WOOD, [0, (PEDESTAL_M - 0.06) / 2, 0]);
    put(group, new CylinderGeometry(0.42, 0.42, 0.06, 28), GOLD, [0, PEDESTAL_M - 0.03, 0]);
    put(group, new BoxGeometry(0.34, 0.14, 0.04), PALE_GOLD, [0, 0.2, 0.39]);
  }, sizeM);
}
