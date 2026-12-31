// SPDX-License-Identifier: AGPL-3.0-or-later
import { Color, ShapeUtils, Vector2, Vector3, type BufferGeometry } from "three";
import { areaOf } from "../core/route/building.ts";
import type { Roadside } from "../world/roadside.ts";
import { COLUMN_M, Faces, FLOOR_M, GRAVEL, NO_WINDOWS, PLANKS, STONES, TILES, WALLS } from "./roadside.ts";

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
const ROW = COLORS.plaster;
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
const [ZINC, GLASS, TIMBER, POT] = [0x6d7478, 0x26333f, 0x7a5233, 0x9a5b44].map((color) => new Color(color)) as [Color, Color, Color, Color];
const FLOWERS = [0xc8283c, 0xe0567f, 0xe8e2ee].map((color) => new Color(color));
/** Where houses have wide roofs and wooden balconies. */
const IN_THE_ALPS = ["Austria", "Switzerland"];
const LARGE_M2 = 500; // these are never of natural stone
const [SHADE_M, SHADE] = [0.8, 0.66]; // below a roof
const [ROW_M, ONE_OF_A_ROW_M] = [26, 13]; // a longer wall looks like more houses in a row
const [STONE, FLAT, WHITE] = [new Color(0xb9b1a2), new Color(0x8b8b88), new Color(0xf0ece2)];

