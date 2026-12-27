// SPDX-License-Identifier: AGPL-3.0-or-later
import { Color, ShapeUtils, Vector2, Vector3, type BufferGeometry } from "three";
import { areaOf } from "../core/route/building.ts";
import type { Roadside } from "../world/roadside.ts";
import { COLUMN_M, Faces, FLOOR_M, GRAVEL, NO_WINDOWS, STONES, TILES, WALLS } from "./roadside.ts";

type Building = Roadside["buildings"][number];
type Flat = { east: number; north: number };

const LARGEST_WITH_ROOF_M2 = 900;
const HIGHEST_WITH_ROOF_M = 17;
const MOSTLY_FILLED = 0.7; // of the rectangle around it: then it gets a pitched roof
const SHED_M2 = 40;

type Wall = keyof typeof WALLS;
const COLORS: Record<Wall, Color[]> = Object.fromEntries(Object.entries({
  plaster: [0xeee6d3, 0xe3c9a0, 0xf2efe8, 0xe8c9a8, 0xdcc7a8, 0xf0dfb4, 0xe2b99a],
  brick: [0x9d5a45, 0xa9694f, 0x8b5343, 0xb08263],
  wood: [0x8f4030, 0xe6dfcd, 0xc09a55, 0x7a5a3f, 0x9a7a58],
  stone: [0xbcb09a, 0xaca595, 0xc4b494],
}).map(([wall, colors]) => [wall, colors.map((color) => new Color(color))])) as Record<Wall, Color[]>;
/** What walls are mostly made of. Elsewhere it is plaster. */
const BUILT_OF: Record<string, Wall[]> = {
  France: ["plaster", "plaster", "stone"], Italy: ["plaster", "plaster", "plaster", "stone"], Spain: ["plaster", "stone"], Belgium: ["brick", "brick", "brick", "plaster"],
  Germany: ["plaster", "plaster", "plaster", "wood"], Austria: ["plaster", "plaster", "wood"], Switzerland: ["plaster", "plaster", "wood", "stone"], Slovenia: ["plaster", "plaster", "plaster", "wood"],
  "United Kingdom": ["plaster", "stone"], Norway: ["wood"], "United States": ["wood", "wood", "plaster"], Australia: ["brick", "wood", "plaster"], Japan: ["plaster", "wood"],
  Colombia: ["plaster", "plaster", "brick"],
};
const [RED, BROWN, GREY] = [[0xb0603f, 0xa4543a, 0xbb7250], [0x6f5240, 0x7d5b43, 0x8f5a45], [0x5d646c, 0x6a6f73, 0x4f565e]].map((colors) => colors.map((color) => new Color(color))) as [Color[], Color[], Color[]];
/** What roofs are mostly made of. Elsewhere there is some of each. */
const ROOFS: Record<string, Color[]> = {
  France: RED, Italy: RED, Spain: RED, Colombia: RED, Belgium: [...RED, ...GREY], Germany: [...RED, ...BROWN], Austria: BROWN, Switzerland: [...BROWN, ...GREY],
  Slovenia: [...RED, ...BROWN], "United Kingdom": GREY, Norway: GREY, Japan: GREY,
};
const [STONE, FLAT, WHITE] = [new Color(0xb9b1a2), new Color(0x8b8b88), new Color(0xf0ece2)];

/** All buildings of one stretch of the road together. */
export function villageShape(buildings: readonly Building[], country: string | undefined): BufferGeometry {
  const faces = new Faces();
  const roofs = ROOFS[country ?? ""] ?? [...RED, ...BROWN, ...GREY];
  for (const building of buildings) {
    // The same building always looks the same.
    const some = Math.abs(Math.round(building.east * 7 + building.north * 13));
    const kinds = BUILT_OF[country ?? ""] ?? ["plaster"];
    const kind = building.isChurch ? "plaster" : kinds[(some >> 2) % kinds.length]!;
    const [wall, made] = [building.isChurch ? WHITE : COLORS[kind][some % COLORS[kind].length]!, WALLS[kind]];
    const roof = roofs[(some >> 3) % roofs.length]!;
    const box = boxAround(building.corners);
    const area = areaOf(building.corners);
    const isPlain = area > MOSTLY_FILLED * box.long * box.deep;
    faces.origin.set(box.east, building.height, -box.north);
    const footM = building.height - building.lowestM + 0.5;
    if (area < LARGEST_WITH_ROOF_M2 && building.heightM < HIGHEST_WITH_ROOF_M && isPlain) house(faces, box, building, footM, area, wall, roof, some, made);
    else block(faces, box, building, footM, wall, some, made);
    if (building.isChurch) tower(faces, box, footM, building.heightM, roof);
  }
  return faces.build();
}

interface Box extends Flat { long: number; deep: number; /** Along the long side, for x to the east and z to the south. */ x: number; z: number }

/** The smallest rectangle around an outline. */
function boxAround(corners: Flat[]): Box {
  let best: Box | undefined;
  corners.forEach((a, i) => {
    const b = corners[(i + 1) % corners.length]!;
    const length = Math.hypot(b.east - a.east, b.north - a.north);
    if (length < 1) return;
    const [x, y] = [(b.east - a.east) / length, (b.north - a.north) / length];
    const along = corners.map(({ east, north }) => east * x + north * y);
    const beside = corners.map(({ east, north }) => north * x - east * y);
    const [low, high, left, right] = [Math.min(...along), Math.max(...along), Math.min(...beside), Math.max(...beside)];
    if (best && (high - low) * (right - left) >= best.long * best.deep) return;
    const [u, v] = [(low + high) / 2, (left + right) / 2];
    const isLong = high - low >= right - left;
    best = {
      east: u * x - v * y, north: u * y + v * x, long: Math.max(high - low, right - left), deep: Math.min(high - low, right - left),
      x: isLong ? x : -y, z: isLong ? -y : -x,
    };
  });
  return best!;
}

