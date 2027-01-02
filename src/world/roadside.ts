// SPDX-License-Identifier: AGPL-3.0-or-later
import { floorsOf, type Houses } from "./houses.ts";
import type { Flat } from "./shapes.ts";
import { Elevation } from "../core/route/elevation.ts";
import type { RouteLocation } from "../core/route/location.ts";
import type { RoadFinder } from "../core/route/road-finder.ts";
import { turnBetween, type Road } from "../core/route/route.ts";
import type { TurningPlace } from "../core/route/turning-place.ts";
import type { Climate } from "./climate.ts";
import type { NamedPlace } from "../core/route/named-place.ts";
import type { Place } from "./generate.ts";
import type { Land } from "./land.ts";
import { nameOfTop, placeSigns } from "./place-names.ts";
import { noise, randomNumbers } from "./random.ts";
import type { Region } from "./region.ts";
import { SIGHT_SIZES, sightsOf, type SightKind } from "./sights.ts";
import type { Spans } from "./spans.ts";
import type { Street } from "./street.ts";
import type { PlacedBuilding, Village } from "./village.ts";
import type { Ways } from "./ways.ts";
import type { GardenPiece, Gardens, ParkedCar } from "./gardens.ts";

/** What people have built beside one stretch of the road. */
export interface Roadside {
  /** They stand across the road; their height is that of the road. Their turn, like that of signs, is the way the rider goes. */
  arches: (Place & { text: string })[];
  signs: (Place & { sign: Sign })[];
  /** Each fence is a row of posts. */
  fences: Post[][];
  /** Walls of front gardens, with gates. */
  gardens: GardenPiece<Post>[];
  cars: (ParkedCar & { height: number })[];
  houses: House[];
  /** Real ones. `lowestM` is the lowest land below it, and `height` that of its floor. */
  buildings: (PlacedBuilding & { height: number; lowestM: number; isCity: boolean; floors: number; /** The middles of its walls that it shares with others. */ joins: Flat[] })[];
  /** Silly giants. Their turn is the way the rider goes, a little away from the road, so that they look at the rider. */
  treats: Treat[];
  /** Ordinary things of the country. Turned like houses. */
  sights: Sight[];
  /** Street lamps, only between houses. Their turn is the way their arm points: over the road. */
  lamps: Place[];
  /** Posts that show where the road goes. Which ones, or none at all, is for who draws them. */
  posts: RoadPost[];
}

/** `side` is 1 on the right of the road and -1 on the left. Near is the side on which people ride there. */
export type RoadPost = Place & { side: 1 | -1; isNear: boolean };

export type TreatKind =
  | "wine" | "croissant" | "cheese" | "pizza" | "espresso" | "gelato" | "pretzel" | "beer" | "cowbell" | "duck" | "banana"
  | "fries" | "waffle" | "chocolate" | "sushi" | "onigiri" | "paella" | "sangria" | "teapot" | "egg" | "salmon" | "cake" | "honey"
  | "sausage" | "burger" | "donut" | "pineapple" | "bean" | "avocado" | "pie" | "lamington" | "boerewors" | "potjie" | "penguin" | "polarbear";
export type Treat = Place & { kind: TreatKind };
export type Sight = Place & { kind: SightKind };

/** What a country is known for, with a wink. */
const TREATS: Record<string, TreatKind[]> = {
  France: ["wine", "croissant", "cheese"],
  Italy: ["pizza", "espresso", "gelato"],
  Austria: ["pretzel", "beer", "cowbell"],
  Belgium: ["fries", "waffle", "beer"],
  Switzerland: ["chocolate", "cheese", "cowbell"],
  Germany: ["sausage", "pretzel", "beer"],
  Spain: ["paella", "sangria"],
  "United Kingdom": ["teapot", "egg"],
  Norway: ["salmon", "waffle"],
  Slovenia: ["cake", "honey"],
  "United States": ["pineapple", "burger", "donut"],
  Colombia: ["bean", "avocado"],
  Japan: ["sushi", "onigiri"],
  Australia: ["pie", "lamington"],
  "South Africa": ["boerewors", "potjie"],
  Svalbard: ["polarbear", "salmon"],
  Antarctica: ["penguin", "gelato"],
};
const OTHER_TREATS: TreatKind[] = ["duck", "banana"];
export const treatsOf = (country: string | undefined): readonly TreatKind[] => TREATS[country ?? ""] ?? OTHER_TREATS;

