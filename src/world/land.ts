// SPDX-License-Identifier: AGPL-3.0-or-later
import { isInBurren } from "./burren.ts";
import { RoadFinder } from "../core/route/road-finder.ts";
import { fieldAt, type Crop, type CropKind } from "./fields.ts";
import type { Cover } from "../core/route/location.ts";
import type { Road } from "../core/route/route.ts";
import type { Ground } from "./ground.ts";
import { noise } from "./random.ts";
import type { Region } from "./region.ts";
import { gullyM, type Spans } from "./spans.ts";
import { Town } from "./town.ts";
import type { Volcano } from "./volcano.ts";

/** A square of land. Its heights go row by row from the south, with one extra row and column on each side. */
export interface LandTile {
  /** The corner with the lowest east and north. */
  east: number;
  north: number;
  heights: Float32Array;
}

/** Does work that is split in small parts, for a ride without hitches, in one go. */
export function atOnce<T>(work: Generator<void, T>): T {
  for (;;) {
    const { done, value } = work.next();
    if (done) return value;
  }
}

export const CELL_M = 10;
export const TILE_CELLS = 50;
export const TILE_M = CELL_M * TILE_CELLS;
/** Numbers in one row of heights. */
export const TILE_ROW = TILE_CELLS + 3;

const SHELF_M = 20; // flat land beside the road; much wider than a cell, so that no slope cuts through the road
const BLEND_M = 60;
const BELOW_ROAD_M = 0.3;
const REACH_M = 900; // the road further away has no influence on the land
const REST_WEIGHT = 1 / 700 ** 3; // of the average height, for land that is far from any road
const DRY_M = 14; // from the middle of the road; the map would let water touch it
const ANOTHER_ROAD_M = 60; // along the road; less is the same piece of road
const TUNNEL_TOP_M = 9.5; // land over a tunnel is at least this far above the road
const OPEN_M = 18; // land this close to a road in the open does not go up over a tunnel, or it would cover that road
const CROPS_FROM_M = 9.5; // from the middle of the road, behind a fence
const FIELD_FROM_M = 26; // further than grass grows, and a cell more
const MOST_HILLS_M = 45;
const MOST_DIFFERENCE_M = 25; // in a tunnel or on a bridge, the road is far from the real land

/** A sample of the road, prepared for working out many heights. */
interface Influence { east: number; north: number; height: number; dx: number; dy: number; up: number; steepness: number; difference: number }

/** The shape of the land around a road. Each height depends only on its place, so that all tiles fit together. */
export class Land {
  readonly lowestM: number;
  readonly highestM: number;
  /** The real land, if it is known. Otherwise the land is made up. */
  readonly ground: Ground | undefined;
  /** If the road is on one: it needs to know where houses and other roads are, so it is made later. */
  volcano: Volcano | undefined;
  /** How much higher the road was recorded than the real land is, for each of `road.drawn`. */
  private differences: number[] = [];
  private usualDifferenceM = 0;
  private averageM: number;
  private road: Road;
  /** Where it is so full of buildings that the ground is paved. */
  readonly town: Town;
  /** Whether bare limestone comes through the grass. */
  readonly hasLimestone: boolean;
  private spans: Spans | undefined;
  private seed: number;
  private finder: RoadFinder;
  /** 1 if the inside of a loop is on the left, and -1 if it is on the right. */
  private inside: number;
  private tiles = new Map<string, LandTile>();

  /** Which stone, soil and crops it has. */
  readonly region: Region;
  readonly country: string | undefined;

