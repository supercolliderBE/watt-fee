// SPDX-License-Identifier: AGPL-3.0-or-later
import { BoxGeometry, Color, InstancedMesh, Mesh, Object3D, Vector3, type MeshLambertMaterial } from "three";
import type { Region } from "../world/region.ts";
import type { Post } from "../world/roadside.ts";
import { PLASTER, STONES } from "./made-of.ts";
import { Faces } from "./roadside.ts";
import { randomNumbers } from "./shading.ts";

/**
 * What stands between the road and the fields. `rails`: posts with boards between them. `wire`: thin posts with wires.
 * `wall`: low, of stones without mortar, or white. `picket`: upright boards. `slanted`: poles that lean on each other, as in
 * Norway. `bamboo`: three round poles on short posts. `flags`: only poles with a flag, which show the way in a snowstorm.
 */
interface FenceStyle {
  kind: "rails" | "wire" | "wall" | "picket" | "slanted" | "bamboo" | "flags";
  color: number;
  isWhite?: true;
}

const [STONE, GREY, WOOD, OLD_WOOD] = [0xbcb09a, 0x9a9890, 0x9c8464, 0x8d867b];
const FENCES: Record<Region, FenceStyle> = {
  elsewhere: { kind: "rails", color: WOOD }, alps: { kind: "rails", color: 0xa98a63 }, germany: { kind: "rails", color: WOOD }, italy: { kind: "rails", color: 0x7d6549 }, rockies: { kind: "rails", color: OLD_WOOD },
  flanders: { kind: "wire", color: 0xb9b5aa }, ardennes: { kind: "wire", color: WOOD }, france: { kind: "wire", color: WOOD }, spain: { kind: "wire", color: OLD_WOOD }, andes: { kind: "wire", color: 0x8a7358 },
  australia: { kind: "wire", color: OLD_WOOD }, adobe: { kind: "wire", color: 0x7d6a58 },
  provence: { kind: "wall", color: STONE }, southItaly: { kind: "wall", color: 0x8d8579 }, islands: { kind: "wall", color: 0xcdb68c }, northSpain: { kind: "wall", color: GREY }, england: { kind: "wall", color: 0xb3a88f }, scotland: { kind: "wall", color: 0x8b8a84 },
  // Old lava.
  hawaii: { kind: "wall", color: 0x4b4744 },
  cape: { kind: "wall", color: 0xf4f1ea, isWhite: true },
  florida: { kind: "picket", color: 0xf6f5f0 }, newEngland: { kind: "picket", color: 0xf2f0e8 }, arctic: { kind: "flags", color: 0xb89a62 }, antarctic: { kind: "flags", color: 0xb89a62 }, nordic: { kind: "slanted", color: OLD_WOOD }, japan: { kind: "bamboo", color: 0xb7a45f },
};

export const fenceStyleOf = (region: Region): FenceStyle => FENCES[region];

const WALL = { highM: 0.85, thickM: 0.42, footM: 0.6 };

/** A fence through its posts. The first one is at 0. */
export function fenceModel(posts: Post[], style: FenceStyle, wood: MeshLambertMaterial, walls: MeshLambertMaterial): Mesh {
  const random = randomNumbers(Math.round(posts[0]!.east * 10) >>> 0);
  const first = posts[0]!;
  const places = posts.map(({ east, north, height }) => new Vector3(east - first.east, height - first.height, first.north - north));
  return style.kind === "wall" ? new Mesh(wallShape(places, style), walls) : fenceOfParts(places, style, wood, random);
}

function wallShape(places: Vector3[], { color, isWhite }: FenceStyle) {
  const faces = new Faces();
  const [paint, top] = [new Color(color), new Color(color).multiplyScalar(isWhite ? 0.92 : 1.12)];
  const made = isWhite ? PLASTER : STONES;
  for (let i = 1; i < places.length; i++) {
    const [from, to] = [places[i - 1]!, places[i]!];
    const [x, z] = [to.x - from.x, to.z - from.z];
    const long = Math.hypot(x, z);
    const [ex, ez] = [x / long, z / long];
    /** Along the wall, up from the land below it, and to its side. */
    const at = (a: number, up: number, side: number) => new Vector3(from.x + a * ex - side * ez, from.y + (to.y - from.y) * (a / long) + up, from.z + a * ez + side * ex);
    // Each part reaches a little into the next, or there would be gaps in a bend.
    const block = (start: number, end: number, low: number, high: number, half: number, tint: Color) => {
      const around = [[start, half], [end, half], [end, -half], [start, -half]] as const;
      around.forEach(([a, side], k) => {
        const [b, other] = around[(k + 1) % 4]!;
        faces.face([at(a, low, side), at(b, low, other), at(b, high, other), at(a, high, side)], tint, made);
      });
      faces.face(around.map(([a, side]) => at(a, high, side)), tint, made);
    };
    const half = WALL.thickM / 2;
    block(-0.08, long + 0.08, -WALL.footM, WALL.highM, half, paint);
    block(-0.1, long + 0.1, WALL.highM, WALL.highM + 0.12, half + 0.05, top);
  }
  return faces.build();
}

