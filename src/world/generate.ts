// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Road } from "../core/route/route.ts";
import { buildRoadside, type Roadside } from "./roadside.ts";

/** A plain description of the world, in metres. The renderer draws it. */
export interface World {
  roadWidthM: number;
  land: {
    /** The corner with the lowest east and north. */
    east: number;
    north: number;
    cellM: number;
    columns: number;
    rows: number;
    /** Row by row, from the south. */
    heights: Float32Array;
  };
  trees: (Place & { kind: TreeKind })[];
  bushes: Place[];
  rocks: Place[];
  /** In patches of one kind. */
  flowers: (Place & { kind: FlowerKind })[];
  /** Tufts beside the road. There are very many, so they are kept as plain numbers: GRASS_FIELDS for each. */
  grass: Float32Array;
  roadside: Roadside;
}

export interface Place {
  east: number;
  north: number;
  height: number;
  sizeM: number;
  /** Which way it is turned, in radians. */
  turn: number;
}

export type TreeKind = "spruce" | "pine" | "oak" | "birch";
export type FlowerKind = "daisy" | "buttercup" | "poppy" | "bellflower";
export const GRASS_FIELDS = 5; // east, north, height, sizeM, turn

const ROAD_WIDTH_M = 7;
const CELL_M = 10;
const MARGIN_M = 700;
const SHELF_M = 18; // flat land beside the road; wider than a cell, so that no slope cuts through the road
const BLEND_M = 60;
const BELOW_ROAD_M = 0.3;
const TREES = 6500; // places that are tried; in open meadows most stay empty
const BUSHES = 2600;
const ROCKS = 1500;
const FLOWERS = 26000;
const TUFTS_PER_M = 26; // for each metre of road
const GRASS_FROM_M = 4.1; // from the middle of the road
const GRASS_WIDTH_M = 24;
const SIZES: Record<TreeKind, [min: number, more: number]> = { spruce: [7, 10], pine: [8, 7], oak: [6, 6], birch: [6, 5] };
const TREE_CLEAR_M = 9; // from the middle of the road
const HOUSE_CLEAR_M = 13; // from the middle of a house

