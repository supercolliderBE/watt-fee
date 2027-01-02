// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Flat } from "./shapes.ts";

/** Real buildings that people know a place by. `src/render/landmarks.ts` has a model of each. */
export type LandmarkKind =
  | "sagradaFamilia" | "gloriesTower" | "columbus" | "palauNacional" | "venetianTower" | "eiffel" | "arcDeTriomphe" | "sacreCoeur" | "obelisk" | "moulinRouge"
  | "cologne" | "greatStMartin" | "speyer" | "worms" | "mainz" | "baselMinster" | "rheinturm" | "euromast" | "erasmusBridge" | "hohenzollernBridge" | "kinderdijkMill"
  | "rheinstein" | "reichenstein" | "sooneck" | "stahleck" | "schonburg" | "gutenfels" | "rheinfels" | "katz" | "maus" | "marksburg" | "stolzenfels" | "ehrenfels" | "laufen" | "foix"
  | "pfalz" | "mouseTower" | "deutschesEck" | "munot" | "belem" | "discoveries" | "jeronimos" | "bridge25April" | "cristoRei" | "clerigos" | "laRochelle" | "northCapeGlobe" | "bryggen"
  | "ventoux" | "picDuMidi" | "lourdes" | "muurChapel" | "covadonga" | "amalfiCathedral" | "positanoChurch" | "brocken" | "feldberg";

interface Entry {
  kind: LandmarkKind;
  latitude: number;
  longitude: number;
  /** Where its front looks, in degrees: 0 is north, and 90 east. Without it, to the road. */
  faces?: number;
  /** No other building and no tree stands this close to its middle. 0 for a bridge, which goes over what is there. */
  clearM: number;
  /** It is there for roads that come this close. */
  seenM: number;
}

// Places are from OpenStreetMap.
const at = (kind: LandmarkKind, latitude: number, longitude: number, clearM: number, seenM: number, faces?: number): Entry => ({ kind, latitude, longitude, clearM, seenM, ...(faces !== undefined && { faces }) });
const MILLS: readonly (readonly [number, number])[] = [
  [51.88339, 4.63998], [51.88469, 4.63933], [51.88242, 4.64144], [51.87986, 4.64107], [51.87953, 4.64684], [51.8806, 4.64566], [51.88017, 4.64343], [51.88118, 4.64194],
  [51.88192, 4.6445], [51.87911, 4.64919], [51.87864, 4.65164], [51.87814, 4.65398], [51.87763, 4.65629],
];
const LANDMARKS: readonly Entry[] = [
  // Barcelona
  at("sagradaFamilia", 41.40359, 2.17435, 52, 4000, 135),
  at("gloriesTower", 41.40351, 2.1895, 24, 4000),
  at("columbus", 41.3758, 2.17777, 16, 2500, 135),
  at("palauNacional", 41.36836, 2.15375, 78, 3000, 333),
  at("venetianTower", 41.3741, 2.14997, 7, 2000, 333),
  at("venetianTower", 41.37427, 2.14949, 7, 2000, 333),
  // Paris
  at("eiffel", 48.85826, 2.2945, 75, 9000, 134),
  at("arcDeTriomphe", 48.87378, 2.29504, 32, 4000, 115),
  at("sacreCoeur", 48.8868, 2.34301, 50, 6000, 175),
  at("obelisk", 48.86548, 2.32113, 8, 2500, 116),
  at("moulinRouge", 48.88411, 2.33236, 15, 900),
  // Along the Rhine
  at("laufen", 47.67678, 8.61501, 30, 2000),
  at("munot", 47.69692, 8.63988, 32, 2000),
  at("baselMinster", 47.55644, 7.59226, 40, 2500, 233),
  at("speyer", 49.31724, 8.44258, 68, 4000, 274),
  at("worms", 49.63008, 8.35983, 58, 3000, 305),
  at("mainz", 49.99888, 8.2739, 62, 3000, 260),
  at("mouseTower", 49.97206, 7.88041, 12, 2500),
  at("ehrenfels", 49.97552, 7.88013, 22, 2500),
  at("rheinstein", 49.99355, 7.85844, 30, 2000),
  at("reichenstein", 50.00546, 7.85335, 32, 2000),
  at("sooneck", 50.01943, 7.8249, 28, 2000),
  at("stahleck", 50.05839, 7.76583, 32, 2500),
  at("pfalz", 50.08312, 7.76553, 30, 2500, 138),
  at("gutenfels", 50.08779, 7.76558, 28, 2500),
  at("schonburg", 50.10118, 7.73225, 38, 2500),
  at("katz", 50.15211, 7.72415, 28, 2500),
  at("rheinfels", 50.15424, 7.70464, 42, 2500),
  at("maus", 50.17186, 7.69611, 26, 2500),
  at("marksburg", 50.27199, 7.6489, 36, 3000),
  at("stolzenfels", 50.30324, 7.59208, 40, 2500),
  at("deutschesEck", 50.3641, 7.6056, 22, 2500, 40),
  at("cologne", 50.94131, 6.95806, 78, 9000, 267),
  at("greatStMartin", 50.93855, 6.96177, 32, 4000, 266),
  at("hohenzollernBridge", 50.94144, 6.96572, 0, 4000, 180),
  at("rheinturm", 51.21796, 6.76167, 22, 6000),
  ...MILLS.map(([latitude, longitude]) => at("kinderdijkMill", latitude, longitude, 9, 2500)),
  at("erasmusBridge", 51.90958, 4.48615, 0, 4000, 220),
  at("euromast", 51.90539, 4.4666, 14, 5000),
  // Along the Atlantic
  at("northCapeGlobe", 71.17101, 25.78307, 8, 1500),
  at("bryggen", 60.39743, 5.32354, 48, 1500, 226),
  at("laRochelle", 46.15576, -1.15364, 46, 2500, 180),
  at("clerigos", 41.14573, -8.61445, 40, 3000, 250),
  at("bridge25April", 38.69088, -9.17728, 0, 9000, 81),
  at("cristoRei", 38.6786, -9.17134, 20, 9000, 5),
  at("jeronimos", 38.69775, -9.20672, 95, 3000, 162),
  at("discoveries", 38.69362, -9.2057, 24, 2500, 166),
  at("belem", 38.69163, -9.2159, 26, 2500, 189),
  // Famous climbs and coasts
  at("ventoux", 44.17376, 5.27778, 18, 12000),
  at("picDuMidi", 42.93648, 0.14217, 75, 12000),
  at("lourdes", 43.09741, -0.05831, 40, 2500, 81),
  at("foix", 42.96573, 1.60466, 36, 3000),
  at("muurChapel", 50.77239, 3.89027, 11, 1500),
  at("covadonga", 43.30885, -5.05351, 26, 3000, 280),
  at("amalfiCathedral", 40.6345, 14.60357, 34, 2000, 260),
  at("positanoChurch", 40.62833, 14.48703, 24, 2500),
  at("brocken", 51.79999, 10.6149, 30, 12000),
  at("feldberg", 50.23204, 8.45806, 14, 8000),
];