/** The long side with the door looks to the right of the turn. `lowestM` is the lowest land below it. */
export type House = Place & { kind: "house" | "barn"; lowestM: number };

export type Post = Pick<Place, "east" | "north" | "height">;

export type Sign =
  | { kind: "distance"; km: number }
  | { kind: "climb"; lengthM: number; percent: number }
  /** With the name of the pass or the mountain, if it has one. */
  | { kind: "top"; heightM: number; name?: string }
  /** Where a village or a town begins or ends. */
  | { kind: "place"; name: string; latin?: string; irish?: string; isEnd: boolean }
  | { kind: "descent"; percent: number }
  | { kind: "bend"; isLeft: boolean }
  | { kind: "animal"; animal: Animal };

/** Life-size ones, which live there. The poles have one each: they never meet. */
export type Animal = "penguin" | "polarbear";
export const animalOf = (ground: { climate: Climate; location: RouteLocation } | undefined): Animal | undefined =>
  ground?.climate === "antarctic" ? "penguin" : ground?.climate === "arctic" && ground.location.latitude > BEARS_FROM ? "polarbear" : undefined;

const ARCH_M = 20; // ahead of the start, or the rider would begin below it and not see it
const ONE_ARCH_M = 100; // a finish this close to the start gets no arch of its own
const SIGN_AWAY_M = 5.2; // from the middle of the road, as are the next two
const FENCE_AWAY_M = 7.6;
const HOUSE_AWAY_M = 24;
const POST_EVERY_M = 3;
const HIGHEST_FOOT_M = 5; // of the stone below a building on a slope
const FARM_EVERY = 4; // stretches
const FARM_TRIES = 40;
const TREAT_EVERY = 3; // stretches
const TREAT_TRIES = 40;
const TREAT_AWAY_M = 11.5;
const TREAT_FROM_HOUSE_M = 16;
const SIGHT_EVERY = 6; // stretches
const SIGHT_TRIES = 24;
const SIGHT_VILLAGE = { count: 4, nearM: 70 };
const ISLAND_TREAT_M = 5;
const ISLAND_SIGN_M = 7.2; // from the middle
const ISLAND_SIGN_TURN = 0.45; // to the side where riders go, so that it does not hide what stands behind it
const LAMP_AWAY_M = 5.4;
const LAMP_IN_STREET_M = 3.9; // right behind the kerb
const LAMP_EVERY_M = 34;
const LAMP_HOUSES = { count: 3, nearM: 75 }; // fewer is only a farm
const LAMP_FROM_SIGN_M = 4;
const GARDEN_M = 27; // no fence this close to a house
const MOST_SLOPE_M = 1.8; // between the highest and the lowest corner of a house
const ROAD_POST = { everyM: 50, inBendM: 25, bendM: 200, awayM: 4.15, houses: 3, housesM: 45, fromThingM: 3 };
const SHARP_BEND_M = 130; // radius
const SIGNS_APART_M = 15;
const FINISH_CLEAR_M = 8; // before the arch
const PLACE_SIGN = { awayM: 5.9, wideM: 1.6, stepM: 8, mostM: 64 }; // it can stand a little earlier, where there is room
const BEARS_FROM = 74; // degrees north: not on the mainland of Norway
const ANIMAL_SIGN = { firstM: 160, everyM: 5000 };
export const HOUSE_SIZES = { house: { long: 11, deep: 7.5 }, barn: { long: 15, deep: 9 } };