/** Invents land and trees around a road. The same road and seed always give the same world. */
export function generateWorld(road: Road, seed: number): World {
  const { samples } = road;
  const easts = samples.map((s) => s.east);
  const norths = samples.map((s) => s.north);
  const east = Math.min(...easts) - MARGIN_M;
  const north = Math.min(...norths) - MARGIN_M;
  const columns = Math.ceil((Math.max(...easts) + MARGIN_M - east) / CELL_M) + 1;
  const rows = Math.ceil((Math.max(...norths) + MARGIN_M - north) / CELL_M) + 1;
  const heights = new Float32Array(columns * rows);
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      heights[row * columns + column] = landHeight(samples, seed, east + column * CELL_M, north + row * CELL_M);
    }
  }
  const land = { east, north, cellM: CELL_M, columns, rows, heights };

  const roadside = buildRoadside(road, randomNumbers(seed + 20), (placeEast, placeNorth) => heightAt(land, placeEast, placeNorth));
  const things = [...roadside.fences.flat(), ...roadside.signs];
  /** Nothing large grows in a house, through a fence or in front of a sign. */
  const isFree = (place: Place, wideM: number) => !roadside.houses.some((house) => Math.hypot(house.east - place.east, house.north - place.north) < HOUSE_CLEAR_M)
    && !things.some((thing) => Math.hypot(thing.east - place.east, thing.north - place.north) < wideM + 0.3);

  const random = randomNumbers(seed);
  const isClear = clearOf(samples);
  /** Somewhere beside the road, or undefined if that is on the road: in a bend, or where the road comes back. */
  const beside = (clearM: number, awayM: number, index = Math.floor(random() * samples.length)): Place | undefined => {
    const sample = samples[index]!;
    const away = (clearM + awayM) * (random() < 0.5 ? -1 : 1);
    const along = (random() - 0.5) * 6;
    const placeEast = sample.east - Math.sin(sample.heading) * away + Math.cos(sample.heading) * along;
    const placeNorth = sample.north + Math.cos(sample.heading) * away + Math.sin(sample.heading) * along;
    if (!isClear(placeEast, placeNorth, clearM)) return undefined;
    return { east: placeEast, north: placeNorth, height: heightAt(land, placeEast, placeNorth), sizeM: 1, turn: random() * 2 * Math.PI };
  };
  const woods = (place: Place) => noise(seed + 5, place.east / 130, place.north / 130) + 0.5 * noise(seed + 6, place.east / 45, place.north / 45);
  const lowest = heights.reduce((a, b) => Math.min(a, b));
  const highest = heights.reduce((a, b) => Math.max(a, b));

  const trees: World["trees"] = [];
  for (let i = 0; i < TREES; i++) {
    // Most stand near the road, where they show how fast the rider goes. The others make the hills green.
    const place = beside(TREE_CLEAR_M, random() < 0.6 ? 220 * random() ** 2 : 600 * random());
    if (!place || random() > 0.3 + 1.1 * woods(place)) continue;
    const isHigh = (place.height - lowest) / (highest - lowest) > 0.35 + 0.3 * random();
    const conifers = noise(seed + 7, place.east / 180, place.north / 180) + (random() - 0.5) * 0.7 > 0 || isHigh;
    const kind: TreeKind = conifers ? (random() < 0.7 ? "spruce" : "pine") : random() < 0.6 ? "oak" : "birch";
    const [min, more] = SIZES[kind];
    trees.push({ ...place, kind, sizeM: min + more * random() });
  }

  const bushes: Place[] = [];
  for (let i = 0; i < BUSHES; i++) {
    const place = beside(6.5, 160 * random() ** 2);
    if (place && random() < 0.4 + woods(place)) bushes.push({ ...place, sizeM: 0.6 + 1.1 * random() });
  }
  const rocks: Place[] = [];
  for (let i = 0; i < ROCKS; i++) {
    const place = beside(5.5, 260 * random() ** 1.5);
    // More of them high up.
    if (place && random() < 0.15 + 0.9 * ((place.height - lowest) / (highest - lowest))) rocks.push({ ...place, sizeM: 0.25 + 1.5 * random() ** 3 });
  }
  const flowers: World["flowers"] = [];
  for (let i = 0; i < FLOWERS; i++) {
    const place = beside(GRASS_FROM_M + 0.3, 30 * random() ** 1.5);
    if (!place || noise(seed + 8, place.east / 14, place.north / 14) < 0.25 + 0.3 * random()) continue;
    const which = noise(seed + 9, place.east / 60, place.north / 60) + 0.15 * (random() - 0.5);
    const kind: FlowerKind = which < -0.3 ? "poppy" : which < 0 ? "daisy" : which < 0.3 ? "buttercup" : "bellflower";
    flowers.push({ ...place, kind, sizeM: 0.25 + 0.2 * random() });
  }

  const grass: number[] = [];
  const spacingM = road.lengthM / samples.length;
  for (let i = 0; i < samples.length; i++) {
    for (let j = 0; j < TUFTS_PER_M * spacingM; j++) {
      const place = beside(GRASS_FROM_M, GRASS_WIDTH_M * random() ** 1.6, i);
      if (!place) continue;
      const lush = 1 + 0.5 * noise(seed + 10, place.east / 7, place.north / 7);
      grass.push(place.east, place.north, place.height, (0.16 + 0.2 * random()) * lush, place.turn);
    }
  }
  return {
    roadWidthM: ROAD_WIDTH_M, land,
    trees: trees.filter((tree) => isFree(tree, 0.5)),
    bushes: bushes.filter((bush) => isFree(bush, bush.sizeM)),
    rocks: rocks.filter((rock) => isFree(rock, rock.sizeM)),
    flowers, grass: new Float32Array(grass), roadside,
  };
}

/** The height of the land as it is drawn: each cell is two flat triangles. */
export function heightAt(land: World["land"], east: number, north: number): number {
  const x = (east - land.east) / land.cellM;
  const y = (north - land.north) / land.cellM;
  const column = Math.min(land.columns - 2, Math.max(0, Math.floor(x)));
  const row = Math.min(land.rows - 2, Math.max(0, Math.floor(y)));
  const [u, v] = [x - column, y - row];
  const corner = (c: number, r: number) => land.heights[(row + r) * land.columns + column + c]!;
  return u + v <= 1
    ? corner(0, 0) + (corner(1, 0) - corner(0, 0)) * u + (corner(0, 1) - corner(0, 0)) * v
    : corner(1, 1) + (corner(0, 1) - corner(1, 1)) * (1 - u) + (corner(1, 0) - corner(1, 1)) * (1 - v);
}

type Samples = Road["samples"];

