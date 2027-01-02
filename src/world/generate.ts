// SPDX-License-Identifier: AGPL-3.0-or-later
import { limestoneAt } from "./burren.ts";
import { SILENCE, type PlaceSounds } from "../core/ride/ride-sounds.ts";
import type { Cover } from "../core/route/location.ts";
import { RoadFinder } from "../core/route/road-finder.ts";
import { between, type Road } from "../core/route/route.ts";
import { surfacesAlong, type SurfaceList } from "../core/route/surface.ts";
import { CACTI_IN_THE_OPEN, FRAILEJON_FROM, FRAILEJONES_IN_THE_OPEN, growsFrailejones, GROWTH, ownTreeAt, streetTreeOf, treeAt, type TreeKind } from "./climate.ts";
import { Gardens } from "./gardens.ts";
import type { Ground } from "./ground.ts";
import { atOnce, Land } from "./land.ts";
import { plantsIn, type CropKind } from "./fields.ts";
import { noise, randomNumbers } from "./random.ts";
import { housesAt, type Houses } from "./houses.ts";
import { regionAt, type Region } from "./region.ts";
import { bellOf, hasCicadas, hasCowbells, hasCrickets, SIGHT_SIZES } from "./sights.ts";
import { Spans } from "./spans.ts";
import { isLandmarkBridge, landmarksNear, type Landmark } from "./landmarks.ts";
import { pitchesNear, type Pitch } from "./pitches.ts";
import { Street, USUAL_WIDTH_M } from "./street.ts";
import { type WidthList, widthsAlong, widthsOver } from "../core/route/width.ts";
import { Village } from "./village.ts";
import { Volcano } from "./volcano.ts";
import { Ways } from "./ways.ts";
import { animalOf, archesOf, RoadsideBuilder, type Roadside } from "./roadside.ts";

export interface Place {
  east: number;
  north: number;
  height: number;
  sizeM: number;
  /** Which way it is turned, in radians. */
  turn: number;
}

export type FlowerKind = "daisy" | "buttercup" | "poppy" | "bellflower";
export const GRASS_FIELDS = 5; // east, north, height, sizeM, turn

/** Everything that belongs to one piece of the road: plain descriptions, in metres. The renderer draws them. */
export interface Stretch {
  /** The part of `road.drawn` that it covers. The last one is also the first of the next stretch, on a loop also after the end. */
  from: number;
  to: number;
  trees: (Place & { kind: TreeKind })[];
  bushes: Place[];
  rocks: Place[];
  /** In patches of one kind. */
  flowers: (Place & { kind: FlowerKind })[];
  /** Plants in rows, on fields. */
  crops: (Place & { kind: CropKind })[];
  /** Tufts beside the road. There are very many, so they are kept as plain numbers: GRASS_FIELDS for each. */
  grass: Float32Array;
  roadside: Roadside;
  /** Penguins in groups near the road, or a polar bear at a distance. */
  animals: Place[];
  /** On the sea near the poles, or stuck in its ice. */
  icebergs: Place[];
}

