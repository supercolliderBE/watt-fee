// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, test } from "vitest";
import { readGpx } from "../src/adapters/files/gpx.ts";
import { Ride } from "../src/core/ride/ride.ts";
import { Elevation } from "../src/core/route/elevation.ts";
import { FIRST_ROUTE } from "./first-route.ts";
import { packRoute, unpackRoute } from "../src/core/route/packed.ts";
import { isRoute, Road } from "../src/core/route/route.ts";
import { routeFromTrack, type TrackPoint } from "../src/core/route/track.ts";

const DEGREE_M = 111_195;
/** Pretend GPS places around a made-up spot, from metres. */
const track = (places: [east: number, north: number, height?: number][]): TrackPoint[] => places.map(([east, north, heightM]) => ({
  latitude: 10 + north / DEGREE_M, longitude: 20 + east / (DEGREE_M * Math.cos(10 * Math.PI / 180)), ...(heightM !== undefined && { heightM }),
}));
const make = (places: Parameters<typeof track>[0]) => routeFromTrack(track(places), "Test", "id", 1);
const roadOf = ({ route }: ReturnType<typeof make>) => new Road(route.segments[0]!.points, route.segments[0]!.isLoop);
let state = 1;
const noise = (size: number) => ((state = (state * 16807) % 2147483647) / 2147483647 - 0.5) * 2 * size;

describe("reading a GPX file", () => {
  const gpx = `<?xml version="1.0"?><gpx xmlns:x="y" creator="Watch 98765"><metadata><time>2026-05-01T07:00:00Z</time></metadata>
    <trk><name>Hill &amp; dale</name><trkseg>
      <trkpt lat="10.0" lon="20.0"><ele>12.5</ele><time>2026-05-01T07:00:00Z</time><extensions><power>250</power><x:hr>151</x:hr></extensions></trkpt>
      <trkpt lon="20.001" lat="10.0"><time>2026-05-01T07:00:09Z</time></trkpt>
      <trkpt lat="abc" lon="20.0"/><trkpt lat="10.1" lon="20.1" /></trkseg></trk></gpx>`;

  test("takes places, heights and the name, and nothing else", () => {
    expect(readGpx(gpx)).toEqual({
      name: "Hill & dale",
      points: [{ latitude: 10, longitude: 20, heightM: 12.5 }, { latitude: 10, longitude: 20.001 }, { latitude: 10.1, longitude: 20.1 }],
    });
  });

  test("a planned route works too, and another kind of file is refused with advice", () => {
    expect(readGpx('<gpx><rte><rtept lat="1" lon="2"></rtept></rte></gpx>').points).toEqual([{ latitude: 1, longitude: 2 }]);
    expect(() => readGpx("hello")).toThrow("Export GPX");
  });
});

describe("a route from a ride", () => {
  const straight = Array.from({ length: 301 }, (_, i): [number, number, number] => [i * 10, 0, 50 + i * 0.5]);

  test("keeps length, direction, climbing and location, and holds no other data", () => {
    const made = make(straight);
    const road = roadOf(made);
    expect(isRoute(made.route)).toBe(true);
    expect(road.isLoop).toBe(false);
    expect(Math.abs(road.lengthM - 3000)).toBeLessThan(15);
    expect(road.at(1500).gradientPercent).toBeCloseTo(5, 0);
    expect(made.route.segments[0]!.points[0]!.slice(0, 2)).toEqual([0, 0]);
    expect(Object.keys(made.route).sort()).toEqual(["format", "generatorVersion", "id", "location", "name", "seed", "segments", "setting", "version"]);
    expect(new Elevation(road).climbPerLapM).toBeGreaterThan(140);
    expect(new Elevation(road).climbs).toHaveLength(1); // also when the finish is at the top
  });

  test("noise of the GPS makes no steep ramps, and a false place far away is left out", () => {
    const noisy = straight.map(([e, n, h]): [number, number, number] => [e + noise(2), n + noise(2), h + noise(2)]);
    noisy[100] = [1000, 900, 50];
    const road = roadOf(make(noisy));
    expect(Math.abs(road.lengthM - 3000)).toBeLessThan(60);
    for (const { gradientPercent } of road.samples) expect(Math.abs(gradientPercent - 5)).toBeLessThan(4);
  });

  test("without heights it is flat, and says so", () => {
    const made = make(straight.map(([e, n]) => [e, n]));
    expect(made.hasHeights).toBe(false);
    expect(roadOf(made).samples.every(({ height }) => height === 0)).toBe(true);
  });

  test("a ride that ends where it began is a loop, with one height there", () => {
    const circle = Array.from({ length: 400 }, (_, i): [number, number, number] => {
      const angle = (i / 400) * 2 * Math.PI;
      return [500 * Math.sin(angle), 500 - 500 * Math.cos(angle), 20 + i * 0.05];
    });
    const road = roadOf(make(circle));
    expect(road.isLoop).toBe(true);
    expect(Math.abs(road.lengthM - 1000 * Math.PI)).toBeLessThan(40);
    expect(Math.abs(road.at(0).height - road.at(road.lengthM - 1).height)).toBeLessThan(0.5);
  });

  test("there and back is one road, although the GPS drew two", () => {
    const back = straight.toReversed().map(([e, n, h]): [number, number, number] => [e, n + 9 + noise(1), h + 4]);
    const road = roadOf(make([...straight, ...back]));
    expect(road.isLoop).toBe(false); // it would have to turn round at the start
    for (let d = 300; d < 2800; d += 50) {
      const out = road.at(d);
      const nearest = road.samples.filter((_, i) => i * 5 > 3150).reduce((a, b) => (Math.hypot(a.east - out.east, a.north - out.north) < Math.hypot(b.east - out.east, b.north - out.north) ? a : b));
      expect(Math.abs(nearest.north - out.north)).toBeLessThan(0.7);
      expect(Math.abs(nearest.height - out.height)).toBeLessThan(0.5);
    }
  });

  test("says clearly what is wrong with a file that cannot be used", () => {
    expect(() => make([])).toThrow("no recorded line");
    expect(() => make(straight.slice(0, 10))).toThrow("too short");
    expect(() => make([...straight, [9000, 0, 50]])).toThrow("gap of 6.0 km");
  });

  test("a ride on a road that is not a loop finishes at its end, and goes on", () => {
    const ride = new Ride(make(straight).route, [{ id: "me", massKg: 80 }]);
    ride.riders[0]!.powerW = 300;
    for (let i = 0; i < 20000 && !ride.isFinished; i++) ride.advance(0.1);
    expect(ride.isFinished).toBe(true);
    const [time, { riddenM }] = [ride.elapsedS, ride.riders[0]!];
    expect(Math.abs(riddenM - ride.road.lengthM)).toBeLessThan(2);
    ride.advance(5);
    expect(ride.elapsedS).toBeCloseTo(time + 5);
    expect(ride.riders[0]!.riddenM).toBeGreaterThan(riddenM + 10);
  });
});

test("a packed route is the same after unpacking, and other files are refused", () => {
  const route = { ...FIRST_ROUTE, segments: [{ ...FIRST_ROUTE.segments[0]!, points: [[0, 0, 12.3], [-9.7, 3.1, 12.4], [-19.2, -6.6, 11.9], [1234.5, 80000.1, -3]] as [number, number, number][] }] };
  expect(unpackRoute(JSON.parse(JSON.stringify(packRoute(route))))).toEqual(route);
  for (const other of [undefined, null, [], {}, { segments: [{}] }, { ...packRoute(route), format: "other" }]) expect(unpackRoute(other)).toBeUndefined();
});