function nearest(samples: Samples, east: number, north: number): { distanceM: number; height: number } {
  let best = Infinity;
  let height = 0;
  for (const sample of samples) {
    const squared = (sample.east - east) ** 2 + (sample.north - north) ** 2;
    if (squared < best) [best, height] = [squared, sample.height];
  }
  return { distanceM: Math.sqrt(best), height };
}

/** Returns a quick check whether a place is at least some metres, at most 20, from the middle of the road. */
function clearOf(samples: Samples): (east: number, north: number, clearM: number) => boolean {
  const BLOCK_M = 20;
  const blocks = new Map<string, Samples[number][]>();
  const keyOf = (column: number, row: number) => `${column} ${row}`;
  for (const sample of samples) {
    const key = keyOf(Math.floor(sample.east / BLOCK_M), Math.floor(sample.north / BLOCK_M));
    blocks.set(key, [...(blocks.get(key) ?? []), sample]);
  }
  return (east, north, clearM) => {
    const [column, row] = [Math.floor(east / BLOCK_M), Math.floor(north / BLOCK_M)];
    for (let c = column - 1; c <= column + 1; c++) {
      for (let r = row - 1; r <= row + 1; r++) {
        for (const sample of blocks.get(keyOf(c, r)) ?? []) {
          if ((sample.east - east) ** 2 + (sample.north - north) ** 2 < clearM ** 2) return false;
        }
      }
    }
    return true;
  };
}

function landHeight(samples: Samples, seed: number, east: number, north: number): number {
  const road = nearest(samples, east, north);
  if (road.distanceM <= SHELF_M) return road.height - BELOW_ROAD_M;

  // Further away, the land follows the height of all the road around it, plus hills of its own.
  let sum = 0;
  let steepness = 0;
  let weights = 0;
  for (let i = 0; i < samples.length; i += 4) {
    const sample = samples[i]!;
    const weight = 1 / ((sample.east - east) ** 2 + (sample.north - north) ** 2 + 400) ** 1.5;
    sum += sample.height * weight;
    steepness += Math.abs(sample.gradientPercent) * weight;
    weights += weight;
  }
  const general = sum / weights;
  const away = road.distanceM - SHELF_M;
  // Where the road climbs or descends, it runs along a mountain: up on one side, down on the other.
  const mountain = Math.min(1, steepness / weights / 6);
  const slope = isInside(samples, east, north) ? 110 * (1 - Math.exp(-away / 200)) : -45 * (1 - Math.exp(-away / 150));
  const lowest = 20;
  const hilliness = 5 + 0.45 * Math.max(0, general - lowest); // high roads get higher hills
  const hills = (noise(seed, east / 260, north / 260) + 0.4 * noise(seed + 1, east / 90, north / 90)) * hilliness * Math.min(1, away / 250);
  const part = Math.min(1, away / BLEND_M);
  const smooth = part * part * (3 - 2 * part);
  return (road.height - BELOW_ROAD_M) * (1 - smooth) + (general + mountain * slope + hills) * smooth;
}

/** Whether a place lies inside the loop: a line from it to the east then crosses the road an odd number of times. */
function isInside(samples: Samples, east: number, north: number): boolean {
  let inside = false;
  samples.forEach((a, i) => {
    const b = samples[(i + 1) % samples.length]!;
    if ((a.north > north) === (b.north > north)) return;
    if (east < a.east + ((north - a.north) / (b.north - a.north)) * (b.east - a.east)) inside = !inside;
  });
  return inside;
}

/** Smooth variation between -1 and 1. */
function noise(seed: number, x: number, y: number): number {
  const [column, row] = [Math.floor(x), Math.floor(y)];
  const ease = (t: number) => t * t * (3 - 2 * t);
  const [u, v] = [ease(x - column), ease(y - row)];
  const value = (c: number, r: number) => {
    let h = Math.imul(column + c, 374761393) ^ Math.imul(row + r, 668265263) ^ Math.imul(seed, 1274126177);
    h = Math.imul(h ^ (h >>> 13), 1103515245);
    return (((h ^ (h >>> 16)) >>> 0) / 0xffffffff) * 2 - 1;
  };
  const south = value(0, 0) * (1 - u) + value(1, 0) * u;
  const north = value(0, 1) * (1 - u) + value(1, 1) * u;
  return south * (1 - v) + north * v;
}

/** Repeatable "random" numbers from 0 to 1. */
function randomNumbers(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