export class RoadsideBuilder {
  private road: Road;
  private seed: number;
  private land: Land;
  private finder: RoadFinder;
  private street: Street;
  private houseKind: Houses;
  /** Which part of `road.drawn` belongs to a stretch. */
  private rangeOf: (index: number) => { from: number; to: number };
  private signs: { distanceM: number; side: number; sign: Sign }[];
  private village: Village | undefined;
  private ways: Ways | undefined;
  private gardens: Gardens | undefined;
  private treatKinds: readonly TreatKind[];
  private sightKinds: ReturnType<typeof sightsOf>;
  private spanned: (readonly [fromM: number, toM: number])[];
  private builtTreats = new Map<number, Treat[]>();
  private builtSights = new Map<number, Sight[]>();
  private builtHouses = new Map<number, House[]>();

  constructor(road: Road, seed: number, land: Land, finder: RoadFinder, rangeOf: (index: number) => { from: number; to: number }, region: Region, houseKind: Houses, street: Street, country?: string, village?: Village, ways?: Ways, spans?: Spans, gardens?: Gardens) {
    this.gardens = gardens;
    this.street = street;
    this.houseKind = houseKind;
    this.sightKinds = sightsOf(country, region);
    this.village = village;
    this.ways = ways;
    this.treatKinds = treatsOf(country);
    this.road = road;
    this.seed = seed;
    this.land = land;
    this.finder = finder;
    this.rangeOf = rangeOf;
    // No signs on bridges, in tunnels or on side roads.
    const spanned = this.spanned = (spans?.all ?? []).map(({ from, to }) => [road.drawn[from]!.distanceM - 5, road.drawn[to]!.distanceM + 5] as const);
    const hasRoom = (distanceM: number, side: number, wideM: number, awayM = SIGN_AWAY_M) => {
      const { east, north } = this.flatBeside(distanceM, side * awayM);
      return !spanned.some(([from, to]) => distanceM > from && distanceM < to) && (ways?.isFree(east, north, wideM) ?? true) && (village?.isFree(east, north, wideM) ?? true) && (gardens?.isFree({ east, north }) ?? true);
    };
    const places = land.ground?.places ?? [];
    const named = placeSigns(road, places, country, village).map(({ distanceM, sign }) => {
      const earlier = Array.from({ length: PLACE_SIGN.mostM / PLACE_SIGN.stepM + 1 }, (_, i) => distanceM - i * PLACE_SIGN.stepM);
      return { distanceM: earlier.find((at) => at > ARCH_M && hasRoom(at, road.side, PLACE_SIGN.wideM, PLACE_SIGN.awayM)) ?? distanceM, side: road.side, sign };
    });
    this.signs = planSigns(road, animalOf(land.ground), places, named).filter(({ distanceM, side }) => hasRoom(distanceM, side, 0.3));
  }

  /** On a road that the ride already used, only the signs are new. */
  build(index: number, isOldRoad: boolean): Roadside {
    const { road } = this;
    const [fromM, toM] = this.metres(index);
    const isHere = ({ distanceM }: { distanceM: number }) => distanceM >= fromM && distanceM < toM;
    return {
      arches: archesOf(road).filter(isHere).map(({ distanceM, text }) => ({ ...this.beside(distanceM, 0), height: road.at(distanceM).height, text })),
      signs: [
        ...this.signs.filter(isHere).map(({ distanceM, side, sign }) => ({ ...this.beside(distanceM, side * (sign.kind === "place" ? PLACE_SIGN.awayM : SIGN_AWAY_M)), sign })),
        // An arrow on the island: on which side to go round it.
        ...this.islands(index).map(({ turn }) => {
          const angle = turn.heading + Math.PI + ISLAND_SIGN_TURN * turn.side;
          const place = { east: turn.east + ISLAND_SIGN_M * Math.cos(angle), north: turn.north + ISLAND_SIGN_M * Math.sin(angle) };
          return { ...place, height: this.land.heightAt(place.east, place.north), sizeM: 1, turn: turn.heading, sign: { kind: "bend" as const, isLeft: turn.side < 0 } };
        }),
      ],
      fences: isOldRoad ? [] : this.fences(index),
      ...this.frontGardens(fromM, toM, isOldRoad),
      houses: isOldRoad ? [] : this.houses(index),
      buildings: isOldRoad ? [] : (this.village?.buildings(index) ?? []).map((building) => {
        const heights = building.corners.map(({ east, north }) => this.land.heightAt(east, north));
        // On a slope the floor is as high as the land on the high side, so that doors are not under it.
        const lowestM = Math.min(...heights);
        const joins = this.village!.joinsOf(building);
        const floors = floorsOf(building, this.houseKind, joins.length > 0, this.land.town.has(building.east, building.north));
        return { ...building, floors, joins, height: Math.min(Math.max(...heights), lowestM + HIGHEST_FOOT_M), lowestM, isCity: this.land.town.isCity(building.east, building.north) };
      }),
      treats: isOldRoad ? [] : this.treats(index),
      sights: isOldRoad ? [] : this.sights(index),
      lamps: isOldRoad ? [] : this.lamps(index),
      posts: isOldRoad ? [] : this.posts(index),
    };
  }