export const ROAD_WIDTH_M = USUAL_WIDTH_M;
const VILLAGE = { houses: 4, nearM: 60 }; // fewer is only a farm, without a pavement
const STRETCH_SAMPLES = 26; // 130 m
// Places that are tried for each metre of road. In open meadows most stay empty.
const TREES_PER_M = 1.57;
const TREES_PER_M_IN_WOODS = 2.3; // where real woods are known, all other places stay nearly empty
const BUSHES_PER_M = 0.63;
const ROCKS_PER_M = 0.36;
const FLOWERS_PER_M = 6.3;
const TUFTS_PER_M = 42;
const ICEBERGS_PER_M = 0.2;
const EDGE_TUFTS = 22; // between two samples, on each side
const GRASS_FROM_M = 4.1; // from the middle of the road
const GRASS_WIDTH_M = 24;
/** Each place with grass is a patch, that reaches this far for each metre of its size. */
export const GRASS_REACH = 1.9;
const SIZES: Record<TreeKind, [min: number, more: number]> = {
  spruce: [7, 10], pine: [8, 7], oak: [6, 6], birch: [6, 5],
  palm: [8, 7], broadleaf: [7, 9], olive: [3.5, 2.5], umbrella: [9, 6], cypress: [8, 7], cactus: [3, 4.5], eucalyptus: [11, 10], cedar: [13, 9], bamboo: [8, 5], frailejon: [1.3, 2.2],
};
/** Where the real cover of the land is known: which part of the places that are tried gets one. */
const GROWS: Record<"trees" | "bushes" | "rocks" | "flowers" | "grass", Partial<Record<Cover, number>>> = {
  trees: { trees: 1, buildings: 0.12, wetland: 0.08, shrubs: 0.06, grass: 0.04, crops: 0.015, bare: 0.004 },
  bushes: { shrubs: 1, trees: 0.4, wetland: 0.3, buildings: 0.2, grass: 0.12, moss: 0.1, bare: 0.06, crops: 0.03 },
  rocks: { bare: 1, moss: 0.4, snow: 0.2, shrubs: 0.2, grass: 0.1, trees: 0.08 },
  flowers: { grass: 1, wetland: 0.8, moss: 0.6, shrubs: 0.5, crops: 0.3, buildings: 0.3, trees: 0.2 },
  grass: { grass: 1, wetland: 1, crops: 0.8, shrubs: 0.8, buildings: 0.7, moss: 0.5, trees: 0.45, bare: 0.06 },
};
/** Where the wind from the sea keeps trees low. */
const SMALL = [2.8, 3] as const;
const TREE_CLEAR_M = 9; // from the middle of the road
/** What is left of high grass and wild flowers in the parks of a town. */
const MOWN = 0.05;
const NEAR_LANDMARK_M = 900; // from the road: further away only the land of the map is drawn
const TUNNEL_CLEAR_M = 7.5;
/** In a town, in rows along some of the streets. */
const STREET_TREES = { awayM: 5.5, everyM: 13, crownM: 1.9, sizeM: [6, 2] } as const;
const HOUSE_CLEAR_M = 13; // from the middle of a house
const TREAT_CLEAR_M = 5;
const HOT_CLEAR_M = 25; // from the middle of a stream of lava to a house or a side road
const TREES_AWAY_M = 600;
const [CROPS_CELL_M, CROPS_REACH_M] = [10, 70]; // from the middle of the road
const PART = 40; // how many things are placed in one go
const USUAL_BIRDS = 0.6;
const HEARD_M = 80; // how far away the land is looked at for what there is to hear
const BELLS_M = 450;
const INSECTS_TO_M = 1000; // above the sea; higher up it is too cold for them

/**
 * The world around a road, made piece by piece where the rider is. The same road and seed always give the
 * same world, whichever way the rider reached it.
 */
export class World {
  readonly road: Road;
  readonly land: Land;
  /** Where the road starts, if that is known. */
  readonly country: string | undefined;
  /** How houses look there. */
  readonly region: Region;
  readonly houses: Houses;
  /** The middle of each stretch. */
  readonly stretches: readonly { east: number; north: number }[];
  private seed: number;
  readonly finder: RoadFinder;
  private roadsides: RoadsideBuilder;
  private village: Village | undefined;
  /** Where the road is on a bridge or in a tunnel, and what else goes through the land, if that is known. */
  readonly spans: Spans | undefined;
  readonly ways: Ways | undefined;
  readonly surfaces: SurfaceList;
  /** How wide the road is, and its pavements. */
  readonly street: Street;
  readonly widths: WidthList;
  /** Sports fields, by stretch. */
  readonly pitches: ReadonlyMap<number, Pitch[]>;
  /** Famous buildings that can be seen from the road. */
  readonly landmarks: readonly Landmark[];

