// SPDX-License-Identifier: AGPL-3.0-or-later
import { Color } from "three";
import type { Houses } from "../world/houses.ts";
import type { Region } from "../world/region.ts";
import type { HousePhoto } from "./house-photos.ts";
import { CITY_FRONTS, METAL, SHAGGY, TILES } from "./made-of.ts";

export type Wall = "plaster" | "brick" | "wood" | "stone" | "framed";

/** How houses are built somewhere. Everything that is not given is as in most of Europe. */
export interface HouseStyle {
  /** What walls are made of, with their colours. A kind that is there twice comes twice as often. */
  walls: (readonly [Wall, readonly Color[]])[];
  roofs: readonly Color[];
  roofMade: number;
  /** `hip` slopes to all four sides. Of `flat`, there is a part between the others. */
  shape: "gable" | "hip";
  flat: number;
  /** How steep: the height of the roof, for each metre that the house is deep. */
  steep: number;
  highestRoofM: number;
  /** How far the roof reaches past the walls. */
  overM: number;
  board: Color;
  /** The ends of a house can stand up above its roof, in steps or in curves. */
  gable: "plain" | "stepped" | "curved";
  /** Corners of a roof that bend up. */
  liftM: number;
  chimneys: "two" | "ends" | "one" | "none";
  windowsInRoof: "dormers" | "skylights" | "both" | "none";
  shutters: "some" | "none";
  /** Doors and window frames in bright colours. */
  isBright: boolean;
  balcony: { color: Color; hasFlowers: boolean } | undefined;
  veranda: boolean;
  /** Wood above a ground floor of plaster. */
  woodAbove: readonly Color[] | undefined;
  /** Bands of pale stone in walls of brick, above and below the windows. */
  bands: Color | undefined;
  /** Ends of beams that stick out of the wall. */
  hasBeams: boolean;
  mostFloors: number;
  /** What roofs, wood and stone look like close by. */
  photos: { roof: HousePhoto; wood: HousePhoto; stone: HousePhoto };
  /** In the streets of a city. With `isFlat`, blocks of flats have no pitched roof, and with `attic`, their top floor is a steep roof of this colour. */
  city: { front: keyof typeof CITY_FRONTS; walls: HouseStyle["walls"] | undefined; isFlat: boolean; attic?: Color };
  church: { wall: readonly [Wall, Color]; tower: "spire" | "bells" | "onion" | "battlement" | "small"; towerColor: Color; towerMade: Wall };
}

const colors = (...values: number[]) => values.map((value) => new Color(value));
const one = (value: number) => new Color(value);
const RED = colors(0xb0603f, 0xa4543a, 0xbb7250);
const BROWN = colors(0x6f5240, 0x7d5b43, 0x8f5a45);
const GREY = colors(0x5d646c, 0x6a6f73, 0x4f565e);
const PASTEL = colors(0xeee6d3, 0xe3c9a0, 0xf2efe8, 0xe8c9a8, 0xdcc7a8, 0xf0dfb4, 0xe2b99a);
const BRICK = colors(0x9d5a45, 0xa9694f, 0x8b5343, 0xb08263);
const STONE = colors(0xbcb09a, 0xaca595, 0xc4b494);
const GREY_STONE = colors(0x9a9890, 0x8b8a84, 0xa8a498);
const WHITES = colors(0xf4f1ea, 0xf7f5f0, 0xece6da);
const [WHITE, TIMBER, STONE_GREY] = [one(0xf0ece2), one(0x7a5233), one(0xb9b1a2)];

const USUAL: HouseStyle = {
  walls: [["plaster", PASTEL]], roofs: [...RED, ...BROWN, ...GREY], roofMade: TILES, shape: "gable", flat: 0, steep: 0.36, highestRoofM: 4.5, overM: 0.45, board: WHITE, gable: "plain", liftM: 0,
  chimneys: "two", windowsInRoof: "both", shutters: "some", isBright: false, balcony: undefined, veranda: false, woodAbove: undefined, bands: undefined, hasBeams: false, mostFloors: 99, photos: { roof: "pantile", wood: "board", stone: "thinStone" },
  city: { front: "usual", walls: undefined, isFlat: false },
  church: { wall: ["plaster", WHITE], tower: "spire", towerColor: STONE_GREY, towerMade: "stone" },
};
const bells = (towerColor: Color, towerMade: Wall = "stone"): HouseStyle["church"] => ({ wall: ["plaster", WHITE], tower: "bells", towerColor, towerMade });
const small = (color: number): HouseStyle["church"] => ({ wall: ["wood", one(color)], tower: "small", towerColor: one(color), towerMade: "wood" });