  private frontGardens(fromM: number, toM: number, isOldRoad: boolean): Pick<Roadside, "gardens" | "cars"> {
    const found = isOldRoad ? undefined : this.gardens?.between(fromM, toM);
    // Where the land is lower than the street, they hold up its pavement.
    const onLand = ({ east, north }: Flat, distanceM: number) => ({ east, north, height: Math.max(this.land.heightAt(east, north), this.road.at(distanceM).height) });
    return {
      gardens: (found?.pieces ?? []).map((piece) => ({ ...piece, from: onLand(piece.from, piece.distanceM), to: onLand(piece.to, piece.toM) })),
      cars: (found?.cars ?? []).map((car) => ({ ...car, height: this.road.at(car.distanceM).height })),
    };
  }

  /** The roundabouts in a stretch, each with something else on its island than what stands beside the road there. */
  private islands(index: number): { turn: TurningPlace; kind: TreatKind }[] {
    const { road, treatKinds } = this;
    if (!road.turns) return [];
    const [start, end] = road.turns;
    const isLast = this.rangeOf(index + 1).from >= road.drawn.length;
    return [
      ...(index === 0 ? [{ turn: start, kind: treatKinds.at(-1)! }] : []),
      ...(isLast ? [{ turn: end, kind: treatKinds[(Math.floor(index / TREAT_EVERY) + 1) % treatKinds.length]! }] : []),
    ];
  }

  private isHot({ east, north }: Place): boolean {
    return (this.land.volcano?.heatAt(east, north) ?? 0) > 0.05;
  }

  /** Some stretches have a farm: a house, and often a barn. */
  houses(index: number): House[] {
    const known = this.builtHouses.get(index);
    if (known) return known;
    const houses: House[] = [];
    this.builtHouses.set(index, houses);
    if (this.village) return houses; // the real ones are there
    // Neighbours are asked for too, also before the start and after the end.
    if (index % FARM_EVERY !== 1 || this.rangeOf(index).from >= this.road.drawn.length - 1) return houses;
    const random = randomNumbers(this.seed * 6133 + index * 15731);
    const addHouse = (kind: "house" | "barn", place: Place): boolean => {
      const { long, deep } = HOUSE_SIZES[kind];
      const [cos, sin] = [Math.cos(place.turn), Math.sin(place.turn)];
      const corners = [[1, 1], [1, -1], [-1, 1], [-1, -1], [0, 0]].map(([a, b]) => {
        const [x, y] = [(a! * long) / 2, (b! * deep) / 2];
        return this.land.heightAt(place.east + x * cos - y * sin, place.north + x * sin + y * cos);
      });
      const [lowestM, highestM] = [Math.min(...corners), Math.max(...corners)];
      const cover = this.land.coverAt(place.east, place.north);
      if (cover === "water" || cover === "bare" || cover === "snow" || this.isHot(place)) return false;
      if (highestM - lowestM > MOST_SLOPE_M || !this.isClear(place.east, place.north, HOUSE_AWAY_M - 1)) return false;
      houses.push({ ...place, kind, height: highestM + 0.15, lowestM });
      return true;
    };
    const [fromM, toM] = this.metres(index);
    for (let i = 0; i < FARM_TRIES; i++) {
      const at = fromM + (toM - fromM) * random();
      const side = random() < 0.5 ? -1 : 1;
      const away = HOUSE_AWAY_M + 14 * random();
      const place = this.beside(at, side * away);
      // The front looks at the road.
      const turn = place.turn + (side === 1 ? Math.PI : 0) + (random() - 0.5) * 0.5;
      if (!addHouse("house", { ...place, turn })) continue;
      if (random() < 0.6) addHouse("barn", { ...this.beside(at + 19, side * (away + 7)), turn: turn + Math.PI / 2 });
      break;
    }
    return houses;
  }

