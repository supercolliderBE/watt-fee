// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Bell } from "../core/ride/ride-sounds.ts";
import type { Region } from "./region.ts";

/** Ordinary things that show which country this is. */
export type SightKind =
  | "phoneBox" | "redPostBox" | "greenPostBox" | "yellowPostBox" | "woodenCross" | "stoneCross" | "shrine" | "vending" | "torii" | "windmill" | "whiteMill"
  | "fountain" | "maypole" | "mailboxes" | "windPump" | "cairn" | "stoneHut" | "fruitStand" | "hydrant" | "highlandCows";

/** `clearM` is how far it reaches from its middle, and `awayM` how far that is from the middle of the road. */
export const SIGHT_SIZES: Record<SightKind, { clearM: number; awayM: number }> = {
  phoneBox: { clearM: 0.7, awayM: 6.2 }, redPostBox: { clearM: 0.4, awayM: 5.9 }, greenPostBox: { clearM: 0.4, awayM: 5.9 }, yellowPostBox: { clearM: 0.5, awayM: 5.9 },
  woodenCross: { clearM: 1, awayM: 9.5 }, stoneCross: { clearM: 1.2, awayM: 9.5 }, shrine: { clearM: 1.3, awayM: 9.8 }, vending: { clearM: 1.7, awayM: 7 }, torii: { clearM: 3.2, awayM: 15 },
  windmill: { clearM: 8, awayM: 34 }, whiteMill: { clearM: 6.5, awayM: 30 }, fountain: { clearM: 1.7, awayM: 8 }, maypole: { clearM: 1, awayM: 8.5 }, mailboxes: { clearM: 1.2, awayM: 6.3 },
  windPump: { clearM: 3, awayM: 20 }, cairn: { clearM: 1.2, awayM: 9.8 }, stoneHut: { clearM: 3.2, awayM: 17 }, fruitStand: { clearM: 2, awayM: 9 }, hydrant: { clearM: 0.4, awayM: 5.8 }, highlandCows: { clearM: 4, awayM: 14 },
};

interface Sights { village: readonly SightKind[]; open: readonly SightKind[] }

const NONE: Sights = { village: [], open: [] };
const BY_REGION: Partial<Record<Region, Sights>> = {
  alps: { village: ["fountain", "maypole"], open: ["woodenCross"] },
  flanders: { village: [], open: ["shrine", "windmill"] },
  ardennes: { village: ["fountain"], open: ["stoneCross"] },
  germany: { village: ["yellowPostBox", "fountain"], open: ["woodenCross"] },
  france: { village: ["yellowPostBox", "fountain"], open: ["stoneCross"] },
  provence: { village: ["fountain", "yellowPostBox"], open: ["stoneHut", "stoneCross"] },
  italy: { village: ["fountain", "shrine"], open: ["shrine"] },
  southItaly: { village: ["shrine", "fountain"], open: ["shrine"] },
  spain: { village: ["fountain", "yellowPostBox"], open: ["whiteMill", "stoneCross"] },
  northSpain: { village: ["fountain", "yellowPostBox"], open: ["stoneCross"] },
  islands: { village: ["fountain", "yellowPostBox"], open: ["shrine", "whiteMill"] },
  nordic: { village: ["mailboxes"], open: ["mailboxes", "cairn"] },
  japan: { village: ["vending"], open: ["torii", "vending"] },
  andes: { village: ["fruitStand", "shrine"], open: ["shrine", "fruitStand"] },
  cape: { village: [], open: ["windPump"] },
  australia: { village: ["mailboxes"], open: ["windPump", "mailboxes"] },
  hawaii: { village: ["hydrant", "fruitStand"], open: ["fruitStand", "mailboxes"] },
  florida: { village: ["hydrant", "mailboxes"], open: ["mailboxes"] },
  newEngland: { village: ["hydrant", "mailboxes"], open: ["mailboxes"] },
  rockies: { village: ["hydrant", "mailboxes"], open: ["mailboxes", "windPump"] },
  adobe: { village: ["hydrant", "mailboxes"], open: ["windPump", "mailboxes"] },
  arctic: { village: [], open: ["cairn"] },
};
const SCOTLAND: Sights = { village: ["phoneBox", "redPostBox"], open: ["highlandCows", "phoneBox", "highlandCows", "cairn"] };
/** Where a country has others than its region. */
const BY_COUNTRY: Record<string, Sights> = {
  "United Kingdom": { village: ["phoneBox", "redPostBox"], open: ["phoneBox", "cairn"] },
  Ireland: { village: ["greenPostBox"], open: ["stoneCross", "cairn"] },
  Netherlands: { village: [], open: ["windmill"] },
  France: { village: ["yellowPostBox", "fountain"], open: ["stoneCross"] },
  Portugal: { village: ["fountain", "redPostBox"], open: ["whiteMill", "stoneCross"] },
};

export function sightsOf(country: string | undefined, region: Region): Sights {
  if (country === "United Kingdom" && region === "scotland") return SCOTLAND;
  return (region === "provence" ? undefined : BY_COUNTRY[country ?? ""]) ?? BY_REGION[region] ?? NONE;
}

// What there is to hear.

/** Where churches ring. Elsewhere the map does not say whether a place to pray has bells. */
const BELLS = new Set([
  "France", "Italy", "Austria", "Belgium", "Switzerland", "Germany", "Spain", "United Kingdom", "Ireland", "Norway", "Slovenia", "Netherlands", "Luxembourg", "Portugal", "Liechtenstein", "Andorra",
  "Czechia", "Poland", "Hungary", "Slovakia", "Sweden", "Finland", "Denmark", "Iceland", "Croatia", "Greece", "Malta", "Monaco", "San Marino", "United States", "Canada", "Colombia", "Ecuador", "Peru", "Bolivia",
  "Venezuela", "Mexico", "Guatemala", "Costa Rica", "Chile", "Argentina", "Brazil", "South Africa", "Australia", "New Zealand", "Japan",
]);
/** How high a bell sounds, or 0 if there is none. Those of temples in Japan are large and deep. */
export const bellOf = (country: string | undefined): Bell | undefined => (!BELLS.has(country ?? "") ? undefined : country === "Japan" ? "temple" : "church");

const CICADAS: readonly Region[] = ["provence", "italy", "southItaly", "spain", "islands", "japan", "australia", "florida"];
const NO_CRICKETS: readonly Region[] = ["arctic", "antarctic", "nordic", "scotland"];
export const hasCicadas = (region: Region): boolean => CICADAS.includes(region);
export const hasCrickets = (region: Region): boolean => !NO_CRICKETS.includes(region);
export const hasCowbells = (region: Region): boolean => region === "alps";