/** Low wooden houses with a veranda, below a roof of metal. */
const ISLAND: Partial<HouseStyle> = { photos: { roof: "iron", wood: "board", stone: "greyStone" }, walls: [["wood", colors(0xe9ede0, 0x9fc1a5, 0xa9cbd6, 0xefd98f, 0xe7a88c, 0xf4f2ea)], ["wood", colors(0x7fa88c, 0xf4f2ea, 0xd9e6e8)]], roofs: colors(0x9aa5a3, 0x5d7f6e, 0x8c4a3a, 0x6f8b98), roofMade: METAL, shape: "hip", steep: 0.29, overM: 0.9, windowsInRoof: "none", shutters: "none", chimneys: "none", veranda: true, mostFloors: 1, church: small(0xf6f4ee) };
const OWN: Record<Region, Partial<HouseStyle>> = {
  elsewhere: {},
  // Broad chalets: wood on a white ground floor, with a flat wide roof and flowers.
  alps: {
    photos: { roof: "shingle", wood: "beam", stone: "greyStone" },    walls: [["plaster", WHITES], ["plaster", PASTEL], ["stone", STONE]], roofs: [...BROWN, ...GREY], steep: 0.27, overM: 1.05, board: TIMBER, windowsInRoof: "skylights", chimneys: "one",
    balcony: { color: TIMBER, hasFlowers: true }, woodAbove: colors(0x7a5236, 0x8a6040, 0x5f4230, 0x9a7048),
    church: { wall: ["plaster", WHITE], tower: "onion", towerColor: WHITE, towerMade: "plaster" },
  },
  flanders: { city: { front: "dutch", walls: [["brick", BRICK], ["brick", colors(0x7f4a3c, 0x93523f, 0xa9694f)], ["plaster", WHITES]], isFlat: false }, photos: { roof: "pantile", wood: "board", stone: "greyStone" }, walls: [["brick", BRICK], ["brick", BRICK], ["brick", colors(0x7f4a3c, 0x93523f)], ["plaster", WHITES]], roofs: [...RED, ...RED, ...GREY], steep: 0.5, highestRoofM: 6, overM: 0.15, gable: "stepped", windowsInRoof: "dormers", shutters: "none", chimneys: "ends",
    church: { wall: ["brick", one(0x9d5a45)], tower: "spire", towerColor: one(0x8b5343), towerMade: "brick" } },
  ardennes: { photos: { roof: "slate", wood: "board", stone: "greyStone" }, walls: [["stone", GREY_STONE], ["stone", GREY_STONE], ["plaster", WHITES]], roofs: GREY, steep: 0.45, highestRoofM: 5.5, overM: 0.25, shutters: "none", church: { ...USUAL.church, wall: ["stone", GREY_STONE[0]!], towerColor: GREY_STONE[1]! } },
  germany: { photos: { roof: "flatTile", wood: "beam", stone: "goldStone" }, walls: [["framed", WHITES], ["framed", colors(0xeee0bd, 0xe9d3b0)], ["plaster", PASTEL]], roofs: [...RED, ...BROWN], steep: 0.55, highestRoofM: 6.5, windowsInRoof: "dormers", church: { ...USUAL.church, tower: "onion", towerColor: WHITE, towerMade: "plaster" } },
  france: { city: { front: "paris", walls: [["plaster", colors(0xe2d6bb, 0xdccfb2, 0xe8dec8, 0xd6c8aa)]], isFlat: true, attic: one(0x737d86) }, photos: { roof: "slate", wood: "board", stone: "goldStone" }, walls: [["stone", STONE], ["plaster", PASTEL], ["plaster", WHITES]], roofs: GREY, steep: 0.52, highestRoofM: 6, windowsInRoof: "dormers" },
  provence: { city: { front: "iron", walls: undefined, isFlat: false }, photos: { roof: "barrel", wood: "board", stone: "thinStone" }, walls: [["plaster", colors(0xe6c08a, 0xe0ad78, 0xeed3a4, 0xd99e72)], ["stone", STONE]], roofs: colors(0xc58561, 0xb97a55, 0xcc9570), steep: 0.17, windowsInRoof: "none", chimneys: "one", church: bells(STONE[2]!) },
  italy: { city: { front: "usual", walls: undefined, isFlat: false }, photos: { roof: "barrel", wood: "board", stone: "thinStone" }, walls: [["plaster", colors(0xe3b877, 0xdba06a, 0xe9cf9c, 0xd08e66, 0xeadfc6)], ["plaster", colors(0xe3b877, 0xeadfc6)], ["stone", STONE]], roofs: RED, steep: 0.19, windowsInRoof: "none", chimneys: "one", church: bells(one(0xb98a63), "brick") },
  // Houses with flat roofs, one above the other, in the colours of ice cream.
  southItaly: { photos: { roof: "barrel", wood: "board", stone: "thinStone" }, walls: [["plaster", colors(0xf0d9b0, 0xe8b58e, 0xf3ead8, 0xe6c6a0, 0xe3a78c, 0xd9d3bd)]], roofs: RED, flat: 0.65, steep: 0.17, windowsInRoof: "none", chimneys: "none", balcony: { color: one(0x4a4d50), hasFlowers: false }, church: bells(one(0xe6cfa0), "plaster") },
  spain: { city: { front: "iron", walls: [["plaster", colors(0xe0cda6, 0xd8bd92, 0xe6d8bc, 0xcfae86, 0xdcc3a8)], ["plaster", colors(0xc9b08c, 0xe3d3b4, 0xd9a98a, 0xc8c2b0)]], isFlat: true }, photos: { roof: "barrel", wood: "board", stone: "thinStone" }, walls: [["plaster", WHITES], ["plaster", WHITES], ["plaster", colors(0xf0dfb4, 0xe8c79a)]], roofs: colors(0xb9764f, 0xc48a60, 0xa9643f), flat: 0.25, steep: 0.18, windowsInRoof: "none", chimneys: "one", shutters: "none", balcony: { color: one(0x2d3033), hasFlowers: true }, church: bells(WHITE, "plaster") },
  northSpain: { photos: { roof: "barrel", wood: "beam", stone: "greyStone" }, walls: [["stone", STONE], ["plaster", WHITES], ["stone", GREY_STONE]], roofs: RED, steep: 0.24, overM: 0.7, windowsInRoof: "none", chimneys: "one", balcony: { color: TIMBER, hasFlowers: true }, church: bells(STONE[0]!) },
  // Mallorca and the Canary Islands.
  islands: { photos: { roof: "barrel", wood: "beam", stone: "goldStone" }, walls: [["plaster", WHITES], ["stone", colors(0xd6bd8d, 0xcdb182)], ["plaster", colors(0xf0cf8e, 0xe5a57e, 0xf3e6c4)]], roofs: colors(0xc08055, 0xb06d45), flat: 0.4, steep: 0.17, windowsInRoof: "none", chimneys: "none", balcony: { color: one(0x5f3d26), hasFlowers: true }, church: bells(one(0xd6bd8d)) },
  england: { photos: { roof: "slate", wood: "board", stone: "goldStone" }, walls: [["stone", colors(0xc9b48a, 0xbfa97f, 0xb7ab92)], ["brick", BRICK], ["framed", WHITES], ["brick", BRICK]], roofs: [...GREY, one(0x8a5440)], steep: 0.42, overM: 0.2, windowsInRoof: "none", shutters: "none", chimneys: "ends", church: { wall: ["stone", one(0xb7ab92)], tower: "battlement", towerColor: one(0xaca28b), towerMade: "stone" } },
  // White cottages with a chimney at each end.
  scotland: { photos: { roof: "slate", wood: "board", stone: "greyStone" }, walls: [["plaster", colors(0xf6f5f1, 0xefeeea)], ["plaster", colors(0xf6f5f1)], ["stone", GREY_STONE]], roofs: GREY, steep: 0.44, overM: 0.12, windowsInRoof: "dormers", shutters: "none", chimneys: "ends", mostFloors: 2, church: { wall: ["stone", GREY_STONE[1]!], tower: "small", towerColor: GREY_STONE[0]!, towerMade: "stone" } },
  nordic: { photos: { roof: "pantile", wood: "board", stone: "greyStone" }, walls: [["wood", colors(0x8e2f25, 0x9a3a2c)], ["wood", colors(0xf0eee6, 0xe8e4d6)], ["wood", colors(0xd3a24a, 0x8e2f25, 0x6f8796)]], roofs: [...GREY, one(0x3a3d42), one(0x5c7034)], steep: 0.42, overM: 0.5, windowsInRoof: "none", shutters: "none", chimneys: "one", mostFloors: 3, church: small(0xf4f2ec) },
  // Dark tiles with corners that bend up, over white walls and dark wood.
  japan: { photos: { roof: "greyTile", wood: "darkBoard", stone: "greyStone" }, walls: [["framed", colors(0xf0ebdc, 0xe6dfcc)], ["wood", colors(0x5a4332, 0x6b5140)], ["plaster", colors(0xe9e4d6, 0xd9d2c0)]], roofs: colors(0x474d55, 0x565c63, 0x3d434b), shape: "hip", steep: 0.3, overM: 0.95, board: one(0x5a4332), liftM: 0.35, windowsInRoof: "none", shutters: "none", chimneys: "none", mostFloors: 2 },
  // White walls, with doors, windows and balconies in the brightest colours.
  andes: { photos: { roof: "barrel", wood: "beam", stone: "thinStone" }, walls: [["plaster", WHITES], ["plaster", WHITES], ["plaster", colors(0xf2d16b, 0x7fb7c9, 0xe58a62)], ["brick", BRICK]], roofs: colors(0xb0603f, 0xa4543a, 0x9a5a40), flat: 0.2, steep: 0.22, overM: 0.8, windowsInRoof: "none", shutters: "none", isBright: true, chimneys: "none", balcony: { color: one(0xc8452f), hasFlowers: true }, mostFloors: 3, church: bells(WHITE, "plaster") },
  // White, with curved ends, below dark thatch.
  cape: { photos: { roof: "thatch", wood: "board", stone: "thinStone" }, walls: [["plaster", colors(0xf8f7f3, 0xf4f1ea)], ["plaster", colors(0xf8f7f3, 0xefe6d2)]], roofs: colors(0x5b5046, 0x6a5d4f, 0x4d453d), roofMade: SHAGGY, steep: 0.48, highestRoofM: 5.5, overM: 0.35, gable: "curved", windowsInRoof: "none", chimneys: "one", mostFloors: 2, church: { ...USUAL.church, towerColor: WHITE, towerMade: "plaster" } },
  australia: { photos: { roof: "iron", wood: "board", stone: "thinStone" }, walls: [["wood", colors(0xeceade, 0xd9e0d8, 0xe6d9b8, 0xb9c7c9)], ["brick", BRICK], ["wood", colors(0xeceade)]], roofs: colors(0x8f9a9c, 0x7c4a3c, 0x5f6f68, 0xa8aeae), roofMade: METAL, shape: "hip", steep: 0.27, overM: 0.5, windowsInRoof: "none", shutters: "none", chimneys: "one", veranda: true, mostFloors: 2, church: small(0xeceade) },
  hawaii: ISLAND,
  // The Keys: pastel colours, and white fences.
  florida: { ...ISLAND, photos: { roof: "iron", wood: "board", stone: "thinStone" }, walls: [["wood", colors(0xf4f2ea, 0xf2b9ae, 0xa9dbd6, 0xf3e2a0, 0xf4f2ea)]], roofs: colors(0xc3cccc, 0xb4bfc0, 0xd2d8d6), mostFloors: 2 },
  newEngland: { photos: { roof: "shingle", wood: "board", stone: "greyStone" }, walls: [["wood", colors(0xf2f0e8, 0xf2f0e8, 0xb7c0c0, 0x93433a, 0xd8c795)], ["brick", BRICK]], roofs: colors(0x4f555b, 0x5d5650, 0x474b50), steep: 0.46, highestRoofM: 5.5, overM: 0.3, windowsInRoof: "dormers", chimneys: "one", mostFloors: 3, church: small(0xf6f4ee) },
  rockies: { photos: { roof: "iron", wood: "log", stone: "greyStone" }, walls: [["wood", colors(0x7a5236, 0x8a6040, 0x6a4a34)], ["wood", colors(0x9a7a58, 0x6f7f74)], ["stone", GREY_STONE]], roofs: colors(0x4d6152, 0x6f4236, 0x5d646c), roofMade: METAL, steep: 0.5, highestRoofM: 5.5, overM: 0.8, board: TIMBER, windowsInRoof: "none", shutters: "none", chimneys: "one", veranda: true, mostFloors: 2, church: small(0xefeadd) },
  // Bright wooden houses against the dark of the winter.
  arctic: { photos: { roof: "iron", wood: "board", stone: "greyStone" }, walls: [["wood", colors(0xb8412f, 0xd99a2e, 0x4f7d8c, 0x6d8a4a, 0xe0b04a, 0x9a3a2c)]], roofs: colors(0x474b50, 0x5a5f66, 0x6d7478), roofMade: METAL, steep: 0.6, highestRoofM: 5.5, overM: 0.3, windowsInRoof: "none", shutters: "none", chimneys: "none", mostFloors: 3, church: small(0x9a3a2c) },
  // Research stations: plain buildings of metal.
  antarctic: { photos: { roof: "iron", wood: "iron", stone: "greyStone" }, walls: [["wood", colors(0x7f9f86, 0x8f6a4f, 0xb0432f, 0x5d7f98, 0xc9c5b8)]], roofs: colors(0x9aa5a8, 0x7d8a8e), roofMade: METAL, flat: 0.45, steep: 0.16, overM: 0.15, windowsInRoof: "none", shutters: "none", chimneys: "none", mostFloors: 2, church: small(0xf4f2ec) },
  // Clay, with round beams that stick out.
  adobe: { photos: { roof: "barrel", wood: "beam", stone: "thinStone" }, walls: [["plaster", colors(0xc9986e, 0xbb8a63, 0xd6ad84, 0xb57f5a)]], roofs: RED, flat: 0.85, steep: 0.18, windowsInRoof: "none", shutters: "none", chimneys: "none", hasBeams: true, mostFloors: 2, church: { ...bells(one(0xc9986e), "plaster"), wall: ["plaster", one(0xd6ad84)] } },
};