function fenceOfParts(places: Vector3[], { kind, color: paint }: FenceStyle, wood: MeshLambertMaterial, random: () => number): InstancedMesh {
  const parts: { part: Object3D; color: Color }[] = [];
  const put = (tint = paint): Object3D => {
    const part = new Object3D();
    parts.push({ part, color: new Color(tint).multiplyScalar(0.8 + 0.35 * random()) });
    return part;
  };
  /** A straight piece between two places. */
  const between = (from: Vector3, to: Vector3, high: number, thick: number, longer = 0, tint = paint) => {
    const part = put(tint);
    part.position.copy(from).add(to).multiplyScalar(0.5);
    part.scale.set(thick, high, from.distanceTo(to) + longer);
    part.lookAt(to);
  };
  const above = (place: Vector3, up: number) => place.clone().setY(place.y + up);
  const uneven = (size: number) => (random() - 0.5) * size;
  const post = { rails: [0.13, 1.5], wire: [0.1, 1.55], picket: [0.12, 1.4], slanted: [0.07, 1.7], bamboo: [0.11, 1.2], flags: [0.05, 2.1] }[kind as Exclude<FenceStyle["kind"], "wall">];
  let turn = 0;
  places.forEach((place, i) => {
    if (kind === "flags" && i % 3 > 0) return;
    const next = places[i + 1];
    if (next) turn = Math.atan2(place.z - next.z, next.x - place.x);
    const upright = put();
    upright.position.copy(above(place, post[1]! / 2 - 0.3));
    upright.rotation.set(uneven(kind === "picket" ? 0.02 : 0.08), turn, uneven(kind === "picket" ? 0.02 : 0.08));
    upright.scale.set(post[0]!, post[1]!, post[0]!);
    if (kind === "flags") {
      const flag = put([0xd8402c, 0x2f8f56][(i / 3) % 2]);
      flag.position.copy(above(place, 1.62)).add(new Vector3(0.2 * Math.cos(turn), 0, -0.2 * Math.sin(turn)));
      flag.rotation.set(0, turn, uneven(0.3));
      flag.scale.set(0.42, 0.3, 0.015);
      return;
    }
    if (!next) return;
    const along = (part: number, up: number) => above(place.clone().lerp(next, part), up);
    if (kind === "rails") for (const up of [0.55, 0.98]) between(above(place, up + uneven(0.06)), above(next, up + uneven(0.06)), 0.13, 0.045, 0.12);
    else if (kind === "wire") for (const up of [0.4, 0.75, 1.1]) between(above(place, up), above(next, up), 0.02, 0.02, 0, 0x8d9294);
    else if (kind === "bamboo") for (const up of [0.3, 0.55, 0.8]) between(above(place, up + uneven(0.02)), above(next, up + uneven(0.02)), 0.075, 0.075, 0.3);
    else if (kind === "picket") {
      for (const up of [0.35, 0.8]) between(above(place, up), above(next, up), 0.09, 0.04, 0.05);
      const COUNT = 14;
      for (let k = 0; k < COUNT; k++) {
        const board = put();
        board.position.copy(along((k + 0.5) / COUNT, 0.58));
        board.rotation.y = turn;
        board.scale.set(0.1, 0.95 + 0.06 * (k % 2), 0.025);
      }
    } else {
      // Long poles that lean, one after another.
      const COUNT = 7;
      for (let k = 0; k < COUNT; k++) between(along((k + uneven(0.3)) / COUNT - 0.25, 0.02), along((k + uneven(0.3)) / COUNT + 0.3, 1.15 + uneven(0.15)), 0.06, 0.05);
    }
  });
  const mesh = new InstancedMesh(new BoxGeometry(1, 1, 1), wood, parts.length);
  parts.forEach(({ part, color }, i) => {
    part.updateMatrix();
    mesh.setMatrixAt(i, part.matrix);
    mesh.setColorAt(i, color);
  });
  return mesh;
}
