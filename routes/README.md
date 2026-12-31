# Routes that come with the game

Made by `tools/make-routes.ts` and, for the French Grand Tour 2026, `tools/make-tour.ts`, from open maps, not from anyone's recorded ride or GPX file. The stages follow the villages, passes and published distances of the race as it was ridden; the roads between them are worked out, so they can differ a little from the real course.

- Roads: © OpenStreetMap contributors, <https://www.openstreetmap.org/copyright>
- Heights: Terrain Tiles, <https://registry.opendata.aws/terrain-tiles>. All sources are in [src/ui/credits.ts](../src/ui/credits.ts).
- `rhine/`: made by `tools/make-rhine.ts`. Contains information from EuroVelo GPX tracks downloaded from www.EuroVelo.com on 27 December 2026, which is made available here under the Open Database License (ODbL). One bank was chosen where there are two, and the heights are from Terrain Tiles.
- `atlantic/`: made by `tools/make-atlantic.ts`. Contains information from EuroVelo GPX tracks downloaded from www.EuroVelo.com on 31 December 2026, which is made available here under the Open Database License (ODbL). 30 stages were chosen. Bridges and tunnels are from OpenFreeMap (© OpenMapTiles, data © OpenStreetMap contributors), and the heights are from Terrain Tiles.

In these files, `steps` are the ways from each point of the road to the next, in decimetres: to the east, to the north and up, one after the other. The first starts at `location`.

Unlike the code, the `.json` files in this folder are available under the Open Database License (ODbL) 1.0: <https://opendatacommons.org/licenses/odbl/1-0/>. Anyone may use and change them, with the same credits and under the same licence.