  constructor(road: Road, seed: number, ground?: Ground, spans?: Spans, region: Region = "elsewhere", country?: string) {
    this.region = region;
    this.country = country;
    this.road = road;
    this.spans = spans;
    this.ground = ground;
    this.town = new Town(ground?.buildings, ground?.greens);
    this.hasLimestone = ground !== undefined && isInBurren(ground.location);
    this.seed = seed;
    this.finder = new RoadFinder(road.drawn, 100);
    const heights = road.samples.map(({ height }) => height);
    this.lowestM = heights.reduce((a, b) => Math.min(a, b));
    this.highestM = heights.reduce((a, b) => Math.max(a, b));
    this.averageM = heights.reduce((a, b) => a + b) / heights.length;
    const area = road.samples.reduce((sum, a, i, all) => {
      const b = all[(i + 1) % all.length]!;
      return sum + a.east * b.north - b.east * a.north;
    }, 0);
    this.inside = area >= 0 ? 1 : -1;
    if (ground) {
      const differences = road.drawn.map(({ east, north, height }) => height - ground.heightAt(east, north));
      const usual = (this.usualDifferenceM = differences.toSorted((a, b) => a - b)[Math.floor(differences.length / 2)]!);
      this.differences = differences.map((value) => Math.max(usual - MOST_DIFFERENCE_M, Math.min(usual + MOST_DIFFERENCE_M, value)));
      // On a bridge or in a tunnel it says nothing: there it goes from that of one end to that of the other.
      for (const { from, to } of spans?.all ?? []) {
        const [first, last] = [this.differences[from]!, this.differences[to]!];
        for (let i = from; i <= to; i++) this.differences[i] = first + ((last - first) * (i - from)) / (to - from);
      }
    }
  }

  /** The real land where no road has influence. */
  farHeightAt(east: number, north: number): number {
    return (this.ground?.heightAt(east, north) ?? 0) + this.usualDifferenceM;
  }

  /** Whether the grass at a place is mown: in a town, a park, a garden or on a sports field. */
  isMown(east: number, north: number): boolean {
    const green = this.town.greenAt(east, north);
    return green === "lawn" || green === "pitch" || this.town.has(east, north);
  }

  /** What covers the real land, if that is known. Beside the road it is always green, except in a town or on a square. */
  coverAt(east: number, north: number): Cover | undefined {
    const cover = this.ground?.coverAt(east, north);
    const green = cover === "water" || cover === "snow" ? undefined : this.town.greenAt(east, north);
    if (green === "square") return "paved";
    if (green === "pitch") return "grass";
    if (green === "lawn") return cover === "trees" ? "trees" : "grass"; // a satellite sees where the trees of a park are
    if (this.town.has(east, north)) {
      // A satellite sees the trees in a street as a wood. Real parks are on the map of streets.
      const isPaved = cover === "water" ? !this.finder.isClear(east, north, DRY_M) : cover === "buildings" || this.town.isFull(east, north);
      if (isPaved) return green ?? "paved";
    }
    return (cover === "water" || cover === "buildings") && !this.finder.isClear(east, north, DRY_M) ? (this.ground?.climate === "antarctic" ? "snow" : "grass") : cover;
  }

  /** The crop that stands in rows at a place, if a map shows fields there. Beside the road, there is a strip of grass. */
  cropAt(east: number, north: number): { kind: CropKind; turn: number } | undefined {
    if (this.coverAt(east, north) !== "crops") return undefined;
    const { crop, turn, isEdge } = fieldAt(this.country, this.region, east, north);
    return crop === "hay" || crop === "stubble" || isEdge || !this.finder.isClear(east, north, CROPS_FROM_M) ? undefined : { kind: crop, turn };
  }

  /** What a field looks like from some way off. Undefined close to the road, where the grass between it and the rows has its own colour. */
  fieldAt(east: number, north: number): Crop | undefined {
    return this.finder.isClear(east, north, FIELD_FROM_M) ? fieldAt(this.country, this.region, east, north).crop : undefined;
  }

  hasTile(column: number, row: number): boolean {
    return this.tiles.has(`${column} ${row}`);
  }

  /** Tiles are counted from the start of the road, to the east and the north. */
  tile(column: number, row: number): LandTile {
    const key = `${column} ${row}`;
    if (!this.tiles.has(key)) atOnce(this.prepare(column, row));
    return this.tiles.get(key)!;
  }

  /** Makes a tile in small parts. */
  *prepare(column: number, row: number): Generator<void> {
    this.tiles.set(`${column} ${row}`, yield* this.makeTile(column * TILE_M, row * TILE_M));
  }

