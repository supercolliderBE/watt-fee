// SPDX-License-Identifier: AGPL-3.0-or-later
import { Color, ConeGeometry, CylinderGeometry, Float32BufferAttribute, SphereGeometry, type BufferGeometry } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Animal } from "../world/roadside.ts";

// Life-size animals of the poles. They stand at 0 and look along x. A penguin is 1 high, and a polar bear about 1.4.

type Spot = readonly [x: number, y: number, z: number];

class Parts {
  private parts: BufferGeometry[] = [];

  /** `front` colours what looks ahead, such as a white belly. */
  add(shape: BufferGeometry, color: number, front?: number): void {
    const normals = shape.getAttribute("normal");
    const [paint, other] = [new Color(color), new Color(front ?? color)];
    const colors = Array.from({ length: normals.count }, (_, i) => (normals.getX(i) > 0.28 ? other : paint).toArray()).flat();
    shape.setAttribute("color", new Float32BufferAttribute(colors, 3));
    this.parts.push(shape);
  }

  ball(size: Spot, at: Spot, color: number, front?: number, tilt = 0): void {
    this.add(new SphereGeometry(1, 14, 10).scale(...size).rotateZ(tilt).translate(...at), color, front);
  }

  build(): BufferGeometry {
    return mergeGeometries(this.parts);
  }
}

const [BLACK, WHITE, ORANGE, CREAM, SHADE] = [0x20262e, 0xf4f4ee, 0xf0982c, 0xf3eddc, 0xd9cfb8];

function penguin(): BufferGeometry {
  const parts = new Parts();
  parts.ball([0.2, 0.36, 0.21], [0, 0.42, 0], BLACK, WHITE);
  parts.ball([0.13, 0.14, 0.13], [0.03, 0.84, 0], BLACK);
  for (const side of [-1, 1]) {
    parts.ball([0.05, 0.06, 0.03], [0.05, 0.82, side * 0.115], ORANGE);
    parts.ball([0.018, 0.018, 0.018], [0.135, 0.88, side * 0.06], WHITE);
    parts.add(new SphereGeometry(1, 10, 8).scale(0.09, 0.25, 0.03).rotateX(side * -0.35).translate(-0.01, 0.46, side * 0.24), BLACK);
    parts.ball([0.1, 0.03, 0.065], [0.08, 0.03, side * 0.09], ORANGE);
  }
  parts.add(new ConeGeometry(0.032, 0.15, 8).rotateZ(-Math.PI / 2).translate(0.21, 0.83, 0), ORANGE);
  parts.add(new ConeGeometry(0.07, 0.16, 8).rotateZ(Math.PI / 1.35).translate(-0.2, 0.1, 0), BLACK);
  return parts.build();
}

function polarBear(): BufferGeometry {
  const parts = new Parts();
  parts.ball([0.85, 0.47, 0.44], [-0.1, 0.98, 0], CREAM);
  parts.ball([0.52, 0.5, 0.45], [-0.6, 1.02, 0], CREAM);
  parts.ball([0.46, 0.3, 0.28], [0.8, 1.12, 0], CREAM, undefined, 0.35);
  parts.ball([0.27, 0.21, 0.21], [1.2, 1.28, 0], CREAM);
  parts.ball([0.2, 0.12, 0.13], [1.42, 1.21, 0], CREAM);
  parts.ball([0.05, 0.045, 0.06], [1.61, 1.24, 0], BLACK);
  for (const side of [-1, 1]) {
    parts.ball([0.03, 0.03, 0.03], [1.37, 1.35, side * 0.12], BLACK);
    parts.ball([0.04, 0.08, 0.07], [1.08, 1.47, side * 0.14], SHADE);
    // Halfway through a step.
    for (const [x, lean] of [[0.45, side * 0.22], [-0.72, side * -0.22]] as const) {
      parts.ball([0.23, 0.42, 0.17], [x, 0.72, side * 0.2], CREAM, undefined, lean);
      parts.add(new CylinderGeometry(0.15, 0.13, 0.6, 12).rotateZ(lean).translate(x + 0.4 * lean, 0.34, side * 0.23), CREAM);
      parts.ball([0.2, 0.09, 0.15], [x + 0.06 + 0.65 * lean, 0.08, side * 0.23], CREAM);
    }
  }
  parts.ball([0.08, 0.1, 0.07], [-1.1, 1.08, 0], CREAM);
  return parts.build();
}

export const animalShape = (animal: Animal): BufferGeometry => (animal === "penguin" ? penguin() : polarBear());

/** The outline of one, for a sign: circles and what connects them, in a square of 1 by 1. */
export function drawAnimal(pen: CanvasRenderingContext2D, animal: Animal, left: number, top: number, size: number, ink: string, paper: string): void {
  const oval = (x: number, y: number, wide: number, high: number, turn = 0, color = ink) => {
    pen.fillStyle = color;
    pen.beginPath();
    pen.ellipse(left + x * size, top + y * size, wide * size, high * size, turn, 0, 2 * Math.PI);
    pen.fill();
  };
  if (animal === "penguin") {
    oval(0.5, 0.6, 0.2, 0.33);
    oval(0.52, 0.22, 0.13, 0.13);
    oval(0.67, 0.23, 0.1, 0.03);
    oval(0.56, 0.62, 0.105, 0.23, 0, paper);
    oval(0.33, 0.57, 0.05, 0.22, 0.3);
    oval(0.57, 0.93, 0.13, 0.035);
    return;
  }
  oval(0.45, 0.5, 0.31, 0.17);
  oval(0.27, 0.5, 0.17, 0.18);
  oval(0.76, 0.43, 0.17, 0.1, -0.25);
  oval(0.88, 0.38, 0.09, 0.075);
  oval(0.96, 0.41, 0.06, 0.04);
  oval(0.84, 0.31, 0.025, 0.03);
  for (const [x, lean] of [[0.18, 0.12], [0.33, -0.15], [0.55, 0.12], [0.67, -0.15]] as const) oval(x, 0.7, 0.055, 0.2, lean);
}