  /** One just after the start, and then one in every few stretches, if there is a level place for it. */
  treats(index: number): Treat[] {
    const known = this.builtTreats.get(index);
    if (known) return known;
    const treats: Treat[] = this.islands(index).map(({ turn, kind }) => ({ east: turn.east, north: turn.north, height: this.land.heightAt(turn.east, turn.north), kind, sizeM: ISLAND_TREAT_M, turn: turn.heading }));
    this.builtTreats.set(index, treats);
    if (index % TREAT_EVERY !== 0) return treats;
    const random = randomNumbers(this.seed * 4177 + index * 9973);
    const houses = [index - 1, index, index + 1].flatMap((i) => this.houses(i));
    const [fromM, toM] = this.metres(index);
    const firstM = index === 0 ? ARCH_M + 25 : fromM;
    for (let i = 0; i < TREAT_TRIES; i++) {
      const at = firstM + (toM - firstM) * random();
      const side = random() < 0.5 ? -1 : 1;
      const place = this.beside(at, side * (TREAT_AWAY_M + 3 * random()));
      const around = [[2, 0], [-2, 0], [0, 2], [0, -2]].map(([east, north]) => this.land.heightAt(place.east + east!, place.north + north!));
      const lowestM = Math.min(...around);
      const isLevel = Math.max(...around) - lowestM < 1.8 && Math.abs(place.height - this.road.at(at).height) < 3;
      if (this.land.coverAt(place.east, place.north) === "water" || this.isHot(place) || !isLevel || !this.isClear(place.east, place.north, TREAT_AWAY_M - 1)) continue;
      if (houses.some((house) => Math.hypot(house.east - place.east, house.north - place.north) < TREAT_FROM_HOUSE_M)) continue;
      if (this.village && !this.village.isFree(place.east, place.north, 3)) continue;
      if (this.ways && !this.ways.isFree(place.east, place.north, 2.5)) continue;
      const kind = this.treatKinds[(index / TREAT_EVERY) % this.treatKinds.length]!;
      treats.push({ ...place, height: lowestM, kind, sizeM: 3.6 + 0.8 * random(), turn: place.turn - side * 0.4 });
      break;
    }
    return treats;
  }