/** Places in a building: `along` its long side, up, and to the side. */
const placesIn = ({ x, z }: Box) => (along: number, up: number, side: number) => new Vector3(along * x - side * z, up, along * z + side * x);

function wallsAround(faces: Faces, corners: Vector3[], footM: number, topM: number, color: Color, some: number, made: number): void {
  corners.forEach((a, i) => {
    const b = corners[(i + 1) % corners.length]!;
    const width = a.distanceTo(b);
    if (width < 0.2) return;
    const at = (corner: Vector3, up: number) => corner.clone().setY(up);
    const hasWindows = made < 2 * NO_WINDOWS && width >= 2.2;
    const columns = { count: Math.max(1, Math.round(width / COLUMN_M)), first: (some % 50) * 20 + (i % 4) * 5 };
    faces.face([at(a, -footM), at(b, -footM), at(b, topM), at(a, topM)], color, hasWindows ? made : NO_WINDOWS + (made % NO_WINDOWS) + 5, hasWindows ? columns : undefined);
  });
}

function house(faces: Faces, box: Box, { heightM, isChurch }: Building, footM: number, area: number, wall: Color, roof: Color, some: number, made: number): void {
  const at = placesIn(box);
  const isShed = area < SHED_M2;
  const roofM = Math.min(isChurch ? 8 : 4.5, box.deep * (isChurch ? 0.6 : 0.36));
  const floors = isShed ? 1 : Math.max(1, Math.round((heightM - roofM) / FLOOR_M));
  const wallM = isShed ? 2.5 : floors * FLOOR_M + 0.25;
  const [long, deep] = [box.long / 2, box.deep / 2];
  wallsAround(faces, [at(-long, 0, deep), at(long, 0, deep), at(long, 0, -deep), at(-long, 0, -deep)], footM, wallM, wall, some, isShed || isChurch ? made + NO_WINDOWS : made);
  const topM = wallM + roofM;
  faces.face([at(long, wallM, deep), at(long, wallM, -deep), at(long, topM, 0)], wall, made + NO_WINDOWS);
  faces.face([at(-long, wallM, -deep), at(-long, wallM, deep), at(-long, topM, 0)], wall, made + NO_WINDOWS);
  const [end, over, thick] = [long + 0.35, 0.45, 0.18];
  const eaveM = wallM - (over / deep) * roofM;
  for (const side of [1, -1]) {
    const eave = (x: number, up: number) => at(x * side, eaveM + up, (deep + over) * side);
    const ridge = (x: number, up: number) => at(x * side, topM + up, 0);
    faces.face([eave(-end, thick), eave(end, thick), ridge(end, thick), ridge(-end, thick)], roof, TILES);
    faces.face([eave(end, 0), eave(-end, 0), ridge(-end, 0), ridge(end, 0)], WHITE);
    faces.face([eave(-end, 0), eave(end, 0), eave(end, thick), eave(-end, thick)], WHITE);
    faces.face([eave(end, 0), ridge(end, 0), ridge(end, thick), eave(end, thick)], WHITE);
    faces.face([ridge(-end, 0), eave(-end, 0), eave(-end, thick), ridge(-end, thick)], WHITE);
  }
}

/** A building with its real outline and a flat roof. */
function block(faces: Faces, box: Box, { corners, heightM }: Building, footM: number, wall: Color, some: number, made: number): void {
  const outline = corners.map(({ east, north }) => new Vector3(east - box.east, 0, box.north - north));
  const wallM = Math.max(1, Math.round(heightM / FLOOR_M)) * FLOOR_M + 0.4;
  wallsAround(faces, outline, footM, wallM, wall, some, made);
  const flat = outline.map(({ x, z }) => new Vector2(x, -z));
  for (const triangle of ShapeUtils.triangulateShape(flat, [])) {
    const places = triangle.map((i) => outline[i]!.clone().setY(wallM)) as [Vector3, Vector3, Vector3];
    const isUp = places[1].clone().sub(places[0]).cross(places[2].clone().sub(places[0])).y > 0;
    faces.face(isUp ? places : places.reverse(), FLAT, GRAVEL);
  }
}

/** Stands at one end of a church. */
function tower(faces: Faces, box: Box, footM: number, heightM: number, roof: Color): void {
  const place = placesIn(box);
  const half = Math.min(3.2, Math.max(1.6, box.deep * 0.25));
  const at = (a: number, up: number, b: number) => place(box.long / 2 - half * 0.6 + a, up, b);
  const [topM, spireM] = [heightM + 9, 5 + half * 2.6];
  const corners = [[-half, half], [half, half], [half, -half], [-half, -half]] as [number, number][];
  corners.forEach(([a, b], i) => {
    const [c, d] = corners[(i + 1) % 4]!;
    faces.face([at(a, -footM, b), at(c, -footM, d), at(c, topM, d), at(a, topM, b)], STONE, STONES);
    faces.face([at(a * 1.12, topM, b * 1.12), at(c * 1.12, topM, d * 1.12), at(0, topM + spireM, 0)], roof, TILES);
  });
}