  /** With `ground`, the hills and mountains are the real ones. `country`, such as "Italy", decides which silly things stand beside the road. Without `surfaces`, the map decides where the road is gravel. With a `crater`, the road is on a volcano. With `streetM`, it is an old street of that width; otherwise the map tells what kind of road it is. */
  constructor(road: Road, seed: number, ground?: Ground, country?: string, surfaces?: SurfaceList, crater?: [latitude: number, longitude: number], streetM?: number, knownWidths: WidthList = []) {
    this.road = road;
    this.country = country;
    const { middleLatitude, longitude } = ground?.location ?? { middleLatitude: 50, longitude: 0 };
    this.region = regionAt(country, middleLatitude, longitude, ground?.climate ?? "temperate");
    this.houses = housesAt(this.region, country, middleLatitude, longitude);
    this.seed = seed;
    this.spans = ground?.ways && new Spans(ground.ways, road);
    this.surfaces = surfaces ?? (ground?.ways ? surfacesAlong(road.drawn, ground.ways.flatMap(({ kind, line, isPaved }) => (kind === "water" ? [] : [{ line, surface: isPaved === false ? "gravel" as const : "tarmac" as const }]))) : []);
    this.land = new Land(road, seed, ground, this.spans, this.region, country);
    this.finder = new RoadFinder(road.drawn, 25);
    this.stretches = Array.from({ length: Math.ceil(road.drawn.length / STRETCH_SAMPLES) }, (_, i) =>
      road.drawn[Math.min(road.drawn.length - 1, Math.floor((i + 0.5) * STRETCH_SAMPLES))]!);
    const seen = new RoadFinder(road.drawn, 500);
    this.landmarks = ground ? landmarksNear((latitude, longitude) => ground.placeOf(latitude, longitude), ({ east, north }, reachM) => {
      const found = seen.nearest(east, north, reachM);
      return found && road.drawn[found.index];
    }, ({ east, north }, awayM) => (awayM < NEAR_LANDMARK_M ? this.land.heightAt(east, north) : this.land.farHeightAt(east, north))) : [];
    this.pitches = pitchesNear(ground?.greens ?? [], seen, (sample) => Math.min(this.stretches.length - 1, Math.floor(sample / STRETCH_SAMPLES)));
    this.ways = this.spans && new Ways(ground!.ways!.filter(({ line, on }) => on !== "bridge" || !isLandmarkBridge(line, this.landmarks)), road, this.spans, STRETCH_SAMPLES);
    this.widths = streetM !== undefined ? [[0, streetM]] : ground?.ways ? widthsOver(knownWidths, widthsAlong(road.drawn, road.lengthM, ground.ways)) : knownWidths;
    this.street = new Street(road, this.widths, streetM !== undefined, (i) => this.spans?.at(i)?.kind === "tunnel");
    this.village = ground?.buildings && new Village(ground.buildings, road, STRETCH_SAMPLES, [...archesOf(road).map(({ distanceM }) => road.at(distanceM)), ...(road.turns ?? [])], this.ways, this.landmarks, this.street);
    const gardens = streetM !== undefined && this.village ? new Gardens(road, seed, this.street, this.village, this.ways) : undefined;
    this.street.pave([...(this.village?.walls() ?? []), ...(gardens?.edges ?? [])], ({ east, north }) => this.land.town.has(east, north), (place) => this.village!.hasMany(VILLAGE.houses, place, VILLAGE.nearM), gardens?.bays);
    if (ground && crater) this.land.volcano = new Volcano(ground.placeOf(...crater), road, this.land, (east, north) => (this.village?.isFree(east, north, HOT_CLEAR_M) ?? true) && (this.ways?.isFree(east, north, HOT_CLEAR_M) ?? true));
    this.roadsides = new RoadsideBuilder(road, seed, this.land, this.finder, (index) => this.range(index), this.region, this.houses, this.street, country, this.village, this.ways, this.spans, gardens);
  }