  /** One in every few stretches, between houses or in the open, where there is a level place for it. */
  sights(index: number): Sight[] {
    const known = this.builtSights.get(index);
    if (known) return known;
    const sights: Sight[] = [];
    this.builtSights.set(index, sights);
    const { road, village } = this;
    if (index % SIGHT_EVERY !== 2 || this.rangeOf(index).from >= road.drawn.length - 1) return sights;
    const random = randomNumbers(this.seed * 5261 + index * 12917);
    const [fromM, toM] = this.metres(index);
    const around = [index - 1, index, index + 1].filter((i) => i >= 0 && this.rangeOf(i).from < road.drawn.length - 1);
    const things = [
      ...around.flatMap((i) => this.houses(i)).map((house) => ({ ...house, clearM: 11 })), ...around.flatMap((i) => this.treats(i)).map((treat) => ({ ...treat, clearM: 4 })),
      ...this.signs.filter(({ distanceM }) => distanceM > fromM - 50 && distanceM < toM + 50).map(({ distanceM, side }) => ({ ...this.flatBeside(distanceM, side * SIGN_AWAY_M), clearM: 3 })),
    ];
    for (let i = 0; i < SIGHT_TRIES; i++) {
      const at = fromM + (toM - fromM) * random();
      const side = random() < 0.5 ? -1 : 1;
      const kinds = village?.hasMany(SIGHT_VILLAGE.count, road.at(at), SIGHT_VILLAGE.nearM) ? this.sightKinds.village : this.sightKinds.open;
      const turn = (index - 2) / SIGHT_EVERY;
      const kind = kinds[(turn + i) % kinds.length];
      // The only kind there is comes less often.
      if (!kind || (kinds.length === 1 && turn % 2 === 1) || this.spanned.some(([from, to]) => at > from && at < to)) continue;
      const { clearM, awayM } = SIGHT_SIZES[kind];
      const place = this.beside(at, side * (awayM + 0.1 * awayM * random()));
      const cover = this.land.coverAt(place.east, place.north);
      if (cover === "water" || cover === "snow" || this.isHot(place) || !this.isClear(place.east, place.north, awayM - 0.5)) continue;
      const heights = [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => this.land.heightAt(place.east + 0.7 * clearM * a!, place.north + 0.7 * clearM * b!));
      if (Math.max(...heights) - Math.min(...heights) > Math.max(0.5, 0.3 * clearM) || Math.abs(place.height - road.at(at).height) > 0.13 * awayM) continue;
      if (!(village?.isFree(place.east, place.north, clearM) ?? true) || !(this.ways?.isFree(place.east, place.north, clearM) ?? true)) continue;
      if (things.some((thing) => Math.hypot(thing.east - place.east, thing.north - place.north) < thing.clearM + clearM)) continue;
      sights.push({ ...place, height: Math.min(...heights), kind, turn: place.turn + (side === 1 ? Math.PI : 0) });
      break;
    }
    return sights;
  }

  /** In villages, on the right and on the left in turn. Where there is no room, the other side or nothing. */
  private lamps(index: number): Place[] {
    const { village, road } = this;
    if (!village) return [];
    const [fromM, toM] = this.metres(index);
    // Without their heights: these are on the whole road, and the land there would have to be made.
    const things = [...this.sights(index), ...this.signs.map(({ distanceM, side }) => this.flatBeside(distanceM, side * SIGN_AWAY_M)), ...archesOf(road).flatMap(({ distanceM }) => [-1, 1].map((side) => this.flatBeside(distanceM, side * LAMP_AWAY_M)))];
    const lamps: Place[] = [];
    for (let slot = Math.ceil(fromM / LAMP_EVERY_M); slot * LAMP_EVERY_M < toM; slot++) {
      const at = slot * LAMP_EVERY_M;
      if (this.spanned.some(([from, to]) => at > from && at < to) || !village.hasMany(LAMP_HOUSES.count, road.at(at), LAMP_HOUSES.nearM)) continue;
      const usual = slot % 2 ? 1 : -1;
      const isPaved = this.street.pavementTo(this.street.sampleAt(at), usual) > 0;
      const awayM = isPaved ? LAMP_IN_STREET_M : LAMP_AWAY_M;
      for (const [side, moveM] of [[usual, 0], [usual, 6], [-usual, 0], [-usual, 6]] as const) {
        const place = this.beside(at + moveM, side * awayM);
        const isFree = Math.abs(place.height - road.at(at + moveM).height) < 1.2 && this.isClear(place.east, place.north, awayM - 0.4)
          && village.isFree(place.east, place.north, 0.2) && (this.ways?.isFree(place.east, place.north, 0.4) ?? true) && (this.gardens?.isFree(place) ?? true)
          && things.every((thing) => Math.hypot(thing.east - place.east, thing.north - place.north) > LAMP_FROM_SIGN_M);
        if (!isFree) continue;
        lamps.push({ ...place, turn: place.turn + (side * Math.PI) / 2 });
        break;
      }
    }
    return lamps;
  }

