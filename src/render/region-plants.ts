// SPDX-License-Identifier: AGPL-3.0-or-later
import type { FlowerKind } from "../world/generate.ts";
import type { Region } from "../world/region.ts";

/** What a flower looks like: a round one, a large one with separate petals, or a spike such as lavender. */
export interface Flower {
  form: "round" | "large" | "spike";
  petal: number;
  heart: number;
}

const flower = (form: Flower["form"], petal: number, heart: number): Flower => ({ form, petal, heart });
const [POPPY, DAISY, BUTTERCUP, BELLFLOWER] = [flower("round", 0xd8392b, 0x2a1a1a), flower("round", 0xf6f4ea, 0xf0b92c), flower("round", 0xf7d02c, 0xd99a10), flower("round", 0x7d6cc9, 0xd9d2f2)];
const [LAVENDER, HEATHER, LUPIN, FIREWEED, GOLDENROD, PAINTBRUSH] = [flower("spike", 0x8a73c9, 0x6a56a8), flower("spike", 0xb06aa0, 0x7e4a6e), flower("spike", 0x6f56bd, 0xd9a6d6), flower("spike", 0xcf4a94, 0x9a3068), flower("spike", 0xe8bb2a, 0xb98a18), flower("spike", 0xdc4a22, 0xf0852c)];
const [GENTIAN, THISTLE, COSMOS, ORCHID, ASTER, EVERLASTING, GAZANIA, MARIGOLD] = [flower("round", 0x2a49c0, 0xe8ecff), flower("round", 0x9a5fb4, 0x5f7a4a), flower("large", 0xe79cc8, 0xf0b92c), flower("large", 0xb95ab4, 0xf7e9f4), flower("round", 0x8f74d2, 0xf0c23a), flower("round", 0xf5dc5a, 0xb8741a), flower("large", 0xf28c22, 0x3a2416), flower("round", 0xf2a51e, 0xb8641a)];
const [HIBISCUS, PLUMERIA, PROTEA] = [flower("large", 0xe2322f, 0xf4c531), flower("large", 0xfaf5e8, 0xf5c62e), flower("large", 0xe68c96, 0xf5e6da)];

/** The world has four kinds of flowers, each in its own patches. Which ones they are is up to the region, in this order. */
const ORDER: readonly FlowerKind[] = ["poppy", "daisy", "buttercup", "bellflower"];
type Four = readonly [Flower, Flower, Flower, Flower];
const USUAL: Four = [POPPY, DAISY, BUTTERCUP, BELLFLOWER];
const SOUTHERN: Four = [POPPY, DAISY, LAVENDER, BELLFLOWER];
const FLOWERS: Partial<Record<Region, Four>> = {
  alps: [HEATHER, DAISY, BUTTERCUP, GENTIAN], provence: [POPPY, LAVENDER, BUTTERCUP, LAVENDER], italy: SOUTHERN, southItaly: SOUTHERN, spain: SOUTHERN, islands: SOUTHERN, northSpain: [POPPY, DAISY, HEATHER, BELLFLOWER],
  scotland: [HEATHER, DAISY, BUTTERCUP, THISTLE], nordic: [FIREWEED, DAISY, BUTTERCUP, BELLFLOWER], japan: [COSMOS, DAISY, COSMOS, BELLFLOWER], andes: [ORCHID, DAISY, MARIGOLD, LUPIN],
  cape: [PROTEA, EVERLASTING, GAZANIA, DAISY], australia: [EVERLASTING, DAISY, MARIGOLD, BELLFLOWER], hawaii: [HIBISCUS, PLUMERIA, PLUMERIA, ORCHID], florida: [HIBISCUS, DAISY, PLUMERIA, ORCHID],
  newEngland: [LUPIN, DAISY, GOLDENROD, ASTER], rockies: [PAINTBRUSH, DAISY, BUTTERCUP, LUPIN], adobe: [PAINTBRUSH, MARIGOLD, MARIGOLD, LUPIN],
};

export const flowersOf = (region: Region): Record<FlowerKind, Flower> => Object.fromEntries((FLOWERS[region] ?? USUAL).map((each, i) => [ORDER[i]!, each])) as Record<FlowerKind, Flower>;

/** Every third bush is a special one: it blooms in this colour, or is an agave. Without one, all are the same. */
export type SpecialBush = number | "agave" | undefined;
const BUSHES: Partial<Record<Region, SpecialBush>> = {
  hawaii: 0xe0302e, florida: 0xe0508c, andes: 0xd93a7c, provence: 0x8a73c9, italy: 0xea93ae, southItaly: 0xea93ae, spain: 0xea93ae, islands: "agave", adobe: "agave",
  scotland: 0xf2c61c, northSpain: 0xf2c61c, england: 0xf5f1e6, alps: 0xd1436a, japan: 0xdc5490, cape: 0xe68c96, australia: 0xf4ca34, newEngland: 0x93a9e0,
};
export const specialBushOf = (region: Region): SpecialBush => BUSHES[region];