const SMALL_M = 30; // these can move a little: our roads are wider than some real ones
const ROAD_M = 4.5;
const MOVES_M = 90;

/** The place closest to the real one that is this far from all of the road. */
function freePlace(real: Flat, nearest: (place: Flat, reachM: number) => Flat | undefined, clearM: number): Flat {
  for (let awayM = 0; awayM <= MOVES_M; awayM += 2) for (let k = 0; k < 16; k++) {
    const place = { east: real.east + awayM * Math.sin((k * Math.PI) / 8), north: real.north + awayM * Math.cos((k * Math.PI) / 8) };
    if (!nearest(place, clearM)) return place;
  }
  return real;
}

export interface Landmark extends Flat {
  kind: LandmarkKind;
  height: number;
  /** As the front of a model looks along z. */
  turn: number;
  clearM: number;
}

/** Bridges, and how far they reach from their middle. */
export const BRIDGES: Partial<Record<LandmarkKind, number>> = { bridge25April: 1290, erasmusBridge: 280, hohenzollernBridge: 205 };
const BRIDGE_HALF_M = 25;

/** Whether a bridge of the map is the one that a landmark draws already. */
export function isLandmarkBridge(line: readonly Flat[], landmarks: readonly Landmark[]): boolean {
  return landmarks.some(({ kind, east, north, turn }) => {
    const halfM = BRIDGES[kind];
    if (!halfM) return false;
    const places = line.map((place) => {
      const [x, y] = [place.east - east, place.north - north];
      return { along: Math.abs(x * Math.cos(turn) + y * Math.sin(turn)), beside: Math.abs(y * Math.cos(turn) - x * Math.sin(turn)) };
    });
    return places.filter(({ beside }) => beside < BRIDGE_HALF_M).length >= places.length * 0.8 && places.some(({ along }) => along < halfM);
  });
}

/** What can be seen from a road. `nearest` gives the nearest place of the road, if there is one within a distance. */
export function landmarksNear(
  placeOf: (latitude: number, longitude: number) => Flat, nearest: (place: Flat, reachM: number) => Flat | undefined, heightAt: (place: Flat, awayM: number) => number,
): Landmark[] {
  return LANDMARKS.flatMap(({ kind, latitude, longitude, faces, clearM, seenM }) => {
    const real = placeOf(latitude, longitude);
    const road = Math.hypot(real.east, real.north) < 1e6 ? nearest(real, seenM) : undefined;
    if (!road) return [];
    const place = clearM > 0 && clearM <= SMALL_M ? freePlace(real, nearest, clearM + ROAD_M) : real;
    const turn = faces === undefined ? Math.atan2(road.east - place.east, place.north - road.north) : Math.PI - (faces * Math.PI) / 180;
    return [{ kind, ...place, turn, clearM, height: heightAt(place, Math.hypot(road.east - place.east, road.north - place.north)) }];
  });
}
