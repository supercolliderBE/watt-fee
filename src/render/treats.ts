// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  BoxGeometry, CapsuleGeometry, CatmullRomCurve3, ConeGeometry, CylinderGeometry, DoubleSide, ExtrudeGeometry, Group, LatheGeometry, Mesh, MeshLambertMaterial, MeshPhongMaterial, Shape,
  SphereGeometry, TorusGeometry, TubeGeometry, Vector2, Vector3, type BufferGeometry,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { TreatKind } from "../world/roadside.ts";
import { lampLit } from "./lamps.ts";
import { picture, write } from "./picture.ts";

// Giant snacks with eyes. They are made about 1 high, with the front along z, and then made larger.

type Spot = [x: number, y: number, z: number];

const paints = new Map<number, MeshLambertMaterial>();
/** The same material for the same colour, for all snacks. */
function paint(color: number): MeshLambertMaterial {
  const made = paints.get(color) ?? lampLit(new MeshLambertMaterial({ color, side: DoubleSide }));
  paints.set(color, made);
  return made;
}

export function put(group: Group, shape: BufferGeometry, color: number | MeshLambertMaterial | MeshPhongMaterial, at: Spot = [0, 0, 0], turn: Spot = [0, 0, 0]): Mesh {
  const mesh = new Mesh(shape, typeof color === "number" ? paint(color) : color);
  mesh.position.set(...at);
  mesh.rotation.set(...turn);
  group.add(mesh);
  return mesh;
}

export const ball = (radius: number) => new SphereGeometry(radius, 20, 14);
/** A round form, given as pairs of radius and height from the bottom up. */
export const round = (...corners: [radius: number, height: number][]) => new LatheGeometry(corners.map(([x, y]) => new Vector2(x, y)), 32);
export const tube = (points: Spot[], radius: number) => new TubeGeometry(new CatmullRomCurve3(points.map((p) => new Vector3(...p))), 64, radius, 14);

/** Two eyes that do not quite look the same way. */
export function eyes(group: Group, y: number, z: number, size = 0.075, middle = 0): void {
  for (const side of [-1, 1]) {
    const x = middle + side * size * 1.15;
    put(group, ball(size), 0xffffff, [x, y, z]);
    put(group, ball(size * 0.5), 0x14161a, [x + size * (side < 0 ? 0.3 : -0.05), y + size * (side < 0 ? -0.15 : 0.3), z + size * 0.68]);
  }
}