  isInTunnel(distanceM: number): boolean {
    const [first, second] = this.road.drawn;
    return this.spans?.at(Math.round((distanceM - first!.distanceM) / (second!.distanceM - first!.distanceM)))?.kind === "tunnel";
  }

  /** What can be heard beside the road, as amounts from 0 to 1. Nothing in a tunnel. */
  soundsAt(distanceM: number): PlaceSounds {
    if (this.isInTunnel(distanceM)) return SILENCE;
    const { east, north, height } = this.road.at(distanceM);
    const { ground } = this.land;
    if (!ground) return { ...SILENCE, birds: USUAL_BIRDS };
    const { region, country } = this;
    const around = Array.from({ length: 8 }, (_, i) => ground.coverAt(east + HEARD_M * Math.cos((i * Math.PI) / 4), north + HEARD_M * Math.sin((i * Math.PI) / 4)));
    const part = (...covers: Cover[]) => around.filter((there) => there && covers.includes(there)).length / around.length;
    const cold = Math.min(1, Math.max(0, (height - ground.treeLineM) / (ground.snowLineM - ground.treeLineM)));
    const warm = Math.min(1, Math.max(0, (INSECTS_TO_M - height) / 200));
    const bell = bellOf(country);
    return {
      // Most near woods, few in a town or high up.
      birds: Math.max(0.1, USUAL_BIRDS + 0.4 * part("trees") - 0.5 * part("buildings") - 0.3 * part("water")) * (1 - 0.95 * cold),
      bell,
      bells: bell ? Math.max(0, 1 - (this.village?.churchAwayM({ east, north }) ?? Infinity) / BELLS_M) : 0,
      cicadas: hasCicadas(region) ? warm * part("trees", "shrubs") : 0,
      crickets: hasCrickets(region) ? warm * part("grass", "shrubs", "crops", "trees") : 0,
      // Herds are here and there.
      cowbells: hasCowbells(region) ? part("grass") * Math.min(1, Math.max(0, 0.5 + 2 * noise(this.seed + 21, distanceM / 500, 0.5))) : 0,
    };
  }

  stretch(index: number): Stretch {
    return atOnce(this.stretchInParts(index));
  }