  /** The height of the land as it is drawn: each cell is two flat triangles. */
  heightAt(east: number, north: number): number {
    const tile = this.tile(Math.floor(east / TILE_M), Math.floor(north / TILE_M));
    const [x, y] = [(east - tile.east) / CELL_M, (north - tile.north) / CELL_M];
    const [column, row] = [Math.min(TILE_CELLS - 1, Math.floor(x)), Math.min(TILE_CELLS - 1, Math.floor(y))];
    const [u, v] = [x - column, y - row];
    const corner = (c: number, r: number) => tile.heights[(row + r + 1) * TILE_ROW + column + c + 1]!;
    return u + v <= 1
      ? corner(0, 0) + (corner(1, 0) - corner(0, 0)) * u + (corner(0, 1) - corner(0, 0)) * v
      : corner(1, 1) + (corner(0, 1) - corner(1, 1)) * (1 - u) + (corner(1, 0) - corner(1, 1)) * (1 - v);
  }

  /** Forgets what is far away. It comes back exactly the same when it is needed. */
  forget(east: number, north: number, beyondM: number): void {
    for (const [key, tile] of this.tiles) {
      if (Math.hypot(tile.east + TILE_M / 2 - east, tile.north + TILE_M / 2 - north) > beyondM) this.tiles.delete(key);
    }
  }

  private *makeTile(east: number, north: number): Generator<void, LandTile> {
    const around = (metres: number) => this.finder.within(east - metres, north - metres, east + TILE_M + metres, north + TILE_M + metres);
    const near = around(SHELF_M + BLEND_M + 2 * CELL_M);
    const wide = around(REACH_M).filter((i) => i % 4 === 0).map((i): Influence => {
      const { east: x, north: y, height, heading, gradientPercent } = this.road.drawn[i]!;
      // Up is towards the inside of a loop. Elsewhere it is on the left of a climb, also for a ride coming down it.
      const up = this.road.isLoop ? this.inside : Math.max(-1, Math.min(1, gradientPercent / 2));
      return { east: x, north: y, height, dx: Math.cos(heading), dy: Math.sin(heading), up, steepness: Math.abs(gradientPercent), difference: this.differences[i] ?? 0 };
    });
    const heights = new Float32Array(TILE_ROW ** 2);
    for (let row = 0; row < TILE_ROW; row++) {
      yield;
      for (let column = 0; column < TILE_ROW; column++) {
        heights[row * TILE_ROW + column] = this.heightOf(east + (column - 1) * CELL_M, north + (row - 1) * CELL_M, near, wide);
      }
    }
    return { east, north, heights };
  }

