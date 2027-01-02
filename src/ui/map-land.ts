// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Cover } from "../core/route/location.ts";
import type { Way } from "../core/route/way.ts";

/** What the map of a ride has to know about the real land. */
export interface MapLand {
  coverAt(east: number, north: number): Cover | undefined;
  heightAt(east: number, north: number): number;
  ways: readonly Way[];
}

/** A part of the land in the shape of a picture: its left and upper edge, and its size, in metres. */
export interface Frame { west: number; north: number; widthM: number; heightM: number }

type Color = readonly [red: number, green: number, blue: number];
/** Soft and friendly, so that the road and the numbers stand out. */
const COLORS: Record<Cover, Color> = {
  trees: [86, 146, 88], shrubs: [146, 176, 104], grass: [142, 190, 106], crops: [196, 200, 118], moss: [160, 176, 130], wetland: [118, 174, 148],
  buildings: [200, 192, 180], paved: [200, 192, 180], bare: [180, 168, 146], snow: [226, 234, 242], water: [84, 164, 220],
};
const RIVER = "rgb(84 164 220)";
const [CELLS, SHARPNESS] = [200, 3]; // places from left to right where the land is looked at, and pixels for each
const SLICE_MS = 3; // of each picture of the ride, so that it does not stutter
const ROADS_FROM_M = 9000; // on a map of more land, side roads are only a tangle
const [HILLS, MOST_SHADE] = [0.45, 0.28];

/** How much lighter or darker a slope is. The light comes from the north-west, as on paper maps. Flat land is 0. */
export const shadeOf = (west: number, east: number, north: number, south: number, acrossM: number): number =>
  Math.max(-MOST_SHADE, Math.min(MOST_SHADE, (HILLS * (east - west + south - north)) / acrossM));

const nextMoment = () => new Promise((resolve) => setTimeout(resolve));

/** Paints a part of the land, a little at a time. Undefined if nothing is known about it, or if `isNeeded` says no before it is ready. */
export async function paintLand(land: MapLand, frame: Frame, isNeeded: () => boolean): Promise<HTMLCanvasElement | undefined> {
  const [columns, rows] = [CELLS, Math.round((CELLS * frame.heightM) / frame.widthM)];
  const cellM = frame.widthM / columns;
  const small = document.createElement("canvas");
  [small.width, small.height] = [columns, rows];
  const pen = small.getContext("2d")!;
  const picture = pen.createImageData(columns, rows);
  // One more row and column on each side, for the slopes at the edge.
  const heights = new Float32Array((columns + 2) * (rows + 2));
  let from = performance.now();
  const rest = async () => {
    if (performance.now() - from < SLICE_MS) return;
    await nextMoment();
    from = performance.now();
  };
  const place = (column: number, row: number) => [frame.west + (column + 0.5) * cellM, frame.north - (row + 0.5) * cellM] as const;
  for (let row = -1; row <= rows; row++) {
    for (let column = -1; column <= columns; column++) heights[(row + 1) * (columns + 2) + column + 1] = land.heightAt(...place(column, row));
    await rest();
    if (!isNeeded()) return undefined;
  }
  let isKnown = false;
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const cover = land.coverAt(...place(column, row));
      if (!cover) continue; // see-through
      isKnown = true;
      const at = (row + 1) * (columns + 2) + column + 1;
      const shade = cover === "water" ? 0 : shadeOf(heights[at - 1]!, heights[at + 1]!, heights[at - columns - 2]!, heights[at + columns + 2]!, 2 * cellM);
      const pixel = (row * columns + column) * 4;
      COLORS[cover].forEach((part, i) => (picture.data[pixel + i] = part * (1 + shade)));
      picture.data[pixel + 3] = 255;
    }
    await rest();
    if (!isNeeded()) return undefined;
  }
  if (!isKnown) return undefined;
  pen.putImageData(picture, 0, 0);

  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [columns * SHARPNESS, rows * SHARPNESS];
  const brush = canvas.getContext("2d")!;
  brush.imageSmoothingQuality = "high";
  brush.drawImage(small, 0, 0, canvas.width, canvas.height);
  const perM = canvas.width / frame.widthM;
  brush.lineCap = brush.lineJoin = "round";
  for (const isWater of [true, false]) { // rivers below roads
    if (!isWater && frame.widthM > ROADS_FROM_M) break;
    for (const { kind, line, widthM, on } of land.ways) {
      if ((kind === "water") !== isWater || kind === "path" || on === "tunnel") continue;
      const points = line.map(({ east, north }) => [(east - frame.west) * perM, (frame.north - north) * perM] as const);
      if (!points.some(([x, y]) => x > 0 && y > 0 && x < canvas.width && y < canvas.height)) continue;
      brush.strokeStyle = isWater ? RIVER : kind === "track" ? "rgb(255 255 255 / 40%)" : "rgb(255 255 255 / 75%)";
      brush.lineWidth = Math.max(isWater ? 1.2 : 1.5, widthM * perM);
      brush.beginPath();
      points.forEach(([x, y], i) => (i ? brush.lineTo(x, y) : brush.moveTo(x, y)));
      brush.stroke();
    }
    await rest();
  }
  return isNeeded() ? canvas : undefined;
}
