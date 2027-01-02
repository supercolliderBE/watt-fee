// SPDX-License-Identifier: AGPL-3.0-or-later

export type Climate = "tropical" | "mediterranean" | "dry" | "temperate" | "northern" | "arctic" | "antarctic";
type Box = readonly [south: number, north: number, west: number, east: number];

// Rough boxes on the map of the world, in degrees. The first that fits counts.
const BOXES: readonly (readonly [Climate, Box])[] = [
  ["temperate", [42.3, 44.5, -10, 3]], // the green north of Spain, and the Pyrenees
  ["temperate", [41.5, 47, 19.5, 45]], // away from the sea, in the Balkans and beyond
  ["mediterranean", [31, 44.3, -10, 37]],
  ["mediterranean", [27, 33.5, -19, -9]], // the Canary Islands and Madeira
  ["mediterranean", [32, 41, -125, -117]], // California
  ["mediterranean", [-38, -30, -74, -70]], // Chile
  ["mediterranean", [-35.5, -31, 17, 22]], // around Cape Town
  ["mediterranean", [-36, -30, 114, 120]], // around Perth
  ["mediterranean", [-38, -32, 133, 141]], // around Adelaide
  ["tropical", [24, 27, -83, -79.5]], // the south of Florida
  ["dry", [25, 42, -117, -103]], // from Arizona to the Rocky Mountains
  ["dry", [15, 31, -19, 60]], // Sahara and Arabia
  ["dry", [25, 45, 45, 74]], // from Iran to Kazakhstan
  ["dry", [36, 47, 74, 112]], // the Gobi and around it
  ["dry", [-32, -18, 114, 145]], // the middle of Australia
  ["dry", [-31, -17, 11, 25]], // Namib and Kalahari
  ["dry", [-30, -5, -82, -68]], // the coast of Peru and the Atacama
];
const TROPICAL_TO = 23.5;
const NORTHERN_FROM = 58;
/** Beyond these, nothing grows that is higher than a hand. */
const [ARCTIC_FROM, ANTARCTIC_FROM] = [70.5, -60];

export function climateAt(latitude: number, longitude: number): Climate {
  if (latitude > ARCTIC_FROM) return "arctic";
  if (latitude < ANTARCTIC_FROM) return "antarctic";
  const found = BOXES.find(([, [south, north, west, east]]) => latitude >= south && latitude <= north && longitude >= west && longitude <= east);
  if (found) return found[0];
  return Math.abs(latitude) < TROPICAL_TO ? "tropical" : Math.abs(latitude) > NORTHERN_FROM ? "northern" : "temperate";
}

export type TreeKind = "spruce" | "pine" | "oak" | "birch" | "palm" | "broadleaf" | "olive" | "umbrella" | "cypress" | "cactus" | "eucalyptus" | "cedar" | "bamboo" | "frailejon";
/** How much of each kind there is, out of 1 in all. */
type Mix = Partial<Record<TreeKind, number>>;

/** Which trees grow in the valley, and which from a part of the way up to where it is too cold for any. A temperate climate has rules of its own, in generate.ts. */
const TREES: Record<Exclude<Climate, "temperate">, readonly (readonly [from: number, mix: Mix])[]> = {
  tropical: [[0, { palm: 0.45, broadleaf: 0.55 }], [0.2, { palm: 0.12, broadleaf: 0.88 }], [0.45, { broadleaf: 0.85, pine: 0.15 }]],
  mediterranean: [[0, { olive: 0.36, umbrella: 0.27, cypress: 0.17, oak: 0.2 }], [0.45, { pine: 0.55, oak: 0.35, umbrella: 0.1 }], [0.7, { pine: 0.8, spruce: 0.2 }]],
  dry: [[0, { cactus: 0.72, olive: 0.28 }], [0.5, { pine: 0.7, olive: 0.3 }], [0.7, { pine: 0.65, spruce: 0.35 }]],
  northern: [[0, { birch: 0.45, pine: 0.25, spruce: 0.3 }], [0.6, { birch: 0.85, pine: 0.15 }]],
  arctic: [[0, {}]],
  antarctic: [[0, {}]],
};

