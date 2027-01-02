// SPDX-License-Identifier: AGPL-3.0-or-later
import { type BufferGeometry, Color, Vector3 } from "three";
import type { Roadside } from "../world/roadside.ts";
import { Faces } from "./faces.ts";
import { NO_WINDOWS, PLAIN, STONES, WALLS } from "./made-of.ts";

type Piece = Roadside["gardens"][number];
const [BRICK, STONE, CAP, BRICK_CAP] = [new Color(0x8d4f3d), new Color(0x98948a), new Color(0xaeaaa0), new Color(0x9b9689)];
const IRONS = [0x1d2422, 0x24382c, 0x2b2f38].map((color) => new Color(color));
const WALL = { lowM: 0.85, moreM: 0.75, thickM: 0.3, footM: 2.5, capM: 0.09 };
const PILLAR = { wideM: 0.42, moreM: 0.3 };
const BARS = 9; // in a gate

/** Walls of brick or stone, and iron gates between two pillars. The start of the first piece is at 0. */
export function gardenShape(pieces: readonly Piece[]): BufferGeometry {
  const faces = new Faces();
  const first = pieces[0]!.from;
  for (const { kind, from, to, look } of pieces) {
    const [x, z] = [to.east - from.east, from.north - to.north];
    const long = Math.hypot(x, z);
    const [ex, ez] = [x / long, z / long];
    const isBrick = (look * 7) % 1 < 0.45;
    const [paint, cap, made] = isBrick ? [BRICK, BRICK_CAP, WALLS.brick + NO_WINDOWS] : [STONE, CAP, STONES];
    const highM = WALL.lowM + WALL.moreM * look;
    /** Along the piece, up from the land below it, and to its side. */
    const at = (a: number, up: number, side: number) => new Vector3(
      from.east - first.east + a * ex - side * ez, from.height - first.height + (to.height - from.height) * (a / long) + up, first.north - from.north + a * ez + side * ex);
    const block = (start: number, end: number, low: number, high: number, half: number, color: Color, surface: number) => {
      const around = [[start, half], [end, half], [end, -half], [start, -half]] as const;
      around.forEach(([a, side], k) => {
        const [b, other] = around[(k + 1) % 4]!;
        faces.face([at(a, low, side), at(b, low, other), at(b, high, other), at(a, high, side)], color, surface);
      });
      faces.face(around.map(([a, side]) => at(a, high, side)), color, surface);
    };
    if (kind === "wall") {
      block(-0.03, long + 0.03, -WALL.footM, highM, WALL.thickM / 2, paint, made);
      block(-0.05, long + 0.05, highM, highM + WALL.capM, WALL.thickM / 2 + 0.05, cap, PLAIN);
      continue;
    }
    const top = highM + PILLAR.moreM;
    for (const middle of [0, long]) {
      const half = PILLAR.wideM / 2;
      block(middle - half, middle + half, -WALL.footM, top, half, paint, made);
      block(middle - half - 0.06, middle + half + 0.06, top, top + 0.1, half + 0.06, cap, PLAIN);
    }
    const iron = IRONS[Math.floor(look * 97) % IRONS.length]!;
    const [start, end] = [PILLAR.wideM / 2 + 0.02, long - PILLAR.wideM / 2 - 0.02];
    for (const up of [0.12, highM - 0.12]) block(start, end, up, up + 0.05, 0.02, iron, PLAIN);
    for (let i = 0; i <= BARS; i++) {
      const a = start + ((end - start) * i) / BARS;
      // Higher in the middle.
      block(a - 0.011, a + 0.011, 0.1, highM + 0.16 * Math.sin((Math.PI * i) / BARS), 0.011, iron, PLAIN);
    }
  }
  return faces.build();
}
