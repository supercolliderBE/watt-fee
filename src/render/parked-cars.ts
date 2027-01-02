// SPDX-License-Identifier: AGPL-3.0-or-later
import { BoxGeometry, type BufferGeometry, Color, CylinderGeometry, ExtrudeGeometry, Float32BufferAttribute, type Group, InstancedMesh, MeshLambertMaterial, Object3D, Shape } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Roadside } from "../world/roadside.ts";
import { lampLit } from "./lamps.ts";
import { shiny } from "./shine.ts";
import { weathered } from "./weathered.ts";

const PAINTS = [0xc9ccce, 0x2a2d31, 0x6d7378, 0xe9e9e6, 0x27425f, 0x7c1d1f, 0x8d9aa3, 0x3a4a3f].map((color) => new Color(color));
const [GLASS, RUBBER, RIM, TRIM, RED, LAMP, PLATE] = [0x11181d, 0x17181a, 0x9a9ea2, 0x1e2022, 0x7d0d0b, 0xd9dcda, 0xe8e6dc];
const WHEEL = { aheadM: 1.24, highM: 0.31, archM: 0.37 };
const ON_PAVEMENT_M = 0.09;

/** A side view, made `wide` metres wide, with rounded edges. Cars look along x. */
function sideView(draw: (shape: Shape) => void, wide: number, round: number): BufferGeometry {
  const shape = new Shape();
  draw(shape);
  return new ExtrudeGeometry(shape, { depth: wide - 2 * round, bevelEnabled: true, bevelThickness: round, bevelSize: round, bevelSegments: 3, curveSegments: 14 }).translate(0, 0, round - wide / 2);
}

function colored(shape: BufferGeometry, color: number): BufferGeometry {
  const plain = shape.index ? shape.toNonIndexed() : shape;
  const { r, g, b } = new Color(color);
  plain.setAttribute("color", new Float32BufferAttribute(Array.from({ length: plain.getAttribute("position").count }, () => [r, g, b]).flat(), 3));
  plain.deleteAttribute("uv");
  plain.clearGroups();
  return plain;
}

/** An ordinary small car of no brand: what is painted, and everything else. */
function carShapes(): [painted: BufferGeometry, rest: BufferGeometry] {
  const { aheadM, highM, archM } = WHEEL;
  const painted = [
    sideView((side) => {
      side.moveTo(-1.86, 0.36);
      side.lineTo(-aheadM - archM, 0.3);
      side.absarc(-aheadM, highM, archM, Math.PI, 0, true);
      side.lineTo(aheadM - archM, 0.27);
      side.absarc(aheadM, highM, archM, Math.PI, 0, true);
      side.lineTo(1.88, 0.34);
      side.quadraticCurveTo(1.98, 0.62, 1.84, 0.74);
      side.quadraticCurveTo(1.5, 0.87, 0.98, 0.92);
      side.lineTo(-1.8, 0.95);
      side.quadraticCurveTo(-1.95, 0.7, -1.86, 0.36);
    }, 1.72, 0.07),
    // The roof, and the posts at the back.
    sideView((side) => {
      side.moveTo(0.22, 1.4);
      side.quadraticCurveTo(-0.5, 1.49, -1.3, 1.4);
      side.lineTo(-1.74, 0.94);
      side.lineTo(-1.5, 0.94);
      side.lineTo(-1.2, 1.33);
      side.quadraticCurveTo(-0.5, 1.4, 0.22, 1.36);
    }, 1.42, 0.03),
    new BoxGeometry(0.07, 0.46, 1.43).translate(-0.42, 1.15, 0),
    ...[-1, 1].map((side) => new BoxGeometry(0.12, 0.11, 0.17).translate(0.72, 1, side * 0.9)),
  ].map((shape) => colored(shape, 0xffffff));
  const wheels = [-aheadM, aheadM].flatMap((x) => [-1, 1].flatMap((side) => [
    colored(new CylinderGeometry(highM, highM, 0.19, 20).rotateX(Math.PI / 2).translate(x, highM, side * 0.74), RUBBER),
    colored(new CylinderGeometry(0.19, 0.19, 0.2, 12).rotateX(Math.PI / 2).translate(x, highM, side * 0.745), RIM),
  ]));
  const rest = [
    colored(sideView((side) => {
      side.moveTo(0.93, 0.9);
      side.lineTo(0.24, 1.37);
      side.quadraticCurveTo(-0.5, 1.44, -1.26, 1.36);
      side.lineTo(-1.68, 0.92);
    }, 1.38, 0.04), GLASS),
    ...wheels,
    colored(new BoxGeometry(3.3, 0.14, 1.5).translate(0, 0.3, 0), TRIM),
    ...[-1, 1].flatMap((side) => [
      colored(new BoxGeometry(0.1, 0.2, 0.26).translate(-1.9, 0.76, side * 0.66), RED),
      colored(new BoxGeometry(0.16, 0.13, 0.36).translate(1.92, 0.68, side * 0.6), LAMP),
    ]),
    colored(new BoxGeometry(0.03, 0.11, 0.5).translate(-1.985, 0.56, 0), PLATE),
    colored(new BoxGeometry(0.03, 0.11, 0.5).translate(1.985, 0.46, 0), PLATE),
    colored(new BoxGeometry(0.05, 0.13, 1.1).translate(1.975, 0.6, 0), TRIM),
  ];
  return [mergeGeometries(painted), mergeGeometries(rest)];
}

/** Cars beside an old street, each in its own colour. */
export class ParkedCars {
  private shapes: ReturnType<typeof carShapes> | undefined;
  private material = shiny(lampLit(weathered(new MeshLambertMaterial({ vertexColors: true }))), "mirrors = 1.0 - snowHere; rough = 0.16;");

  addTo(group: Group, cars: Roadside["cars"]): void {
    const first = cars[0]!;
    const place = new Object3D();
    place.rotation.order = "YZX";
    (this.shapes ??= carShapes()).forEach((shape, kind) => {
      const mesh = new InstancedMesh(shape.clone(), this.material, cars.length);
      cars.forEach(({ east, north, height, turn, climbs, look }, i) => {
        place.position.set(east - first.east, height - first.height + ON_PAVEMENT_M, first.north - north);
        place.rotation.set(0, turn, Math.atan(climbs));
        place.scale.set(0.95 + 0.12 * look, 0.97 + 0.1 * ((look * 13) % 1), 1);
        place.updateMatrix();
        mesh.setMatrixAt(i, place.matrix);
        mesh.setColorAt(i, kind === 0 ? PAINTS[Math.floor(look * 991) % PAINTS.length]! : new Color(1, 1, 1));
      });
      mesh.position.set(first.east, first.height, -first.north);
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
    });
  }
}