  /** On both sides, closer together in bends. None in villages, on bridges and side roads, or where a sign stands. */
  private posts(index: number): RoadPost[] {
    const { road, village } = this;
    const [fromM, toM] = this.metres(index);
    const things = [...this.signs.map(({ distanceM }) => distanceM), ...archesOf(road).map(({ distanceM }) => distanceM)];
    const posts: RoadPost[] = [];
    if (this.street.isOld) return posts;
    for (let slot = Math.ceil(Math.max(0, fromM) / ROAD_POST.inBendM); slot * ROAD_POST.inBendM < Math.min(toM, road.lengthM); slot++) {
      const at = slot * ROAD_POST.inBendM;
      const isBend = Math.abs(turnBetween(road.at(Math.max(0, at - 15)), road.at(Math.min(road.lengthM, at + 15)))) > 30 / ROAD_POST.bendM;
      if (at % ROAD_POST.everyM !== 0 && !isBend) continue;
      if (this.spanned.some(([from, to]) => at > from && at < to) || things.some((thing) => Math.abs(thing - at) < ROAD_POST.fromThingM)) continue;
      if (this.land.town.has(road.at(at).east, road.at(at).north) || village?.hasMany(ROAD_POST.houses, road.at(at), ROAD_POST.housesM)) continue;
      for (const side of [1, -1] as const) {
        const place = this.beside(at, side * ROAD_POST.awayM);
        if (Math.abs(place.height - road.at(at).height) > 0.8 || this.street.isPaved(place, 0.3) || !this.isClear(place.east, place.north, ROAD_POST.awayM - 0.3)) continue;
        if (!(village?.isFree(place.east, place.north, 0.2) ?? true) || !(this.ways?.isFree(place.east, place.north, 0.5) ?? true)) continue;
        posts.push({ ...place, side, isNear: side === road.side });
      }
    }
    return posts;
  }

  /** Every post has a fixed place on the road, so that fences go on from one stretch to the next. */
  private fences(index: number): Post[][] {
    const [fromM, toM] = this.metres(index);
    const houses = [index - 1, index, index + 1].flatMap((i) => this.houses(i));
    const sights = [index - 1, index, index + 1].flatMap((i) => this.sights(i));
    const fences: Post[][] = [];
    if (this.street.isOld) return fences;
    for (const side of [-1, 1]) {
      let posts: Post[] = [];
      const finish = () => {
        if (posts.length > 1) fences.push(posts);
        posts = [];
      };
      for (let post = Math.ceil(Math.max(0, fromM) / POST_EVERY_M); ; post++) {
        const at = post * POST_EVERY_M;
        if (at > this.road.lengthM) break;
        const place = this.beside(at, side * FENCE_AWAY_M);
        // Not where the land falls away beside the road.
        const isFree = Math.abs(place.height - this.road.at(at).height) < 1.5 && noise(this.seed + 12 + side, at / 95, 0.5) > -0.05 && !this.street.isPaved(place, 0.5) && !this.land.town.has(place.east, place.north) && this.isClear(place.east, place.north, FENCE_AWAY_M - 0.6)
          && (this.village?.isFree(place.east, place.north, 0.5) ?? true)
          && (this.ways?.isFree(place.east, place.north, 0.6) ?? true)
          && houses.every((h) => Math.hypot(h.east - place.east, h.north - place.north) > GARDEN_M)
          && sights.every((sight) => Math.hypot(sight.east - place.east, sight.north - place.north) > SIGHT_SIZES[sight.kind].clearM + 0.7);
        if (isFree) posts.push({ east: place.east, north: place.north, height: place.height });
        else finish();
        if (at >= toM) break; // this one is the first of the next stretch
      }
      finish();
    }
    return fences;
  }

  private metres(index: number): [from: number, to: number] {
    const { from, to } = this.rangeOf(index);
    const { drawn, lengthM } = this.road;
    return [drawn[from]!.distanceM, drawn[to]?.distanceM ?? lengthM];
  }