/** Countries whose woods look like no others. */
const ANDES: readonly (readonly [number, Mix])[] = [...TREES.tropical, [0.72, { frailejon: 0.75, broadleaf: 0.25 }]];
const OWN_TREES: Partial<Record<string, readonly (readonly [from: number, mix: Mix])[]>> = {
  Australia: [[0, { eucalyptus: 1 }]],
  Japan: [[0, { bamboo: 0.25, oak: 0.3, cedar: 0.45 }], [0.4, { birch: 0.25, oak: 0.35, cedar: 0.4 }], [0.6, { birch: 0.5, spruce: 0.5 }]],
  Portugal: [[0, { eucalyptus: 0.35, pine: 0.3, oak: 0.15, umbrella: 0.2 }]],
  Colombia: ANDES, Ecuador: ANDES, Venezuela: ANDES,
};
/** A tree with a crown of hairy leaves, that grows in the cold high grass of the Andes, far above the woods. */
export const FRAILEJON_FROM = 0.72;
export const growsFrailejones = (country: string | undefined): boolean => OWN_TREES[country ?? ""] === ANDES;
/** Undefined where the climate decides. Each kind grows in groves of its own, so `chance` should be that of the place. */
export function ownTreeAt(country: string | undefined, high: number, chance: number): TreeKind | undefined {
  const own = OWN_TREES[country ?? ""];
  return own && pick(own, high, chance);
}

/** All that can grow somewhere in a climate. */
export const treesOf = (climate: Climate, country?: string): TreeKind[] =>
  OWN_TREES[country ?? ""] ? [...new Set(OWN_TREES[country!]!.flatMap(([, mix]) => Object.keys(mix) as TreeKind[]))] : climate === "temperate" ? ["spruce", "pine", "oak", "birch"] : [...new Set(TREES[climate].flatMap(([, mix]) => Object.keys(mix) as TreeKind[]))];

/** Which tree grows at a height, from 0 at the sea to 1 where it is too cold. `chance` goes from 0 to 1. */
export const treeAt = (climate: Exclude<Climate, "temperate">, high: number, chance: number): TreeKind => pick(TREES[climate], high, chance);

function pick(kinds: readonly (readonly [from: number, mix: Mix])[], high: number, chance: number): TreeKind {
  const mix = Object.entries(kinds.findLast(([from]) => high >= from)?.[1] ?? kinds[0]![1]) as [TreeKind, number][];
  let left = chance;
  return (mix.find(([, part]) => (left -= part) < 0) ?? mix[0]!)[0];
}

/** What is planted along the streets of a town: the first of these that grows there. */
const IN_STREETS: readonly TreeKind[] = ["broadleaf", "oak", "eucalyptus", "birch", "olive"];
export function streetTreeOf(climate: Climate, country?: string): TreeKind | undefined {
  const kinds = treesOf(climate, country);
  return IN_STREETS.find((kind) => kinds.includes(kind));
}

/** How much grows there, compared to a temperate place. */
export const GROWTH: Record<Climate, { trees: number; bushes: number; flowers: number; grass: number }> = {
  tropical: { trees: 1, bushes: 1.3, flowers: 0.6, grass: 1 },
  mediterranean: { trees: 0.85, bushes: 1.4, flowers: 0.7, grass: 0.75 },
  dry: { trees: 0.7, bushes: 1.3, flowers: 0.12, grass: 0.3 },
  temperate: { trees: 1, bushes: 1, flowers: 1, grass: 1 },
  northern: { trees: 1, bushes: 1, flowers: 0.6, grass: 0.9 },
  arctic: { trees: 0, bushes: 0, flowers: 0.25, grass: 0.35 },
  antarctic: { trees: 0, bushes: 0, flowers: 0, grass: 0 },
};
/** Cacti stand between bushes and on bare ground, where a map shows no trees. */
export const CACTI_IN_THE_OPEN = 0.22;
/** The same for frailejones, which stand in the grass like people. */
export const FRAILEJONES_IN_THE_OPEN = 0.2;
