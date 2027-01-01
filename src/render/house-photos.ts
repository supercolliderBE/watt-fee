// SPDX-License-Identifier: AGPL-3.0-or-later
import { type IUniform, NoColorSpace, RepeatWrapping, type Texture, TextureLoader } from "three";
import { styleOf } from "./house-style.ts";
import type { Region } from "../world/region.ts";

// Photographed roofs and walls. Each is grey on average, and is multiplied with the colour of a house. Its height is in the
// clear part. tools/close-up.py makes them. A ride only gets those of its own region.

/** Where the picture is, how wide that is on a house, and how deep it goes, both in metres. */
const PHOTOS = {
  // Roofs.
  barrel: [new URL("./houses/barrel.webp", import.meta.url).href, 2.5, 0.05],
  pantile: [new URL("./houses/pantile.webp", import.meta.url).href, 3.2, 0.045],
  flatTile: [new URL("./houses/flat-tile.webp", import.meta.url).href, 2.6, 0.02],
  slate: [new URL("./houses/slate.webp", import.meta.url).href, 3.4, 0.012],
  shingle: [new URL("./houses/shingle.webp", import.meta.url).href, 3, 0.02],
  greyTile: [new URL("./houses/grey-tile.webp", import.meta.url).href, 3, 0.045],
  thatch: [new URL("./houses/thatch.webp", import.meta.url).href, 1.2, 0.03],
  iron: [new URL("./houses/iron.webp", import.meta.url).href, 1.12, 0.03],
  // Walls.
  brick: [new URL("./houses/brick.webp", import.meta.url).href, 1.4, 0.008],
  plaster: [new URL("./houses/plaster.webp", import.meta.url).href, 2, 0.004],
  thinStone: [new URL("./houses/thin-stone.webp", import.meta.url).href, 1.9, 0.03],
  goldStone: [new URL("./houses/gold-stone.webp", import.meta.url).href, 2.2, 0.025],
  greyStone: [new URL("./houses/grey-stone.webp", import.meta.url).href, 2.1, 0.03],
  board: [new URL("./houses/board.webp", import.meta.url).href, 1.3, 0.015],
  beam: [new URL("./houses/beam.webp", import.meta.url).href, 2, 0.012],
  darkBoard: [new URL("./houses/dark-board.webp", import.meta.url).href, 1.82, 0.015],
  log: [new URL("./houses/log.webp", import.meta.url).href, 1.6, 0.05],
} as const satisfies Record<string, readonly [string, number, number]>;

export type HousePhoto = keyof typeof PHOTOS;
const PARTS = ["roof", "plaster", "brick", "wood", "stone"] as const;

export interface HousePhotos {
  uniforms: Record<string, IUniform<Texture>>;
  /** For the graphics card: a function for each part, such as `roofAt(place)`, with the colour (1 on average) and the height in metres. `HAS_TRIM`: painted boards also go around the windows. */
  code: string;
}

export async function loadHousePhotos(region: Region, anisotropy: number): Promise<HousePhotos> {
  const chosen = { plaster: "plaster", brick: "brick", ...styleOf(region).photos } as const;
  const loader = new TextureLoader();
  const uniforms = Object.fromEntries(await Promise.all(PARTS.map(async (part) => {
    const picture = await loader.loadAsync(PHOTOS[chosen[part]][0]);
    picture.wrapS = picture.wrapT = RepeatWrapping;
    picture.anisotropy = anisotropy;
    picture.colorSpace = NoColorSpace;
    return [`${part}Picture`, { value: picture }] as const;
  })));
  const code = PARTS.map((part) => {
    const [, wideM, deepM] = PHOTOS[chosen[part]];
    return `uniform sampler2D ${part}Picture;
vec4 ${part}At(vec2 p) {
  vec4 seen = texture2D(${part}Picture, p / ${wideM.toFixed(2)});
  return vec4(pow(seen.rgb * 2.0, vec3(1.8)), (seen.a * 2.0 - 1.0) * ${deepM.toFixed(3)});
}`;
  }).join("\n");
  return { uniforms, code: `const bool HAS_TRIM = ${chosen.wood === "board"};\n${code}` };
}