/** All buildings of one stretch of the road together. */
export function villageShape(buildings: readonly Building[], country: string | undefined): BufferGeometry {
  const faces = new Faces();
  const roofs = ROOFS[country ?? ""] ?? [...RED, ...BROWN, ...GREY];
  for (const building of buildings) {
    // The same building always looks the same.
    const some = Math.abs(Math.round(building.east * 7 + building.north * 13));
    const kinds = BUILT_OF[country ?? ""] ?? ["plaster"];
    const area = areaOf(building.corners);
    const own = kinds[(some >> 2) % kinds.length]!;
    const kind = building.isChurch || (own === "stone" && area > LARGE_M2) ? "plaster" : own;
    const [wall, made] = [building.isChurch ? WHITE : COLORS[kind][some % COLORS[kind].length]!, WALLS[kind]];
    const roof = roofs[(some >> 3) % roofs.length]!;
    const box = boxAround(building.corners);
    const isPlain = area > MOSTLY_FILLED * box.long * box.deep;
    faces.origin.set(box.east, building.height, -box.north);
    const footM = building.height - building.lowestM + 0.5;
    if (area < LARGEST_WITH_ROOF_M2 && building.heightM < HIGHEST_WITH_ROOF_M && isPlain) house(faces, box, building, footM, area, wall, roof, some, made, IN_THE_ALPS.includes(country ?? ""));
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

type At = ReturnType<typeof placesIn>;

/** A box in a building, given by the middle of its bottom. */
function boxIn(faces: Faces, at: At, [along, up, side]: readonly [number, number, number], long: number, high: number, deep: number, color: Color, made?: number): void {
  const around = [[-1, 1], [1, 1], [1, -1], [-1, -1]] as const;
  const corner = ([a, b]: readonly [number, number], y: number) => at(along + (a * long) / 2, up + y, side + (b * deep) / 2);
  around.forEach((a, i) => {
    const b = around[(i + 1) % 4]!;
    faces.face([corner(a, 0), corner(b, 0), corner(b, high), corner(a, high)], color, made);
  });
  faces.face(around.map((a) => corner(a, high)), color, made);
  faces.face(around.map((a) => corner(a, 0)).reverse(), color, made);
}

/** Walls with their foot, and with the shadow of the roof at their top. */
function wallsAround(faces: Faces, corners: Vector3[], footM: number, topM: number, color: Color, some: number, made: number): void {
  corners.forEach((from, i) => {
    const to = corners[(i + 1) % corners.length]!;
    const length = from.distanceTo(to);
    if (length < 0.2) return;
    const houses = length > ROW_M && made === WALLS.plaster ? Math.round(length / ONE_OF_A_ROW_M) : 1;
    for (let n = 0; n < houses; n++) {
      const [a, b] = [n, n + 1].map((k) => from.clone().lerp(to, k / houses)) as [Vector3, Vector3];
      const width = length / houses;
      const at = (corner: Vector3, up: number) => corner.clone().setY(up);
      const hasWindows = made < 2 * NO_WINDOWS && width >= 2.2;
      const count = Math.max(1, Math.round(width / COLUMN_M));
      // Every 20 columns are another house, with shutters of another colour.
      const columns = hasWindows ? { count, first: ((some + n) % 50) * 20 + Math.min((i % 4) * 5, Math.max(0, 20 - count)) } : undefined;
      const kind = hasWindows ? made : NO_WINDOWS + (made % NO_WINDOWS) + 5;
      const own = n === 0 ? color : ROW[(some + n) % ROW.length]!;
      const shadeM = Math.max(0.5, topM - SHADE_M);
      faces.face([at(a, -footM), at(b, -footM), at(b, shadeM), at(a, shadeM)], own, kind, columns);
      faces.face([at(a, shadeM), at(b, shadeM), at(b, topM), at(a, topM)], own, kind, columns, own.clone().multiplyScalar(SHADE));
    }
  });
}

function house(faces: Faces, box: Box, { heightM, isChurch }: Building, footM: number, area: number, wall: Color, roof: Color, some: number, made: number, isAlpine: boolean): void {
  const at = placesIn(box);
  const isShed = area < SHED_M2;
  const roofM = Math.min(isChurch ? 8 : 4.5, box.deep * (isChurch ? 0.6 : isAlpine ? 0.3 : 0.36));
  const floors = isShed ? 1 : Math.max(1, Math.round((heightM - roofM) / FLOOR_M));
  const wallM = isShed ? 2.5 : floors * FLOOR_M + 0.25;
  const [long, deep] = [box.long / 2, box.deep / 2];
  wallsAround(faces, [at(-long, 0, deep), at(long, 0, deep), at(long, 0, -deep), at(-long, 0, -deep)], footM, wallM, wall, some, isShed || isChurch ? made + NO_WINDOWS : made);
  const topM = wallM + roofM;
  faces.face([at(long, wallM, deep), at(long, wallM, -deep), at(long, topM, 0)], wall, made + NO_WINDOWS);
  faces.face([at(-long, wallM, -deep), at(-long, wallM, deep), at(-long, topM, 0)], wall, made + NO_WINDOWS);
  const isWide = isAlpine && !isShed && !isChurch;
  const [end, over, thick] = [long + (isWide ? 1 : 0.35), isWide ? 0.95 : 0.45, 0.18];
  const board = isWide ? TIMBER : WHITE;
  const eaveM = wallM - (over / deep) * roofM;
  for (const side of [1, -1]) {
    const eave = (x: number, up: number) => at(x * side, eaveM + up, (deep + over) * side);
    const ridge = (x: number, up: number) => at(x * side, topM + up, 0);
    faces.face([eave(-end, thick), eave(end, thick), ridge(end, thick), ridge(-end, thick)], roof, TILES);
    faces.face([eave(end, 0), eave(-end, 0), ridge(-end, 0), ridge(end, 0)], board);
    faces.face([eave(-end, 0), eave(end, 0), eave(end, thick), eave(-end, thick)], board);
    faces.face([eave(end, 0), ridge(end, 0), ridge(end, thick), eave(end, thick)], board);
    faces.face([ridge(-end, 0), eave(-end, 0), eave(-end, thick), ridge(-end, thick)], board);
    if (isShed) continue;
    boxIn(faces, at, [0, eaveM + 0.04, side * (deep + over + 0.06)], 2 * end, 0.12, 0.13, ZINC); // the gutter
    boxIn(faces, at, [side * (long - 0.25), -0.3, side * (deep + 0.06)], 0.09, eaveM + 0.35, 0.09, ZINC);
  }
  // The ridge has tiles of its own.
  boxIn(faces, at, [0, topM + thick - 0.08, 0], 2 * end, 0.17, 0.3, roof.clone().multiplyScalar(0.82));
  if (isShed || isChurch) return;

  const onRoof = (side: number) => topM + thick - (Math.abs(side) / deep) * roofM;
  for (const place of long > 8 ? [-0.55, 0.6] : [some % 2 ? 0.5 : -0.5]) {
    const side = deep * (some % 3 === 0 ? -0.3 : 0.25);
    const high = topM + 0.85 - onRoof(side) + 0.5;
    boxIn(faces, at, [long * place, onRoof(side) - 0.5, side], 0.85, high, 0.6, made === WALLS.brick ? wall : POT, STONES);
    boxIn(faces, at, [long * place, onRoof(side) - 0.5 + high, side], 1, 0.1, 0.75, STONE);
    for (const beside of [-0.2, 0.2]) boxIn(faces, at, [long * place + beside, onRoof(side) - 0.4 + high, side], 0.2, 0.28, 0.2, POT);
  }
  const windows = Math.min(3, Math.floor(long / 2.6));
  for (let i = 0; i < windows && some % 5 < 4; i++) {
    const along = ((i + 0.5) / windows - 0.5) * 1.5 * long;
    for (const side of [1, -1]) {
      if (!isAlpine && some % 5 < 2 && 0.6 * roofM > 1.65) dormer(faces, at, along * side, side, { deep, roofM, onRoof }, wall, roof);
      else skylight(faces, at, along * side, side * deep * 0.5, side, onRoof);
    }
  }
  if (isWide && floors > 1) for (let floor = 1; floor < Math.min(floors, 4); floor++) balcony(faces, at, [0, floor * FLOOR_M, deep], 2 * long - 0.6, TIMBER, FLOWERS[some % FLOWERS.length]);
}

interface OnRoof { deep: number; roofM: number; onRoof: (side: number) => number }

/** A small window with a roof of its own. `side` is 1 or -1. */
function dormer(faces: Faces, at: At, along: number, side: number, { deep, roofM, onRoof }: OnRoof, wall: Color, roof: Color): void {
  const [half, front] = [0.72, 0.62 * deep];
  const low = onRoof(front) - 0.1;
  const [eave, top] = [low + 1.1, low + 1.55];
  const place = (a: number, up: number, away: number) => at(along + a * side, up, away * side);
  const roofAt = (up: number) => Math.max(0, ((onRoof(0) - up) / roofM) * deep); // how far from the ridge the large roof is this high
  faces.face([place(-half, low, front), place(half, low, front), place(half, eave, front), place(0, top, front), place(-half, eave, front)], wall);
  for (const s of [1, -1]) {
    const cheek = [place(s * half, low, front), place(s * half, eave, roofAt(eave)), place(s * half, eave, front)];
    faces.face(s > 0 ? cheek : cheek.reverse(), wall);
    const [edge, down] = [half + 0.18, eave - 0.1];
    const slope = [place(s * edge, down, front + 0.2), place(s * edge, down, roofAt(down)), place(0, top + 0.03, roofAt(top)), place(0, top + 0.03, front + 0.2)];
    faces.face(s > 0 ? slope : slope.reverse(), roof, TILES);
  }
  boxIn(faces, at, [along, low + 0.18, side * front], 0.98, 0.92, 0.1, WHITE);
  for (const s of [-0.22, 0.22]) boxIn(faces, at, [along + s, low + 0.25, side * front], 0.36, 0.76, 0.14, GLASS);
}

/** A window that lies in the roof. */
function skylight(faces: Faces, at: At, along: number, middle: number, side: number, onRoof: (side: number) => number): void {
  for (const [half, long, up, color] of [[0.42, 0.6, 0.05, ZINC], [0.34, 0.5, 0.075, GLASS]] as const) {
    const corner = (a: number, b: number) => at(along + a * half * side, onRoof(middle + b * long * side) + up, middle + b * long * side);
    faces.face([corner(-1, 1), corner(1, 1), corner(1, -1), corner(-1, -1)], color);
  }
}

/** On the side of a building to which `side` counts. With `flowers`, they hang over its front. */
function balcony(faces: Faces, at: At, [along, up, side]: readonly [number, number, number], long: number, color: Color, flowers?: Color): void {
  const deep = 1.05;
  boxIn(faces, at, [along, up - 0.05, side + deep / 2], long, 0.14, deep, color.clone().multiplyScalar(0.8));
  boxIn(faces, at, [along, up + 0.18, side + deep - 0.05], long, 0.68, 0.05, color, PLANKS);
  boxIn(faces, at, [along, up + 0.92, side + deep - 0.05], long, 0.08, 0.1, color);
  for (const end of [-1, 1]) boxIn(faces, at, [along + end * (long / 2 - 0.03), up + 0.18, side + deep / 2], 0.05, 0.8, deep, color, PLANKS);
  if (!flowers) return;
  const pots = Math.max(2, Math.round(long / 1.5));
  for (let i = 0; i < pots; i++) boxIn(faces, at, [along + ((i + 0.5) / pots - 0.5) * long, up + 0.72, side + deep + 0.07], 0.85, 0.24 + 0.08 * (i % 3), 0.24, flowers);
}

/** A building with its real outline and a flat roof. */
function block(faces: Faces, box: Box, { corners, heightM }: Building, footM: number, wall: Color, some: number, made: number): void {
  const outline = corners.map(({ east, north }) => new Vector3(east - box.east, 0, box.north - north));
  const floors = Math.max(1, Math.round(heightM / FLOOR_M));
  const wallM = floors * FLOOR_M + 0.4;
  wallsAround(faces, outline, footM, wallM, wall, some, made);
  const flat = outline.map(({ x, z }) => new Vector2(x, -z));
  for (const triangle of ShapeUtils.triangulateShape(flat, [])) {
    const places = triangle.map((i) => outline[i]!.clone().setY(wallM)) as [Vector3, Vector3, Vector3];
    const isUp = places[1].clone().sub(places[0]).cross(places[2].clone().sub(places[0])).y > 0;
    faces.face(isUp ? places : places.reverse(), FLAT, GRAVEL);
  }
  outline.forEach((a, i) => {
    const b = outline[(i + 1) % outline.length]!;
    const width = a.distanceTo(b);
    if (width < 0.5) return;
    // Along this wall, up, and out of it.
    const [along, middle] = [b.clone().sub(a).divideScalar(width), a.clone().lerp(b, 0.5)];
    const at: At = (x, up, out) => new Vector3(middle.x + along.x * x - along.z * out, up, middle.z + along.z * x + along.x * out);
    boxIn(faces, at, [0, wallM - 0.12, -0.05], width + 0.2, 0.5, 0.4, STONE); // the edge of the roof
    if (width > 9 && some % 3 > 0 && made !== WALLS.brick) for (let floor = 1; floor < Math.min(floors, 6); floor++) balcony(faces, at, [0, floor * FLOOR_M, 0], width - 3, some % 3 === 1 ? WHITE : TIMBER);
  });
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
