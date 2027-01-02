// SPDX-License-Identifier: AGPL-3.0-or-later

// What a surface is made of. The material in roadside.ts draws it.
export const [PLAIN, TILES, PLANKS, PLASTER, STONES] = [0, 1, 2, 3, 4];
/** A pavement: metres along it, and beside the middle of the road. */
export const SLABS = 18;
/** The same with small stones. */
export const SETTS = 19;
/** Long blocks of stone: metres along them, and up. */
export const KERB = 19.2;
/** Lines on a road: metres along it, and beside its middle. */
export const PAINTED = 20;
/** Walls of real buildings: these with windows, and 5 more without. */
export const WALLS = { plaster: 5, brick: 6, wood: 7, stone: 8, framed: 9 };
export const NO_WINDOWS = 5;
export const GRAVEL = 15;
/** For roofs: sheets of metal with ribs, and thatch. */
export const METAL = 16;
export const SHAGGY = 17;
/** Added to the number of a house, which the material gives its windows by: 20 columns each. */
export const [NO_SHUTTERS, BRIGHT_FRAMES] = [50, 100];
/** The same for streets in a city, which all have shops: with the windows of elsewhere, tall ones with an iron rail, those of Paris, wide Dutch ones, and towers of glass. */
export const CITY_FRONTS = { usual: 150, iron: 200, paris: 250, dutch: 300, glass: 350 };
export const COLUMN_M = 3; // about, between two windows
export const FLOOR_M = 2.8;
