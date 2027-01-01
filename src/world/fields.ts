// SPDX-License-Identifier: AGPL-3.0-or-later
import { randomNumbers } from "./random.ts";
import type { Region } from "./region.ts";

export type CropKind = "wheat" | "maize" | "rapeseed" | "sunflower" | "potatoes" | "vines" | "lavender" | "rice" | "tea" | "redTulips" | "yellowTulips" | "pinkTulips";
/** Hay is a meadow, and stubble is what is left after the harvest: no plants of their own. */
export type Crop = CropKind | "hay" | "stubble";

/** How far apart the rows are, and the plants in a row. */
export const ROWS: Record<CropKind, { rowM: number; stepM: number }> = {
  wheat: { rowM: 1.5, stepM: 1.5 }, rapeseed: { rowM: 1.5, stepM: 1.5 }, rice: { rowM: 1.3, stepM: 1.3 },
  maize: { rowM: 1.5, stepM: 1.3 }, sunflower: { rowM: 1.6, stepM: 1.2 }, potatoes: { rowM: 1.6, stepM: 1.1 },
  vines: { rowM: 2.6, stepM: 1.5 }, lavender: { rowM: 1.9, stepM: 1.05 }, tea: { rowM: 2.1, stepM: 1.5 },
  redTulips: { rowM: 1.3, stepM: 1.1 }, yellowTulips: { rowM: 1.3, stepM: 1.1 }, pinkTulips: { rowM: 1.3, stepM: 1.1 },
};

/** What farmers grow, and which part of the fields has it. What blooms in spring and in summer stands side by side: each place at its best. */
type Mix = readonly (readonly [Crop, number])[];
const USUAL: Mix = [["wheat", 0.3], ["maize", 0.25], ["stubble", 0.15], ["hay", 0.3]];
const MIXES: Partial<Record<Region, Mix>> = {
  provence: [["lavender", 0.45], ["vines", 0.3], ["wheat", 0.15], ["stubble", 0.1]],
  france: [["sunflower", 0.3], ["wheat", 0.25], ["vines", 0.2], ["maize", 0.15], ["hay", 0.1]],
  germany: [["vines", 0.3], ["rapeseed", 0.2], ["wheat", 0.2], ["maize", 0.15], ["hay", 0.15]],
  flanders: [["potatoes", 0.25], ["maize", 0.25], ["wheat", 0.25], ["hay", 0.25]],
  england: [["wheat", 0.35], ["rapeseed", 0.3], ["hay", 0.35]],
  scotland: [["wheat", 0.3], ["hay", 0.7]],
  spain: [["sunflower", 0.25], ["vines", 0.3], ["wheat", 0.25], ["stubble", 0.2]],
  northSpain: [["vines", 0.3], ["wheat", 0.3], ["maize", 0.2], ["sunflower", 0.2]],
  italy: [["sunflower", 0.3], ["vines", 0.4], ["wheat", 0.3]],
  southItaly: [["vines", 0.5], ["wheat", 0.3], ["stubble", 0.2]],
  japan: [["rice", 0.65], ["tea", 0.35]],
  cape: [["vines", 0.75], ["wheat", 0.25]],
  andes: [["maize", 0.4], ["potatoes", 0.35], ["hay", 0.25]],
};
const DUTCH: Mix = [["redTulips", 0.15], ["yellowTulips", 0.15], ["pinkTulips", 0.15], ["potatoes", 0.2], ["hay", 0.35]];

const mixOf = (country: string | undefined, region: Region): Mix => (country === "Netherlands" ? DUTCH : (MIXES[region] ?? USUAL));
const isPlant = (crop: Crop): crop is CropKind => crop !== "hay" && crop !== "stubble";
/** All that can stand in rows there. */
export const cropsOf = (country: string | undefined, region: Region): CropKind[] => mixOf(country, region).map(([crop]) => crop).filter(isPlant);

const [FIELD_M, SLANT, EDGE_M] = [140, 0.3, 2.5];

/** The field at a place, if there are any fields. They have straight edges, and each has its own crop. */
export function fieldAt(country: string | undefined, region: Region, east: number, north: number): { crop: Crop; /** The direction of its rows, along one of its edges. */ turn: number; isEdge: boolean } {
  const [x, y] = [east / FIELD_M, (north + SLANT * east) / FIELD_M];
  const [column, row] = [Math.floor(x), Math.floor(y)];
  const random = randomNumbers(column * 7349 + row * 91813);
  const mix = mixOf(country, region);
  let left = random();
  const crop = (mix.find(([, part]) => (left -= part) < 0) ?? mix[0]!)[0];
  const edge = EDGE_M / FIELD_M;
  const isEdge = [x - column, y - row].some((part) => part < edge || part > 1 - edge);
  return { crop, turn: random() < 0.5 ? -Math.atan(SLANT) : Math.PI / 2, isEdge };
}

/** The plants of a crop in a square with this south-west corner. The rows go on in the next square. */
export function plantsIn(kind: CropKind, turn: number, east: number, north: number, sizeM: number): { east: number; north: number }[] {
  const { rowM, stepM } = ROWS[kind];
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const corners = [[0, 0], [sizeM, 0], [0, sizeM], [sizeM, sizeM]].map(([x, y]) => [(east + x!) * cos + (north + y!) * sin, (north + y!) * cos - (east + x!) * sin] as const);
  const range = (axis: 0 | 1, everyM: number) => [Math.ceil(Math.min(...corners.map((c) => c[axis])) / everyM), Math.floor(Math.max(...corners.map((c) => c[axis])) / everyM)] as const;
  const [[fromStep, toStep], [fromRow, toRow]] = [range(0, stepM), range(1, rowM)];
  const found: { east: number; north: number }[] = [];
  for (let row = fromRow; row <= toRow; row++) {
    for (let step = fromStep; step <= toStep; step++) {
      const [along, across] = [step * stepM, row * rowM];
      const place = { east: along * cos - across * sin, north: along * sin + across * cos };
      if (place.east >= east && place.east < east + sizeM && place.north >= north && place.north < north + sizeM) found.push(place);
    }
  }
  return found;
}