  private heightOf(east: number, north: number, near: number[], wide: Influence[]): number {
    const beside = this.roadBeside(east, north, near);
    const road = beside && beside.awayM <= SHELF_M + BLEND_M ? beside : undefined;
    const span = road && this.spans?.at(road.index);
    const open = this.spans?.all.length ? near.filter((i) => !this.spans?.at(i)) : near;
    let base = (road?.height ?? 0) - BELOW_ROAD_M;
    let isOverTunnel = false;
    if (road && span?.kind === "bridge") base = Math.min(base, this.lowestRoad(east, north, open, Infinity) - BELOW_ROAD_M) - gullyM(span, road.index);
    else if (span?.kind === "tunnel" && open.every((i) => Math.hypot(this.road.drawn[i]!.east - east, this.road.drawn[i]!.north - north) > OPEN_M)) isOverTunnel = true;
    else if (road && road.awayM <= SHELF_M) return this.lowestRoad(east, north, open, road.height) - BELOW_ROAD_M;

    // Further away, the land follows the height of all the road around it, plus hills of its own.
    let [sum, steepness, side, weights] = [this.averageM * REST_WEIGHT, 0, 0, REST_WEIGHT];
    let difference = this.usualDifferenceM * REST_WEIGHT;
    let nearest = REACH_M ** 2;
    for (const sample of wide) {
      const [dx, dy] = [east - sample.east, north - sample.north];
      const squared = dx * dx + dy * dy;
      if (squared >= REACH_M ** 2) continue;
      nearest = Math.min(nearest, squared);
      const base = squared + 400;
      const weight = (1 - squared / REACH_M ** 2) ** 2 / (base * Math.sqrt(base));
      sum += sample.height * weight;
      difference += sample.difference * weight;
      steepness += sample.steepness * weight;
      side += (sample.dx * dy - sample.dy * dx > 0 ? sample.up : -sample.up) * weight;
      weights += weight;
    }
    const general = sum / weights;
    const awayM = (road?.awayM ?? Math.sqrt(nearest)) - SHELF_M;
    const part = Math.max(0, Math.min(1, awayM / BLEND_M));
    const smooth = part * part * (3 - 2 * part);
    const joined = (landM: number) => {
      if (road && isOverTunnel) base = Math.max(landM, road.height + TUNNEL_TOP_M);
      else if (span) base = Math.min(base, Math.max(landM, base - 15));
      return base * (1 - smooth) + landM * smooth;
    };
    // Real land is moved up or down a little, because the heights of a ride and of a map are never quite the same.
    if (this.ground) return joined(this.ground.heightAt(east, north) + difference / weights);
    // Where the road climbs or descends, it runs along a mountain: up on one side, down on the other.
    const mountain = Math.min(1, steepness / weights / 6) * (side / weights);
    const slope = mountain * (mountain > 0 ? 110 * (1 - Math.exp(-awayM / 200)) : 45 * (1 - Math.exp(-awayM / 150)));
    const hilliness = Math.min(MOST_HILLS_M, 5 + 0.45 * Math.max(0, general - this.lowestM)); // high roads get higher hills
    const hills = (noise(this.seed, east / 260, north / 260) + 0.4 * noise(this.seed + 1, east / 90, north / 90)) * hilliness * Math.min(1, awayM / 250);
    return joined(general + slope + hills);
  }

  /**
   * The lowest road close to a place, such as the lower part of a hairpin. Land may not cover it, and the higher road
   * then stands on a wall. Only roads that pass right beside the place count, with their height there.
   */
  private lowestRoad(east: number, north: number, near: number[], nearestM: number): number {
    let lowest = Infinity;
    for (const i of near) {
      const sample = this.road.drawn[i]!;
      const [dx, dy] = [east - sample.east, north - sample.north];
      if (dx * dx + dy * dy > SHELF_M ** 2) continue;
      const along = dx * Math.cos(sample.heading) + dy * Math.sin(sample.heading);
      // On the outside of a sharp bend, the places right beside the road are further apart.
      if (Math.abs(along) < 4 + 0.4 * Math.hypot(dx, dy)) lowest = Math.min(lowest, sample.height + (along * sample.gradientPercent) / 100);
    }
    return lowest === Infinity ? nearestM : lowest;
  }

  /** The nearest road and its height. Between two roads, such as those of a hairpin, the height goes from one to the other. */
  private roadBeside(east: number, north: number, near: number[]): { index: number; awayM: number; height: number } | undefined {
    const { drawn, lengthM, isLoop } = this.road;
    const nearest = (isAllowed: (distanceM: number) => boolean) => {
      let [best, squared] = [-1, Infinity];
      for (const i of near) {
        const sample = drawn[i]!;
        const away = (sample.east - east) ** 2 + (sample.north - north) ** 2;
        if (away < squared && isAllowed(sample.distanceM)) [best, squared] = [i, away];
      }
      return best < 0 ? undefined : { index: best, distanceM: drawn[best]!.distanceM, height: drawn[best]!.height, awayM: Math.sqrt(squared) };
    };
    const first = nearest(() => true);
    if (!first || first.awayM > SHELF_M + BLEND_M) return first;
    const second = nearest((distanceM) => {
      const along = Math.abs(distanceM - first.distanceM);
      return (isLoop ? Math.min(along, lengthM - along) : along) > ANOTHER_ROAD_M;
    });
    if (!second || second.awayM > SHELF_M + BLEND_M) return first;
    if (first.awayM <= SHELF_M) return first;
    const [a, b] = [first, second].map(({ awayM }) => 1 / (awayM - SHELF_M + 0.5) ** 2) as [number, number];
    return { index: first.index, awayM: first.awayM, height: (first.height * a + second.height * b) / (a + b) };
  }
}