  /** A place at a distance along the road, to the right of its middle. */
  private beside(distanceM: number, rightM: number): Place {
    const place = this.flatBeside(distanceM, rightM);
    return { ...place, height: this.land.heightAt(place.east, place.north), sizeM: 1, turn: this.road.at(distanceM).heading };
  }

  /** Whether a place is this far from the middle of the road. Beside a narrow street, everything stands closer to it. */
  private isClear(east: number, north: number, awayM: number): boolean {
    return this.finder.isClear(east, north, awayM - this.street.lessNear({ east, north }));
  }

  private flatBeside(distanceM: number, besideM: number): { east: number; north: number } {
    const rightM = besideM - Math.sign(besideM) * this.street.lessAt(this.street.sampleAt(distanceM));
    const { east, north, heading } = this.road.at(distanceM);
    return { east: east + Math.sin(heading) * rightM, north: north - Math.cos(heading) * rightM };
  }
}

/** Where the arches of a road stand. */
export function archesOf(road: Road): { distanceM: number; text: string }[] {
  const [start, end] = [road.at(ARCH_M), road.at(road.lengthM)];
  const endsAtStart = road.isLoop || Math.hypot(end.east - start.east, end.north - start.north) < ONE_ARCH_M;
  return endsAtStart ? [{ distanceM: ARCH_M, text: "START / FINISH" }] : [{ distanceM: ARCH_M, text: "START" }, { distanceM: road.lengthM, text: "FINISH" }];
}

function planSigns(road: Road, animal: Animal | undefined, places: readonly NamedPlace[], named: { distanceM: number; side: number; sign: Sign }[]): { distanceM: number; side: number; sign: Sign }[] {
  const signs = [...named];
  const add = (distanceM: number, sign: Sign, side: number = road.side) => {
    if (road.isLoop || distanceM >= 0) signs.push({ distanceM: road.isLoop ? (distanceM + road.lengthM) % road.lengthM : distanceM, side, sign });
  };
  for (let km = 1; km * 1000 < road.lengthM; km++) add(km * 1000, { kind: "distance", km });
  if (animal) for (let at = ANIMAL_SIGN.firstM; at < road.lengthM; at += ANIMAL_SIGN.everyM) add(at, { kind: "animal", animal });
  for (const { startM, lengthM } of new Elevation(road).climbs) {
    const topM = startM + lengthM;
    const top = road.at(topM).height;
    add(startM - 60, { kind: "climb", lengthM, percent: ((top - road.at(startM).height) / lengthM) * 100 });
    const name = nameOfTop(places, road.at(topM));
    add(topM, { kind: "top", heightM: top, ...(name && { name }) });
    let steepest = 0;
    const endM = road.isLoop ? topM + road.lengthM : road.lengthM;
    for (let at = topM; at < endM && road.at(at).gradientPercent < 1; at += 5) steepest = Math.min(steepest, road.at(at).gradientPercent);
    if (steepest < -4) add(topM + 60, { kind: "descent", percent: -steepest });
  }
  for (let at = road.isLoop ? 0 : 10; at < road.lengthM - 10; at += 18) {
    const turn = road.at(at + 10).heading - road.at(at - 10).heading;
    const bend = Math.atan2(Math.sin(turn), Math.cos(turn)) / 20; // 1 / radius
    // On the outside, where a rider looks.
    if (Math.abs(bend) > 1 / SHARP_BEND_M) add(at, { kind: "bend", isLeft: bend > 0 }, bend > 0 ? 1 : -1);
  }
  // Signs that would hide each other move on a little.
  signs.sort((a, b) => a.distanceM - b.distanceM);
  const lastAt = new Map<number, number>();
  for (const sign of signs) {
    sign.distanceM = Math.min(road.lengthM - FINISH_CLEAR_M, Math.max(sign.distanceM, (lastAt.get(sign.side) ?? -Infinity) + SIGNS_APART_M));
    lastAt.set(sign.side, sign.distanceM);
  }
  return signs;
}
