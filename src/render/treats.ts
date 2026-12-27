// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  CapsuleGeometry, CatmullRomCurve3, ConeGeometry, CylinderGeometry, DoubleSide, ExtrudeGeometry, Group, LatheGeometry, Mesh, MeshLambertMaterial, Shape,
  SphereGeometry, TorusGeometry, TubeGeometry, Vector2, Vector3, type BufferGeometry,
} from "three";
import type { TreatKind } from "../world/roadside.ts";
import { picture, write } from "./picture.ts";

// Giant snacks with eyes. They are made about 1 high, with the front along z, and then made larger.

type Spot = [x: number, y: number, z: number];

const paints = new Map<number, MeshLambertMaterial>();
/** The same material for the same colour, for all snacks. */
function paint(color: number): MeshLambertMaterial {
  const made = paints.get(color) ?? new MeshLambertMaterial({ color, side: DoubleSide });
  paints.set(color, made);
  return made;
}

function put(group: Group, shape: BufferGeometry, color: number | MeshLambertMaterial, at: Spot = [0, 0, 0], turn: Spot = [0, 0, 0]): Mesh {
  const mesh = new Mesh(shape, typeof color === "number" ? paint(color) : color);
  mesh.position.set(...at);
  mesh.rotation.set(...turn);
  group.add(mesh);
  return mesh;
}

const ball = (radius: number) => new SphereGeometry(radius, 20, 14);
/** A round form, given as pairs of radius and height from the bottom up. */
const round = (...corners: [radius: number, height: number][]) => new LatheGeometry(corners.map(([x, y]) => new Vector2(x, y)), 32);
const tube = (points: Spot[], radius: number) => new TubeGeometry(new CatmullRomCurve3(points.map((p) => new Vector3(...p))), 64, radius, 14);

/** Two eyes that do not quite look the same way. */
function eyes(group: Group, y: number, z: number, size = 0.075, middle = 0): void {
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
};

export function treatModel(kind: TreatKind, sizeM: number): Group {
  const model = new Group();
  MODELS[kind](model);
  model.scale.setScalar(sizeM);
  // The front looks back at the rider who comes.
  model.rotation.y = -Math.PI / 2;
  return new Group().add(model);
}