const DARK_BRICK = colors(0x7a4336, 0x8a4c3d, 0x6e3d33, 0x955a46);
/** In towns too, houses have the walls of the region. */
const OWN_WALLS: HouseStyle["city"] = { front: "usual", walls: undefined, isFlat: false };
const [PALE_STONE, GRANITE] = [one(0xc9c1ae), colors(0xa39d92, 0x938e85, 0xb0a99c)];
/** What is different in a part of a region, or in one country of it. */
const LOCAL: Record<Exclude<Houses, Region>, [Region, Partial<HouseStyle>]> = {
  // Red brick with bands of pale stone, below dark slates, and here and there a house of stone.
  meuse: ["ardennes", {
    walls: [["brick", DARK_BRICK], ["brick", DARK_BRICK], ["brick", BRICK], ["stone", GREY_STONE], ["plaster", WHITES]], bands: PALE_STONE, windowsInRoof: "both", chimneys: "two",
    city: { front: "usual", walls: [["brick", DARK_BRICK], ["brick", BRICK], ["plaster", WHITES]], isFlat: false },
  }],
  // Granite and white walls, with a chimney on each end.
  brittany: ["france", { city: OWN_WALLS, photos: { roof: "slate", wood: "board", stone: "greyStone" }, walls: [["stone", GRANITE], ["plaster", WHITES], ["stone", GRANITE]], roofs: GREY, steep: 0.5, highestRoofM: 5.5, overM: 0.15, chimneys: "ends", windowsInRoof: "dormers", church: { wall: ["stone", GRANITE[0]!], tower: "spire", towerColor: GRANITE[1]!, towerMade: "stone" } }],
  normandy: ["france", { city: OWN_WALLS, photos: { roof: "slate", wood: "beam", stone: "goldStone" }, walls: [["framed", WHITES], ["brick", BRICK], ["stone", STONE], ["framed", colors(0xeee6d2)]], roofs: [...GREY, one(0x6f5240)], steep: 0.55, highestRoofM: 6.5, windowsInRoof: "dormers" }],
  alsace: ["germany", { photos: { roof: "flatTile", wood: "beam", stone: "goldStone" }, walls: [["framed", colors(0xe9c27a, 0xd98f6c, 0xf0ead9, 0x9db7c0)], ["framed", colors(0xf0ead9, 0xe3a86f, 0xb9c49a)], ["plaster", PASTEL]], roofs: [...BROWN, one(0xa4543a)], steep: 0.62, highestRoofM: 7, shutters: "some", church: { ...USUAL.church, towerColor: one(0xc58f74) } }],
  southWestFrance: ["france", { city: OWN_WALLS, photos: { roof: "barrel", wood: "board", stone: "goldStone" }, walls: [["stone", colors(0xd2bd92, 0xc8b184, 0xbfae8a)], ["plaster", colors(0xe9d8b6, 0xe2cba2, 0xeee3cc)], ["stone", STONE]], roofs: colors(0xb97a55, 0xa96a48, 0xc08860), steep: 0.2, highestRoofM: 3, windowsInRoof: "none", chimneys: "one", church: bells(one(0xc8b184)) }],
  basque: ["northSpain", { photos: { roof: "barrel", wood: "beam", stone: "greyStone" }, walls: [["framed", WHITES], ["plaster", WHITES], ["framed", WHITES]], roofs: RED, steep: 0.26, overM: 0.9 }],
  pyrenees: ["france", { city: OWN_WALLS, photos: { roof: "slate", wood: "board", stone: "greyStone" }, walls: [["stone", GREY_STONE], ["plaster", WHITES], ["plaster", PASTEL]], roofs: GREY, steep: 0.5, highestRoofM: 6, windowsInRoof: "dormers" }],
  northGermany: ["germany", { photos: { roof: "pantile", wood: "beam", stone: "greyStone" }, walls: [["brick", DARK_BRICK], ["brick", BRICK], ["plaster", WHITES], ["brick", DARK_BRICK]], roofs: [...RED, ...GREY], church: { wall: ["brick", DARK_BRICK[1]!], tower: "spire", towerColor: DARK_BRICK[1]!, towerMade: "brick" } }],
  netherlands: ["flanders", { walls: [["brick", DARK_BRICK], ["brick", BRICK], ["brick", DARK_BRICK]], roofs: [...RED, ...BROWN, ...GREY], steep: 0.58, highestRoofM: 6.5, gable: "plain" }],
  // White cottages, and rows of houses in bright colours.
  ireland: ["scotland", { walls: [["plaster", WHITES], ["plaster", colors(0xe8c35a, 0x6fa3b5, 0xc9605a, 0x8fb07a, 0xe39a63, 0xb9a3c9)], ["plaster", WHITES], ["stone", GREY_STONE]], isBright: true }],
  denmark: ["nordic", { photos: { roof: "pantile", wood: "board", stone: "greyStone" }, walls: [["brick", colors(0xc7a468, 0xb98f58)], ["brick", BRICK], ["plaster", colors(0xf4f1ea, 0xe5b75f)]], roofs: RED, roofMade: TILES, steep: 0.5 }],
  iceland: ["nordic", { photos: { roof: "iron", wood: "iron", stone: "greyStone" }, walls: [["wood", colors(0xf0eee6, 0xd8dadb, 0x8fa9b5)], ["plaster", WHITES], ["wood", colors(0xe9dfc2, 0x9a3a2c)]], roofs: colors(0x9a3a2c, 0x4f6f8a, 0x5d6b62, 0x6d7478), roofMade: METAL }],
  andalusia: ["spain", { walls: [["plaster", colors(0xf8f7f3, 0xf4f1ea)], ["plaster", colors(0xf8f7f3, 0xf6efdf)]], flat: 0.35 }],
  // Tiles and plaster in soft colours, below red roofs.
  portugal: ["spain", { roofs: RED, flat: 0.05, city: { front: "iron", walls: [["plaster", colors(0xf0d58c, 0xe9b7a0, 0xf3efe4, 0xb9d0d8, 0xe6c9a0, 0xcbd9c2)], ["plaster", colors(0xf3efe4, 0x9fbccb, 0xefe2c0)]], isFlat: false } }],
};

export function styleOf(houses: Houses): HouseStyle {
  const [region, local] = houses in LOCAL ? LOCAL[houses as keyof typeof LOCAL] : [houses as Region, {}];
  return { ...USUAL, ...OWN[region], ...local };
}
