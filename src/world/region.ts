// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Climate } from "./climate.ts";

/** Places where houses are built in the same way. */
export type Region =
  | "alps" | "flanders" | "ardennes" | "germany" | "france" | "provence" | "italy" | "southItaly" | "spain" | "northSpain" | "islands"
  | "england" | "scotland" | "nordic" | "japan" | "andes" | "cape" | "australia" | "hawaii" | "florida" | "newEngland" | "rockies" | "adobe" | "arctic" | "antarctic" | "elsewhere";

const ALPS = { south: 44.3, north: 47.9, west: 5.6, east: 16 };

/** Which region a place is in. Without a known country, its climate decides. */
export function regionAt(country: string | undefined, latitude: number, longitude: number, climate: Climate): Region {
  const isAlpine = latitude > ALPS.south && latitude < ALPS.north && longitude > ALPS.west && longitude < ALPS.east;
  if (climate === "antarctic" || (climate === "arctic" && country !== "Norway")) return climate; // the North Cape has Norwegian houses
  switch (country) {
    case "Switzerland": case "Austria": case "Slovenia": case "Liechtenstein": return "alps";
    case "France": return isAlpine ? "alps" : climate === "mediterranean" ? "provence" : latitude > 49.6 ? "flanders" : "france";
    case "Italy": return latitude > 45.6 ? "alps" : latitude < 41.6 ? "southItaly" : "italy";
    // The Alps begin at the southern edge of Germany; the Black Forest is further west.
    case "Germany": return isAlpine && longitude > 9.5 ? "alps" : "germany";
    case "Czechia": case "Poland": case "Hungary": case "Slovakia": return "germany";
    case "Belgium": return latitude < 50.65 && longitude > 4 ? "ardennes" : "flanders";
    case "Luxembourg": return "ardennes";
    case "Netherlands": return "flanders";
    case "Spain": case "Portugal": case "Andorra": return longitude < -12 || (longitude > 1 && latitude < 40.2) ? "islands" : climate === "temperate" ? "northSpain" : "spain";
    case "United Kingdom": return latitude > 55 ? "scotland" : "england";
    case "Ireland": case "Isle of Man": return "scotland";
    case "Norway": case "Sweden": case "Finland": case "Denmark": case "Iceland": case "Faroe Islands": return "nordic";
    case "Japan": return "japan";
    case "Colombia": case "Ecuador": case "Peru": case "Bolivia": case "Venezuela": case "Mexico": case "Guatemala": case "Costa Rica": return "andes";
    case "South Africa": return "cape";
    case "Australia": case "New Zealand": return "australia";
    case "United States": return climate === "tropical" ? (longitude > -100 ? "florida" : "hawaii") : climate === "dry" ? (latitude < 37 ? "adobe" : "rockies") : longitude < -100 && climate === "temperate" ? "rockies" : "newEngland";
    case "Canada": return longitude < -110 ? "rockies" : "newEngland";
    default: return climate === "dry" ? "adobe" : climate === "tropical" ? "hawaii" : climate === "mediterranean" ? "italy" : "elsewhere";
  }
}