const MODELS: Record<TreatKind, (group: Group) => void> = {
  wine(group) {
    put(group, round([0, 0], [0.17, 0], [0.18, 0.02], [0.18, 0.56], [0.15, 0.66], [0.07, 0.74], [0.06, 0.8], [0.06, 0.97]), 0x1f4a2c);
    put(group, new CylinderGeometry(0.066, 0.066, 0.17, 24), 0x8c1f2f, [0, 0.92, 0]);
    const label = picture(512, 384, (pen) => {
      pen.fillStyle = "#f3ead2";
      pen.fillRect(0, 0, 512, 384);
      pen.strokeStyle = "#8c1f2f";
      pen.lineWidth = 10;
      pen.strokeRect(18, 18, 476, 348);
      write(pen, "CHÂTEAU", 256, 104, 76, "#8c1f2f", 440);
      write(pen, "Mal aux Jambes", 256, 206, 60, "#2a2320", 440); // "sore legs"
      write(pen, "Grand Cru, 21 %", 256, 300, 44, "#2a2320", 440);
    });
    put(group, new CylinderGeometry(0.184, 0.184, 0.27, 24, 1, true, -1, 2), label, [0, 0.23, 0]);
    eyes(group, 0.5, 0.17);
  },
  croissant(group) {
    // Its points are its feet.
    for (let i = 0; i <= 10; i++) {
      const angle = (i / 10) * Math.PI * 1.1 - Math.PI * 0.05;
      const thick = 0.13 + 0.09 * Math.sin((i / 10) * Math.PI);
      const part = put(group, ball(thick), i % 2 ? 0xc9852f : 0xdb9a41, [0.42 * Math.cos(angle), 0.1 + 0.55 * Math.sin(angle), 0], [0, 0, angle]);
      part.scale.set(1.08, 0.72, 1);
    }
    eyes(group, 0.68, 0.2);
  },
  cheese(group) {
    const side = new Shape([new Vector2(-0.55, 0), new Vector2(0.5, 0), new Vector2(0.5, 0.62)]);
    put(group, new ExtrudeGeometry(side, { depth: 0.5, bevelSize: 0.02, bevelThickness: 0.02 }), 0xf3c545, [0, 0, -0.25]);
    for (const [x, y, size] of [[-0.12, 0.12, 0.06], [0.36, 0.13, 0.08], [0.13, 0.09, 0.04], [0.41, 0.5, 0.04]] as const) {
      put(group, new CylinderGeometry(size, size, 0.02, 20), 0xc79327, [x, y, 0.27], [Math.PI / 2, 0, 0]);
    }
    eyes(group, 0.34, 0.27, 0.075, 0.2);
  },
  pizza(group) {
    const slice = new Shape([new Vector2(0, -0.04), new Vector2(0.4, 0.86), new Vector2(-0.4, 0.86)]);
    put(group, new ExtrudeGeometry(slice, { depth: 0.06, bevelSize: 0.015, bevelThickness: 0.015 }), 0xf2c14e, [0, 0, -0.03]);
    put(group, new CapsuleGeometry(0.075, 0.76, 6, 16), 0xb9772f, [0, 0.89, 0], [0, 0, Math.PI / 2]);
    for (const [x, y] of [[-0.2, 0.72], [0.19, 0.7], [0.02, 0.4], [-0.02, 0.2]] as const) put(group, new CylinderGeometry(0.075, 0.075, 0.03, 20), 0xb5342a, [x, y, 0.055], [Math.PI / 2, 0, 0]);
    for (const [x, y, turn] of [[0.02, 0.76, 0.5], [0.13, 0.5, -0.6], [-0.12, 0.5, 0.9]] as const) put(group, ball(0.05), 0x3e7d35, [x, y, 0.05], [0, 0, turn]).scale.set(1, 0.5, 0.4);
    for (const x of [-0.18, 0.12]) put(group, new CapsuleGeometry(0.022, 0.13, 4, 10), 0xf2c14e, [x, x > 0 ? 0.24 : 0.4, 0.03]); // dripping
    eyes(group, 0.6, 0.08);
  },
  espresso(group) {
    put(group, round([0, 0.02], [0.3, 0.02], [0.52, 0.09], [0.52, 0.11], [0.3, 0.05]), 0xf4f1ea);
    put(group, round([0, 0.05], [0.2, 0.05], [0.24, 0.1], [0.36, 0.45], [0.38, 0.72], [0.35, 0.72], [0.33, 0.6]), 0xf4f1ea);
    put(group, new CylinderGeometry(0.345, 0.345, 0.02, 32), 0x4a2a17, [0, 0.67, 0]);
    put(group, new TorusGeometry(0.14, 0.04, 12, 24), 0xf4f1ea, [0.42, 0.45, 0]);
    for (const [y, color] of [[0.22, 0x2f8f4e], [0.17, 0xc8372d]] as const) put(group, new CylinderGeometry(0.29 + (y - 0.2) * 0.35, 0.275 + (y - 0.2) * 0.35, 0.04, 32, 1, true), color, [0, y, 0]);
    eyes(group, 0.5, 0.35, 0.09);
  },
  gelato(group) {
    put(group, new ConeGeometry(0.21, 0.6, 24), 0xd29a4e, [0, 0.27, 0], [Math.PI, 0, 0]);
    put(group, new TorusGeometry(0.2, 0.03, 10, 28), 0xc08539, [0, 0.56, 0], [Math.PI / 2, 0, 0]);
    put(group, ball(0.18), 0x9ed3a0, [-0.13, 0.66, 0]);
    put(group, ball(0.18), 0xf3a6b8, [0.13, 0.66, 0]);
    put(group, ball(0.18), 0xfbefcf, [0, 0.87, 0]);
    put(group, ball(0.05), 0xc8242f, [0, 1.07, 0]);
    eyes(group, 0.88, 0.16, 0.06);
  },
  pretzel(group) {
    const line: Spot[] = [[-0.3, 0.2, 0.09], [-0.08, 0.36, 0.09], [0.08, 0.5, 0.02], [0.33, 0.72, 0], [0.24, 0.93, 0], [0.05, 0.84, 0]];
    const other = line.map(([x, y, z]): Spot => [-x, y, -z]);
    for (const half of [line, other]) put(group, tube(half, 0.065), 0x9a531f);
    // The large bow at the bottom joins both ends at the top.
    put(group, tube([[0.05, 0.84, 0], [0, 0.8, 0], [-0.05, 0.84, 0]], 0.065), 0x9a531f);
    put(group, tube([[0.33, 0.72, 0], [0.47, 0.5, 0], [0.36, 0.2, 0], [0, 0.07, 0], [-0.36, 0.2, 0], [-0.47, 0.5, 0], [-0.33, 0.72, 0]], 0.08), 0x9a531f);
    for (const [x, y] of [[0.44, 0.42], [-0.45, 0.45], [0.2, 0.12], [-0.2, 0.13], [0, 0.08], [0.41, 0.62], [-0.4, 0.27], [0.36, 0.25]] as const) put(group, ball(0.017), 0xffffff, [x, y, 0.08]);
    eyes(group, 0.83, 0.08);
  },
  beer(group) {
    put(group, new CylinderGeometry(0.27, 0.27, 0.72, 24), 0xeca92a, [0, 0.38, 0]);
    for (const y of [0.03, 0.73]) put(group, new TorusGeometry(0.27, 0.03, 10, 32), 0xe9f0f2, [0, y, 0], [Math.PI / 2, 0, 0]);
    put(group, new TorusGeometry(0.19, 0.045, 12, 24), 0xe9f0f2, [0.32, 0.4, 0]);
    for (let i = 0; i < 8; i++) put(group, ball(0.12), 0xfffbf0, [0.19 * Math.cos((i * Math.PI) / 4), 0.78 + 0.03 * (i % 3), 0.19 * Math.sin((i * Math.PI) / 4)]);
    put(group, ball(0.2), 0xfffbf0, [0, 0.83, 0]);
    put(group, new CapsuleGeometry(0.04, 0.16, 4, 12), 0xfffbf0, [-0.17, 0.64, 0.2]); // foam that runs down
    eyes(group, 0.5, 0.26);
  },
  cowbell(group) {
    put(group, round([0.36, 0.1], [0.38, 0.14], [0.31, 0.3], [0.24, 0.65], [0.16, 0.74], [0, 0.75]), 0xc9992e);
    put(group, new CylinderGeometry(0.03, 0.03, 0.3, 10), 0x5b4526, [0, 0.2, 0]);
    put(group, ball(0.08), 0x5b4526, [0, 0.07, 0]);
    put(group, new TorusGeometry(0.15, 0.05, 10, 28), 0x8a2f26, [0, 0.83, 0]);
    // A white flower, as on real ones.
    for (let i = 0; i < 6; i++) put(group, ball(0.035), 0xffffff, [0.055 * Math.cos((i * Math.PI) / 3), 0.32 + 0.055 * Math.sin((i * Math.PI) / 3), 0.31]);
    put(group, ball(0.03), 0xf2b632, [0, 0.32, 0.33]);
    eyes(group, 0.55, 0.25);
  },
  duck(group) {
    put(group, ball(0.38), 0xf7cf2d, [0, 0.27, -0.08]).scale.set(1, 0.75, 1.15);
    put(group, new ConeGeometry(0.16, 0.3, 16), 0xf7cf2d, [0, 0.43, -0.5], [-0.8, 0, 0]);
    for (const side of [-1, 1]) put(group, ball(0.2), 0xeebd1c, [side * 0.34, 0.31, -0.12], [0.2, 0, 0]).scale.set(0.45, 0.7, 1.2);
    put(group, ball(0.25), 0xf7cf2d, [0, 0.72, 0.13]);
    put(group, ball(0.11), 0xf07f1f, [0, 0.66, 0.39]).scale.set(1.2, 0.45, 1);
    eyes(group, 0.8, 0.33, 0.065);
  },
  banana(group) {
    const line: Spot[] = [[-0.12, 0.06, 0], [0.1, 0.22, 0], [0.2, 0.5, 0], [0.12, 0.8, 0], [-0.04, 0.97, 0]];
    const path = new CatmullRomCurve3(line.map((p) => new Vector3(...p)));
    for (let i = 0; i <= 60; i++) {
      const { x, y } = path.getPoint(i / 60);
      put(group, ball(0.05 + 0.1 * Math.sin((i / 60) * Math.PI) ** 0.6), 0xf6d534, [x, y, 0]);
    }
    put(group, tube([[-0.02, 0.95, 0], [-0.08, 1.02, 0], [-0.12, 1.08, 0]], 0.03), 0x7a5a24);
    put(group, ball(0.045), 0x5b431c, [-0.15, 0.04, 0]);
    eyes(group, 0.62, 0.13, 0.065, 0.18);
  },
  fries(group) {
    for (let i = 0; i < 15; i++) {
      const [column, row] = [i % 5, Math.floor(i / 5)];
      put(group, new BoxGeometry(0.085, 0.62, 0.085), i % 2 ? 0xf5cf57 : 0xe9b93c, [(column - 2) * 0.115, 0.6 + 0.09 * Math.sin(i * 2.4), (row - 1) * 0.11], [0.06 * Math.sin(i * 1.7), 0, (2 - column) * 0.09]);
    }
    const front = new Shape([new Vector2(-0.27, 0), new Vector2(0.27, 0), new Vector2(0.36, 0.6), new Vector2(0, 0.5), new Vector2(-0.36, 0.6)]);
    put(group, new ExtrudeGeometry(front, { depth: 0.4, bevelEnabled: false }), 0xc8322b, [0, 0, -0.2]);
    eyes(group, 0.34, 0.2, 0.085);
  },
  waffle(group) {
    put(group, new BoxGeometry(0.72, 0.92, 0.1), 0xb87430, [0, 0.47, -0.03]);
    for (let i = 0; i <= 4; i++) put(group, new BoxGeometry(0.05, 0.92, 0.09), 0xdca04a, [-0.335 + i * 0.1675, 0.47, 0.05]);
    for (let i = 0; i <= 5; i++) put(group, new BoxGeometry(0.72, 0.05, 0.09), 0xdca04a, [0, 0.035 + i * 0.174, 0.05]);
    for (const [x, y, size] of [[0, 0.98, 0.15], [-0.15, 0.93, 0.12], [0.15, 0.93, 0.12]] as const) put(group, ball(size), 0xfffbf0, [x, y, 0.02]);
    put(group, ball(0.07), 0xc8242f, [0, 1.15, 0.02]);
    eyes(group, 0.62, 0.12);
  },
  chocolate(group) {
    put(group, new BoxGeometry(0.62, 1, 0.09), 0x4d2a18, [0, 0.52, 0]);
    for (let i = 0; i < 12; i++) put(group, new BoxGeometry(0.17, 0.2, 0.06), 0x633a22, [((i % 3) - 1) * 0.197, 0.16 + Math.floor(i / 3) * 0.24, 0.06]);
    put(group, new BoxGeometry(0.66, 0.4, 0.17), 0xc8242f, [0, 0.2, 0.01]);
    put(group, new BoxGeometry(0.2, 0.065, 0.02), 0xffffff, [0, 0.2, 0.1]);
    put(group, new BoxGeometry(0.065, 0.2, 0.02), 0xffffff, [0, 0.2, 0.1]);
    eyes(group, 0.68, 0.11);
  },
  sushi(group) {
    put(group, new CapsuleGeometry(0.24, 0.6, 8, 20), 0xf7f5ee, [0, 0.24, 0], [0, 0, Math.PI / 2]).scale.set(1, 1, 0.95);
    put(group, new CapsuleGeometry(0.23, 0.72, 8, 20), 0xf47f4f, [0, 0.47, 0], [0, 0, Math.PI / 2]).scale.set(0.55, 1, 1.05);
    for (const x of [-0.42, -0.24, 0.26, 0.42]) put(group, new TorusGeometry(0.185, 0.014, 8, 24), 0xfcc7a4, [x, 0.47, 0], [0, Math.PI / 2 + 0.3, 0]).scale.set(1.3, 0.7, 1);
    put(group, new CylinderGeometry(0.262, 0.262, 0.17, 28), 0x1f3328, [0, 0.32, 0], [0, 0, Math.PI / 2]).scale.set(1.12, 1, 1);
    eyes(group, 0.62, 0.22);
  },
  onigiri(group) {
    const rice = new Shape();
    rice.moveTo(-0.3, 0.06);
    rice.lineTo(0.3, 0.06);
    rice.quadraticCurveTo(0.5, 0.08, 0.4, 0.28);
    rice.lineTo(0.13, 0.78);
    rice.quadraticCurveTo(0, 0.96, -0.13, 0.78);
    rice.lineTo(-0.4, 0.28);
    rice.quadraticCurveTo(-0.5, 0.08, -0.3, 0.06);
    put(group, new ExtrudeGeometry(rice, { depth: 0.2, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 4 }), 0xf7f5ee, [0, 0, -0.1]);
    put(group, new BoxGeometry(0.3, 0.32, 0.36), 0x1f3328, [0, 0.16, 0]);
    eyes(group, 0.52, 0.16);
  },
  paella(group) {
    // The pan stands on its edge, or a rider would not see what is in it.
    put(group, new CylinderGeometry(0.48, 0.42, 0.12, 36), 0x2c2f33, [0, 0.5, -0.02], [Math.PI / 2, 0, 0]);
    put(group, new CylinderGeometry(0.43, 0.43, 0.03, 36), 0xeeb02f, [0, 0.5, 0.05], [Math.PI / 2, 0, 0]);
    for (const side of [-1, 1]) put(group, new TorusGeometry(0.09, 0.025, 8, 20), 0xc8322b, [side * 0.52, 0.5, 0]);
    for (const angle of [0.5, 1.7, 2.7, 3.7, 4.7, 5.6]) put(group, new TorusGeometry(0.065, 0.028, 8, 16, 4.4), 0xf07a4a, [0.29 * Math.cos(angle), 0.5 + 0.29 * Math.sin(angle), 0.08], [0, 0, angle]);
    for (let i = 0; i < 14; i++) put(group, ball(0.022), 0x4c9a3b, [0.36 * Math.cos(i * 2.4) * ((i % 3) + 1) / 3, 0.5 + 0.36 * Math.sin(i * 2.4) * ((i % 3) + 1) / 3, 0.07]);
    eyes(group, 0.55, 0.09, 0.085);
  },
  sangria(group) {
    put(group, round([0, 0], [0.2, 0], [0.31, 0.2], [0.3, 0.42], [0.2, 0.62], [0.2, 0.74]), 0x9c1f35);
    put(group, round([0.2, 0.74], [0.24, 0.9], [0.22, 0.9], [0.18, 0.74]), 0xe3eef0);
    put(group, new TorusGeometry(0.2, 0.035, 10, 24), 0xe3eef0, [0.3, 0.58, 0]);
    const slice = put(group, new CylinderGeometry(0.17, 0.17, 0.04, 28), 0xf39a26, [-0.18, 0.92, 0.05], [Math.PI / 2, 0, 0]);
    slice.add(new Mesh(new CylinderGeometry(0.14, 0.14, 0.05, 28), paint(0xffc566)));
    put(group, new CylinderGeometry(0.018, 0.018, 0.6, 8), 0xf4f1ea, [0.1, 0.95, 0], [0, 0, -0.25]);
    eyes(group, 0.42, 0.28, 0.085);
  },
  teapot(group) {
    put(group, ball(0.36), 0x2e5c8a, [0, 0.36, 0]).scale.set(1, 0.92, 1);
    put(group, round([0, 0], [0.22, 0], [0.24, 0.06]), 0xf4f1ea);
    put(group, new CylinderGeometry(0.17, 0.2, 0.05, 28), 0xf4f1ea, [0, 0.68, 0]);
    put(group, ball(0.055), 0xf4f1ea, [0, 0.75, 0]);
    put(group, tube([[-0.28, 0.26, 0], [-0.46, 0.34, 0], [-0.52, 0.52, 0], [-0.62, 0.62, 0]], 0.06), 0x2e5c8a);
    put(group, new TorusGeometry(0.17, 0.04, 10, 24), 0x2e5c8a, [0.4, 0.4, 0]);
    for (let i = 0; i < 9; i++) put(group, ball(0.032), 0xf4f1ea, [0.35 * Math.sin(i * 0.32 - 1.28), 0.22, 0.35 * Math.cos(i * 0.32 - 1.28)]);
    eyes(group, 0.45, 0.33, 0.085);
  },
  egg(group) {
    // Sunny side forward.
    for (const [x, y, size] of [[0, 0.45, 0.4], [-0.25, 0.36, 0.26], [0.27, 0.4, 0.26], [0.1, 0.2, 0.2], [-0.12, 0.72, 0.2]] as const) put(group, ball(size), 0xfcfaf3, [x, y, 0]).scale.set(1, 1, 0.16);
    put(group, ball(0.21), 0xf7ab1e, [0, 0.46, 0.05]).scale.set(1, 1, 0.6);
    for (const [x, turn] of [[-0.55, 0.12], [0.58, -0.1]] as const) {
      put(group, new BoxGeometry(0.13, 0.85, 0.05), 0xb8433a, [x, 0.43, -0.02], [0, 0, turn]);
      put(group, new BoxGeometry(0.035, 0.85, 0.06), 0xf3d3c0, [x, 0.43, -0.01], [0, 0, turn]);
    }
    eyes(group, 0.5, 0.17, 0.07);
  },
  salmon(group) {
    put(group, ball(0.27), 0xef7d5b, [0, 0.6, 0]).scale.set(0.95, 1.55, 0.7); // it stands on its tail
    put(group, ball(0.23), 0xf6d9c6, [0, 0.56, 0.05]).scale.set(0.8, 1.45, 0.68);
    for (const side of [-1, 1]) {
      put(group, new ConeGeometry(0.12, 0.3, 4), 0xd8603f, [side * 0.12, 0.1, 0], [0, 0, side * 0.75]).scale.set(1, 1, 0.3);
      put(group, new ConeGeometry(0.08, 0.26, 4), 0xd8603f, [side * 0.3, 0.52, 0], [0, 0, side * 2.2]).scale.set(1, 1, 0.3);
    }
    put(group, new TorusGeometry(0.055, 0.022, 8, 18), 0xb8472c, [0, 0.68, 0.18]);
    eyes(group, 0.82, 0.16);
  },
  cake(group) {
    // A cream cake from Bled: crust, custard, cream, crust.
    for (const [y, high, color] of [[0.05, 0.08, 0xc98a3c], [0.27, 0.36, 0xf6d566], [0.56, 0.22, 0xfffbf0], [0.71, 0.08, 0xd79c4b]] as const) put(group, new BoxGeometry(0.76, high, 0.62), color, [0, y, 0]);
    for (let i = 0; i < 12; i++) put(group, ball(0.03), 0xffffff, [((i % 4) - 1.5) * 0.19, 0.755, (Math.floor(i / 4) - 1) * 0.2]);
    eyes(group, 0.38, 0.31, 0.095);
  },
  honey(group) {
    put(group, round([0, 0], [0.27, 0], [0.33, 0.07], [0.33, 0.55], [0.26, 0.64], [0.26, 0.7]), 0xe8991c);
    put(group, new CylinderGeometry(0.29, 0.29, 0.12, 32), 0xf4f1ea, [0, 0.74, 0]);
    const label = picture(384, 192, (pen) => {
      pen.fillStyle = "#fff6dc";
      pen.fillRect(0, 0, 384, 192);
      write(pen, "MED", 192, 100, 120, "#7a4a12"); // "honey"
    });
    put(group, new CylinderGeometry(0.335, 0.335, 0.22, 24, 1, true, -0.7, 1.4), label, [0, 0.17, 0]);
    // The bee on top is the one who worked for it.
    put(group, ball(0.1), 0xf2b632, [0, 0.92, 0]).scale.set(1.35, 1, 1);
    for (const x of [-0.06, 0.05]) put(group, new TorusGeometry(0.092, 0.016, 8, 20), 0x1c1a17, [x, 0.92, 0], [0, Math.PI / 2, 0]);
    for (const side of [-1, 1]) put(group, ball(0.08), 0xe8f2f6, [0, 1.04, side * 0.07], [side * 0.6, 0, 0]).scale.set(0.7, 1, 0.25);
    eyes(group, 0.42, 0.31, 0.085);
  },
  sausage(group) {
    put(group, new CapsuleGeometry(0.2, 0.42, 8, 20), 0xe0ab5e, [0, 0.36, -0.08]);
    put(group, new CapsuleGeometry(0.13, 0.82, 8, 20), 0xa8482a, [0, 0.56, 0.08]);
    put(group, tube(Array.from({ length: 12 }, (_, i): Spot => [i % 2 ? 0.06 : -0.06, 0.12 + i * 0.045, 0.21]), 0.022), 0xf2c21e);
    eyes(group, 0.84, 0.18);
  },
  burger(group) {
    put(group, new CylinderGeometry(0.44, 0.4, 0.16, 36), 0xd18f41, [0, 0.09, 0]);
    put(group, new CylinderGeometry(0.46, 0.46, 0.13, 36), 0x5d3320, [0, 0.24, 0]);
    put(group, new BoxGeometry(0.76, 0.03, 0.76), 0xf6b92c, [0, 0.32, 0], [0, 0.6, 0]);
    for (let i = 0; i < 14; i++) put(group, ball(0.11), 0x6aaf3c, [0.4 * Math.cos((i * Math.PI) / 7), 0.37 + 0.02 * (i % 2), 0.4 * Math.sin((i * Math.PI) / 7)]).scale.set(1, 0.35, 1);
    put(group, new CylinderGeometry(0.43, 0.43, 0.06, 36), 0xcf3a2c, [0, 0.42, 0]);
    put(group, new SphereGeometry(0.46, 32, 14, 0, 2 * Math.PI, 0, Math.PI / 2), 0xdc9a48, [0, 0.45, 0]).scale.set(1, 0.85, 1);
    for (let i = 0; i < 16; i++) {
      const [around, up] = [i * 2.4, 0.35 + 0.75 * (i / 16)];
      put(group, ball(0.022), 0xfbeecb, [0.46 * Math.sin(up) * Math.cos(around), 0.45 + 0.4 * Math.cos(up), 0.46 * Math.sin(up) * Math.sin(around)]);
    }
    eyes(group, 0.6, 0.43, 0.085);
  },
  donut(group) {
    put(group, new TorusGeometry(0.31, 0.18, 18, 40), 0xd39a52, [0, 0.49, 0]);
    put(group, new TorusGeometry(0.31, 0.175, 18, 40), 0xf08bb4, [0, 0.49, 0.03]);
    const colors = [0xffffff, 0x4fb3d9, 0xf7d23c, 0x67b84f];
    for (let i = 0; i < 26; i++) {
      const [angle, away] = [i * 2.4, 0.22 + 0.18 * ((i % 5) / 4)];
      put(group, new CapsuleGeometry(0.013, 0.05, 3, 6), colors[i % 4]!, [away * Math.cos(angle), 0.49 + away * Math.sin(angle), 0.03 + Math.sqrt(0.175 ** 2 - (away - 0.31) ** 2)], [0, 0, i]);
    }
    eyes(group, 0.79, 0.2);
  },
  pineapple(group) {
    put(group, ball(0.3), 0xdf9a1f, [0, 0.38, 0]).scale.set(1, 1.25, 1);
    for (let row = 0; row < 6; row++) {
      const up = (row - 2.5) / 3.2;
      const wide = 0.3 * Math.sqrt(1 - up ** 2);
      for (let i = 0; i < 12; i++) {
        const angle = ((i + (row % 2) / 2) * Math.PI) / 6;
        put(group, new ConeGeometry(0.05, 0.06, 4), 0xb9731a, [wide * Math.cos(angle), 0.38 + 0.375 * up, wide * Math.sin(angle)], [0, -angle, -Math.PI / 2]);
      }
    }
    for (let i = 0; i < 14; i++) {
      const [angle, lean] = [i * 2.4, 0.15 + 0.045 * i];
      const leaf = put(group, new ConeGeometry(0.05, 0.42, 6), i % 2 ? 0x3f8a3a : 0x57a344, [Math.cos(angle) * lean * 0.22, 0.9 - 0.008 * i, Math.sin(angle) * lean * 0.22]);
      leaf.rotation.set(Math.sin(angle) * lean, 0, -Math.cos(angle) * lean);
    }
    eyes(group, 0.5, 0.31, 0.085);
  },
  bean(group) {
    for (const side of [-1, 1]) put(group, ball(0.33), 0x5a321c, [side * 0.035, 0.5, 0], [0, 0, 0]).scale.set(0.98, 1.45, 0.75);
    put(group, tube([[0.03, 0.08, 0.13], [-0.05, 0.3, 0.235], [0.05, 0.55, 0.255], [-0.03, 0.8, 0.17], [0, 0.95, 0.06]], 0.022), 0x2e180d);
    eyes(group, 0.64, 0.23, 0.085);
  },
  avocado(group) {
    for (const [size, color, z] of [[1, 0x39512a, 0], [0.92, 0xa9c45a, 0.035], [0.8, 0xe3e08a, 0.06]] as const) {
      put(group, ball(0.36 * size), color, [0, 0.36, z]).scale.set(1, 1, 0.42);
      put(group, ball(0.24 * size), color, [0, 0.72, z]).scale.set(1, 1.1, 0.6);
      put(group, new CylinderGeometry(0.235 * size, 0.33 * size, 0.28, 24), color, [0, 0.58, z]).scale.set(1, 1, 0.46);
    }
    put(group, ball(0.16), 0x7d4a26, [0, 0.33, 0.16]);
    eyes(group, 0.7, 0.18);
  },
  pie(group) {
    put(group, new CylinderGeometry(0.47, 0.36, 0.36, 36), 0xc98a3f, [0, 0.19, 0]);
    put(group, new SphereGeometry(0.46, 32, 12, 0, 2 * Math.PI, 0, Math.PI / 2), 0xe0a754, [0, 0.37, 0]).scale.set(1, 0.42, 1);
    for (let i = 0; i < 22; i++) put(group, ball(0.07), 0xd3964a, [0.46 * Math.cos((i * Math.PI) / 11), 0.38, 0.46 * Math.sin((i * Math.PI) / 11)]);
    for (const [x, z, size] of [[0, 0, 0.15], [0.07, 0.1, 0.11], [-0.08, 0.08, 0.1]] as const) put(group, ball(size), 0xb3221c, [x, 0.56, z]).scale.set(1, 0.4, 1); // tomato sauce
    put(group, new CylinderGeometry(0.015, 0.015, 0.45, 8), 0xf4f1ea, [-0.2, 0.7, 0]);
    put(group, new BoxGeometry(0.24, 0.15, 0.015), 0x2b6b4a, [-0.07, 0.85, 0]);
    eyes(group, 0.24, 0.4, 0.09);
  },
  lamington(group) {
    put(group, new BoxGeometry(0.72, 0.36, 0.62), 0x4a2818, [0, 0.19, 0]);
    put(group, new BoxGeometry(0.72, 0.36, 0.62), 0x4a2818, [0, 0.62, 0]);
    put(group, new BoxGeometry(0.76, 0.09, 0.66), 0xfffbf0, [0, 0.405, 0]);
    // Coconut on all sides that show.
    for (let i = 0; i < 90; i++) {
      const [a, b] = [((i * 0.618) % 1) - 0.5, ((i * 0.414) % 1) - 0.5];
      const at: Spot = i % 3 === 0 ? [a * 0.68, 0.805, b * 0.58] : i % 3 === 1 ? [a * 0.68, 0.41 + b * 0.76, 0.315] : [(i % 2 ? 0.365 : -0.365), 0.41 + a * 0.76, b * 0.58];
      put(group, new BoxGeometry(0.05, 0.014, 0.014), 0xfbf7ea, at, [0, 0, i]);
    }
    eyes(group, 0.63, 0.31, 0.095);
  },
  boerewors(group) {
    // One long sausage, rolled up.
    put(group, tube(Array.from({ length: 60 }, (_, i): Spot => {
      const [angle, away] = [i * 0.31, 0.03 + i * 0.0066];
      return [away * Math.cos(angle), 0.49 + away * Math.sin(angle), 0];
    }), 0.062), 0x8e3f28);
    put(group, new CylinderGeometry(0.014, 0.014, 1.15, 8), 0xd8b98a, [0, 0.49, 0], [0, 0, Math.PI / 2 - 0.35]);
    eyes(group, 0.6, 0.07, 0.085);
  },
  potjie(group) {
    // An iron pot on three legs.
    put(group, ball(0.38), 0x2b2d30, [0, 0.45, 0]).scale.set(1, 0.85, 1);
    for (const angle of [0.5, 2.6, 4.7]) put(group, new CylinderGeometry(0.045, 0.03, 0.3, 10), 0x2b2d30, [0.24 * Math.cos(angle), 0.14, 0.24 * Math.sin(angle)]);
    put(group, new TorusGeometry(0.31, 0.035, 10, 36), 0x3b3e42, [0, 0.69, 0], [Math.PI / 2, 0, 0]);
    put(group, new SphereGeometry(0.31, 28, 10, 0, 2 * Math.PI, 0, Math.PI / 2), 0x35383c, [0.05, 0.76, 0], [0, 0, -0.2]).scale.set(1, 0.35, 1);
    put(group, ball(0.045), 0xc9ccd0, [0.08, 0.9, 0]);
    for (const [x, y, size] of [[-0.3, 0.72, 0.06], [-0.23, 0.74, 0.07], [-0.31, 0.62, 0.04]] as const) put(group, ball(size), 0xb0622b, [x, y, 0.13]); // it boils over
    eyes(group, 0.5, 0.35, 0.095);
  },
  penguin(group) {
    put(group, ball(0.3), 0x20262e, [0, 0.42, 0]).scale.set(1, 1.35, 0.95);
    put(group, ball(0.25), 0xf4f4ee, [0, 0.4, 0.085]).scale.set(0.95, 1.35, 0.85);
    put(group, ball(0.21), 0x20262e, [0, 0.85, 0]);
    put(group, new ConeGeometry(0.06, 0.2, 14), 0xf0982c, [0, 0.8, 0.27], [Math.PI / 2, 0, 0]);
    for (const side of [-1, 1]) {
      // It waves.
      put(group, ball(0.22), 0x20262e, [side * 0.36, side > 0 ? 0.62 : 0.44, 0], [0, 0, side > 0 ? -2.1 : -0.45]).scale.set(0.35, 1, 0.2);
      put(group, ball(0.11), 0xf0982c, [side * 0.14, 0.03, 0.12]).scale.set(1, 0.3, 1.4);
    }
    // A scarf, because it is cold.
    put(group, new TorusGeometry(0.19, 0.05, 10, 28), 0xd8402c, [0, 0.69, 0.01], [Math.PI / 2, 0, 0]);
    put(group, new CapsuleGeometry(0.045, 0.2, 4, 10), 0xd8402c, [0.13, 0.56, 0.24], [0.15, 0, 0.12]);
    eyes(group, 0.92, 0.16, 0.065);
  },
  polarbear(group) {
    // It sits, with a warm hat.
    put(group, ball(0.36), 0xf1e8d0, [0, 0.33, 0]).scale.set(1, 0.95, 0.9);
    put(group, ball(0.22), 0xfbf6e6, [0, 0.31, 0.16]).scale.set(1, 1.1, 0.8);
    put(group, ball(0.26), 0xf1e8d0, [0, 0.78, 0.04]);
    put(group, ball(0.13), 0xfbf6e6, [0, 0.71, 0.26]).scale.set(1.1, 0.8, 1);
    put(group, ball(0.045), 0x20262e, [0, 0.76, 0.38]).scale.set(1.3, 0.9, 0.8);
    for (const side of [-1, 1]) {
      put(group, ball(0.075), 0xf1e8d0, [side * 0.22, 0.94, 0]);
      put(group, ball(0.12), 0xf1e8d0, [side * 0.3, 0.5, 0.15], [0.6, 0, side * 0.5]).scale.set(0.8, 1.6, 0.8);
      put(group, ball(0.14), 0xf1e8d0, [side * 0.23, 0.1, 0.32]);
      put(group, ball(0.07), 0x5a4a44, [side * 0.23, 0.1, 0.43]).scale.set(1, 1, 0.4);
    }
    put(group, new SphereGeometry(0.22, 24, 10, 0, 2 * Math.PI, 0, Math.PI / 2), 0x2f6fa8, [0, 0.93, 0.02]);
    put(group, new TorusGeometry(0.21, 0.04, 10, 28), 0xf4f4ee, [0, 0.94, 0.02], [Math.PI / 2, 0, 0]);
    put(group, ball(0.07), 0xf4f4ee, [0, 1.18, 0.02]);
    eyes(group, 0.84, 0.24, 0.06);
  },
};

export const treatModel = (kind: TreatKind, sizeM: number): Group => modelOf(MODELS[kind], sizeM);

/** The form of a snack, to make something else of it. */
export const treatParts = (kind: TreatKind): ((group: Group) => void) => MODELS[kind];

/** Makes a model of what `build` puts together, about 1 high. */
export function modelOf(build: (group: Group) => void, sizeM: number): Group {
  const parts = new Group();
  build(parts);
  parts.updateMatrixWorld(true);
  // All parts of one colour become one, which is much quicker to draw.
  const shapes = new Map<MeshLambertMaterial, BufferGeometry[]>();
  parts.traverse((part) => {
    if (!(part instanceof Mesh)) return;
    const shape = part.geometry.index ? part.geometry.toNonIndexed() : part.geometry;
    shapes.set(part.material, [...(shapes.get(part.material) ?? []), shape.applyMatrix4(part.matrixWorld)]);
  });
  const model = new Group();
  for (const [material, same] of shapes) model.add(new Mesh(mergeGeometries(same), material));
  model.scale.setScalar(sizeM);
  // The front looks back at the rider who comes.
  model.rotation.y = -Math.PI / 2;
  return new Group().add(model);
}