  /** The same, in small parts. */
  *stretchInParts(index: number): Generator<void, Stretch> {
    const { from, to } = this.range(index);
    const { drawn, lengthM, samples } = this.road;
    const { land, seed } = this;
    const roadside = this.roadsides.build(index, this.isOldRoad(index));
    yield;
    const made: Stretch = { from, to, trees: [], bushes: [], rocks: [], flowers: [], crops: [], grass: new Float32Array(), roadside, animals: [], icebergs: [] };
    // Where the ride comes back over a road, everything beside it is there already.
    if (this.isOldRoad(index)) return made;

    const random = randomNumbers(seed * 7919 + index * 104729);
    const lengthOfStretch = ((to - from) * lengthM) / (samples.length - (this.road.isLoop ? 0 : 1));
    /** Somewhere beside the road, or undefined if that is on the road: in a bend, or where the road comes back. */
    const beside = (clearM: number, awayM: number, at = from + Math.floor(random() * (to - from))): Place | undefined => {
      const sample = drawn[at]!;
      const away = (clearM + awayM) * (random() < 0.5 ? -1 : 1);
      const along = (random() - 0.5) * 6;
      const east = sample.east - Math.sin(sample.heading) * away + Math.cos(sample.heading) * along;
      const north = sample.north + Math.cos(sample.heading) * away + Math.sin(sample.heading) * along;
      if (!this.finder.isClear(east, north, clearM)) return undefined;
      if (this.spans?.at(at)?.kind === "tunnel" && !this.finder.isClear(east, north, TUNNEL_CLEAR_M)) return undefined;
      if (this.ways && !this.ways.isFree(east, north, 0.2)) return undefined;
      if (this.street.isPaved({ east, north })) return undefined;
      if (land.volcano && land.volcano.heatAt(east, north) > 0.05) return undefined;
      return { east, north, height: land.heightAt(east, north), sizeM: 1, turn: random() * 2 * Math.PI };
    };
    const tries = (perM: number) => Math.round(perM * lengthOfStretch);
    const things = [...roadside.fences.flat(), ...roadside.signs, ...roadside.lamps, ...roadside.gardens.map(({ from }) => from), ...roadside.cars];
    const built = this.builtAround(index);
    yield;
    /** Nothing large grows in a house or a giant snack, through a fence or in front of a sign. */
    const isFree = (place: Place, wideM: number) => !built.some(({ east, north, clearM }) => Math.hypot(east - place.east, north - place.north) < clearM)
      && (this.village?.isFree(place.east, place.north, wideM) ?? true)
      && (this.ways?.isFree(place.east, place.north, wideM) ?? true)
      && !things.some((thing) => Math.hypot(thing.east - place.east, thing.north - place.north) < wideM + 0.3);
    const climate = land.ground?.climate ?? "temperate";
    const hasFrailejones = land.ground !== undefined && growsFrailejones(this.country);
    /** From 0 at the sea to 1 where it is too cold for trees. */
    const high = (place: Place) => place.height / land.ground!.treeLineM;
    const isWarm = (place: Place) => high(place) < 0.5;
    /** The part of places like this one that gets something. Without a map, `madeUp` decides. */
    const chance = (kind: keyof typeof GROWS, place: Place, madeUp: number) => {
      const cover = land.coverAt(place.east, place.north);
      const mown = (kind === "grass" || kind === "flowers") && land.isMown(place.east, place.north) ? MOWN : 1;
      if (land.town.greenAt(place.east, place.north) === "pitch") return 0;
      if (kind === "trees" && climate === "dry" && isWarm(place) && (cover === "shrubs" || cover === "bare" || cover === "grass")) return CACTI_IN_THE_OPEN;
      if (kind === "trees" && hasFrailejones && high(place) > FRAILEJON_FROM && (cover === "shrubs" || cover === "moss" || cover === "grass")) return FRAILEJONES_IN_THE_OPEN;
      const usual = (cover ? (GROWS[kind][cover] ?? 0) : madeUp) * (kind === "rocks" ? 1 : GROWTH[climate][kind]) * mown;
      if (!land.hasLimestone) return usual;
      // Hazel and hawthorn, hardly any trees, and loose stones everywhere.
      const bare = limestoneAt(place.east, place.north, place.height, cover);
      if (kind === "rocks") return usual + (cover === "water" ? 0 : 0.12 + 0.9 * bare);
      if (kind === "bushes") return usual + (cover === "water" ? 0 : 0.18);
      return usual * (kind === "trees" ? 0.35 : 1 - 0.85 * bare);
    };
    const woods = (place: Place) => noise(seed + 5, place.east / 130, place.north / 130) + 0.5 * noise(seed + 6, place.east / 45, place.north / 45);
    const { ground } = land;
    /** From 0 in the valley to 1 on high mountains. */
    const highness = (place: Place) => (ground ? (place.height - ground.treeLineM + 1000) / 1000 : (place.height - land.lowestM) / 180);

    for (let i = tries(land.ground?.hasCovers ? TREES_PER_M_IN_WOODS : TREES_PER_M); i > 0; i--) {
      if (i % PART === 0) yield;
      // Most stand near the road, where they show how fast the rider goes. The others make the hills green.
      const place = beside(TREE_CLEAR_M, random() < 0.6 ? 220 * random() ** 2 : TREES_AWAY_M * random());
      if (!place || random() > chance("trees", place, 0.3 + 1.1 * woods(place))) continue;
      const isHigh = highness(place) > 0.17 + 0.28 * random();
      if (ground && !land.coverAt(place.east, place.north) && place.height > ground.treeLineM - 150 * random()) continue;
      const conifers = noise(seed + 7, place.east / 180, place.north / 180) + (random() - 0.5) * 0.7 > 0 || isHigh;
      const grove = 0.5 + 0.8 * noise(seed + 11, place.east / 110, place.north / 110) + 0.3 * (random() - 0.5);
      const own = ground && ownTreeAt(this.country, high(place) + 0.06 * (random() - 0.5), Math.min(0.999, Math.max(0, grove)));
      const kind: TreeKind = own ?? (climate !== "temperate" ? treeAt(climate, high(place) + 0.14 * (random() - 0.5), random()) : conifers && !land.hasLimestone ? (random() < 0.7 ? "spruce" : "pine") : random() < 0.6 ? "oak" : "birch");
      const [min, more] = land.hasLimestone ? SMALL : SIZES[kind];
      const tree = { ...place, kind, sizeM: min + more * random() };
      if (isFree(tree, this.village ? 3 : 0.5)) made.trees.push(tree);
    }
    const planted = land.ground && streetTreeOf(climate, this.country);
    if (planted) {
      const [fromM, toM] = [drawn[from]!.distanceM, drawn[from]!.distanceM + lengthOfStretch];
      for (let slot = Math.ceil(Math.max(0, fromM) / STREET_TREES.everyM); slot * STREET_TREES.everyM < toM; slot++) {
        const at = this.road.at(slot * STREET_TREES.everyM);
        for (const side of [-1, 1]) {
          const [east, north] = [at.east + Math.sin(at.heading) * side * STREET_TREES.awayM, at.north - Math.cos(at.heading) * side * STREET_TREES.awayM];
          if (land.coverAt(east, north) !== "paved" || noise(seed + 31 + side, slot * STREET_TREES.everyM / 210, 0.5) < 0) continue;
          const tree = { east, north, height: land.heightAt(east, north), turn: random() * 2 * Math.PI, kind: planted, sizeM: STREET_TREES.sizeM[0] + STREET_TREES.sizeM[1] * random() };
          const isRoom = this.finder.isClear(east, north, STREET_TREES.awayM - 0.4) && !this.spans?.at(from + Math.floor(((slot * STREET_TREES.everyM - fromM) / lengthOfStretch) * (to - from)));
          if (isRoom && isFree(tree, STREET_TREES.crownM)) made.trees.push(tree);
        }
      }
      yield;
    }
    for (let i = tries(BUSHES_PER_M); i > 0; i--) {
      if (i % PART === 0) yield;
      const place = beside(6.5, 160 * random() ** 2);
      if (!place || random() > chance("bushes", place, 0.4 + woods(place))) continue;
      const bush = { ...place, sizeM: 0.6 + 1.1 * random() };
      if (isFree(bush, bush.sizeM)) made.bushes.push(bush);
    }
    for (let i = tries(ROCKS_PER_M * (land.hasLimestone ? 3 : 1)); i > 0; i--) {
      if (i % PART === 0) yield;
      const place = beside(5.5, 260 * random() ** 1.5);
      // More of them high up.
      if (!place || random() > chance("rocks", place, 0.15 + 0.9 * Math.min(1, Math.max(0, highness(place))))) continue;
      const rock = { ...place, sizeM: 0.25 + 1.5 * random() ** 3 };
      if (isFree(rock, rock.sizeM)) made.rocks.push(rock);
    }
    for (let i = tries(FLOWERS_PER_M); i > 0; i--) {
      if (i % PART === 0) yield;
      const place = beside(GRASS_FROM_M + 0.3, 30 * random() ** 1.5);
      if (!place || noise(seed + 8, place.east / 14, place.north / 14) < 0.25 + 0.3 * random() || random() > chance("flowers", place, 1)) continue;
      const which = noise(seed + 9, place.east / 60, place.north / 60) + 0.15 * (random() - 0.5);
      const kind: FlowerKind = which < -0.3 ? "poppy" : which < 0 ? "daisy" : which < 0.3 ? "buttercup" : "bellflower";
      made.flowers.push({ ...place, kind, sizeM: 0.25 + 0.2 * random() });
    }
    if (ground?.hasCovers) {
      // Squares that belong to this stretch, because its middle is the nearest. Each is planted as a whole.
      const here = this.stretches[index]!;
      const near = this.stretches.flatMap(({ east, north }, i) => (i !== index && !this.isOldRoad(i) && Math.hypot(east - here.east, north - here.north) < 2 * CROPS_REACH_M + 300 ? [{ east, north, i }] : []));
      const isNearer = (other: { east: number; north: number; i: number }, { east, north }: { east: number; north: number }, awayM: number) => {
        const otherM = Math.hypot(east - other.east, north - other.north);
        return otherM < awayM || (otherM === awayM && other.i < index);
      };
      const [column, row] = [Math.round(here.east / CROPS_CELL_M), Math.round(here.north / CROPS_CELL_M)];
      const reach = Math.ceil((CROPS_REACH_M + lengthOfStretch / 2) / CROPS_CELL_M);
      for (let x = column - reach; x <= column + reach; x++) {
        for (let y = row - reach; y <= row + reach; y++) {
          const [east, north] = [x * CROPS_CELL_M, y * CROPS_CELL_M];
          const middle = { east: east + CROPS_CELL_M / 2, north: north + CROPS_CELL_M / 2 };
          const awayM = Math.hypot(middle.east - here.east, middle.north - here.north);
          const field = land.cropAt(middle.east, middle.north);
          if (!field || near.some((other) => isNearer(other, middle, awayM)) || this.finder.isClear(middle.east, middle.north, CROPS_REACH_M)) continue;
          for (const plant of plantsIn(field.kind, field.turn, east, north, CROPS_CELL_M)) {
            const isHere = land.cropAt(plant.east, plant.north)?.kind === field.kind && !built.some(({ east, north, clearM }) => Math.hypot(east - plant.east, north - plant.north) < clearM)
              && (this.village?.isFree(plant.east, plant.north, 2) ?? true) && (this.ways?.isFree(plant.east, plant.north, 1) ?? true);
            if (isHere) made.crops.push({ ...plant, kind: field.kind, height: land.heightAt(plant.east, plant.north), sizeM: 0.88 + 0.24 * random(), turn: field.turn });
          }
          yield;
        }
      }
    }
    const animal = animalOf(ground);
    if (animal) {
      for (let i = tries(ICEBERGS_PER_M); i > 0; i--) {
        const place = beside(60, 2500 * random());
        if (place && land.ground!.heightAt(place.east, place.north) <= 0) made.icebergs.push({ ...place, sizeM: 3 + 22 * random() ** 2 });
      }
      const isPenguin = animal === "penguin";
      const at = isPenguin ? random() < 0.45 && beside(8, 14 * random()) : random() < 0.14 && beside(20, 32 * random());
      const count = isPenguin ? 4 + Math.floor(9 * random()) : random() < 0.4 ? 2 : 1;
      if (at) for (let i = 0; i < count; i++) {
        // They all walk about the same way. The second bear is a cub.
        const place = { ...at, east: at.east + (isPenguin ? 4 : 3) * (random() - 0.5) * (i && 2), north: at.north + (isPenguin ? 4 : 3) * (random() - 0.5) * (i && 2), turn: at.turn + 0.9 * (random() - 0.5), sizeM: isPenguin ? 0.85 + 0.3 * random() : i ? 0.55 : 1.05 };
        if (land.coverAt(place.east, place.north) === "water" || !this.finder.isClear(place.east, place.north, 6) || !isFree(place, 1)) continue;
        made.animals.push({ ...place, height: land.heightAt(place.east, place.north) });
      }
      yield;
    }
    const grass: number[] = [];
    const growGrass = (place: Place, sizeM: number) => {
      if (random() > chance("grass", place, 1) || land.cropAt(place.east, place.north) || !(this.ways?.isFree(place.east, place.north, GRASS_REACH * sizeM * 0.7) ?? true)) return;
      grass.push(place.east, place.north, place.height, sizeM, place.turn);
    };
    for (let i = tries(TUFTS_PER_M); i > 0; i--) {
      if (i % PART === 0) yield;
      // Low right beside the road, where it is mown, and in the end higher.
      const isEdge = random() < 0.2;
      const sizeM = isEdge ? 0.09 + 0.07 * random() : 0.17 + 0.2 * random();
      const at = from + Math.floor(random() * (to - from));
      const place = beside(Math.max(GRASS_FROM_M, ROAD_WIDTH_M / 2 + 0.2 + GRASS_REACH * sizeM) - this.street.lessAt(at), isEdge ? 0.8 * random() : GRASS_WIDTH_M * random() ** 1.35, at);
      if (place) growGrass(place, sizeM * (isEdge ? 1 : 1 + 0.4 * noise(seed + 10, place.east / 7, place.north / 7)));
    }
    // Over the edge of a pavement.
    for (let i = from; i < to; i++) for (const side of [-1, 1]) {
      const [outerM, nextM] = [this.street.pavementTo(i, side), this.street.pavementTo(i + 1, side)];
      if (!outerM || !nextM) continue;
      const [a, b] = [drawn[i]!, drawn[(i + 1) % drawn.length]!];
      for (let n = 0; n < EDGE_TUFTS; n++) {
        const part = random();
        const at = between(a, b, part);
        const awayM = side * (outerM + (nextM - outerM) * part + 0.3 * random());
        const [east, north] = [at.east + Math.sin(at.heading) * awayM, at.north - Math.cos(at.heading) * awayM];
        if (this.village?.isFree(east, north, -0.4) ?? true) growGrass({ east, north, height: land.heightAt(east, north), sizeM: 1, turn: random() * 6 }, 0.08 + 0.1 * random());
      }
    }
    // Where no mower comes, at the posts of a fence, it grows high.
    for (const { east, north } of roadside.fences.flat()) {
      if (this.finder.isClear(east, north, GRASS_FROM_M + 0.5)) growGrass({ east, north, height: land.heightAt(east, north), sizeM: 1, turn: random() * 6 }, 0.32 + 0.16 * random());
    }
    made.grass = new Float32Array(grass);
    return made;
  }

  private range(index: number): { from: number; to: number } {
    const count = this.road.drawn.length;
    const from = index * STRETCH_SAMPLES;
    return { from, to: Math.min(this.road.isLoop ? count : count - 1, from + STRETCH_SAMPLES) };
  }

  private isOldRoad(index: number): boolean {
    const { from, to } = this.range(index);
    return this.road.drawn.slice(from, to).filter(({ isRepeat }) => isRepeat).length > (to - from) / 2;
  }

  private builtAround(index: number): { east: number; north: number; clearM: number }[] {
    const here = this.stretches[index]!;
    return this.stretches.flatMap((other, i) => {
      if (Math.hypot(other.east - here.east, other.north - here.north) > TREES_AWAY_M + 200 || this.isOldRoad(i)) return [];
      return [
        ...this.roadsides.houses(i).map(({ east, north }) => ({ east, north, clearM: HOUSE_CLEAR_M })),
        ...this.roadsides.treats(i).map(({ east, north }) => ({ east, north, clearM: TREAT_CLEAR_M })),
        ...this.roadsides.sights(i).map(({ east, north, kind }) => ({ east, north, clearM: SIGHT_SIZES[kind].clearM + 1.5 })),
      ];
    });
  }
}
