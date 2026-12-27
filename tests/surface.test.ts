// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test, vi } from "vitest";
import { loadFamous } from "../src/app/famous-routes.ts";
import { Motion } from "../src/core/physics/motion.ts";
import { RoadFeel } from "../src/core/ride/road-feel.ts";
import { Ride } from "../src/core/ride/ride.ts";
import { isRoute, Road } from "../src/core/route/route.ts";
import { ROLLING_RESISTANCE, surfaceAt, surfacesAlong } from "../src/core/route/surface.ts";
import type { ConnectionState } from "../src/core/trainer.ts";
import { encodeRoadFeel } from "../src/protocol/fec.ts";
import { FIRST_ROUTE } from "./first-route.ts";

const line = (...places: [number, number][]) => places.map(([east, north]) => ({ east, north }));

test("finds the surface of the way below the road, not of one that crosses or runs beside it", () => {
  const { drawn } = new Road([[0, 0, 0], [500, 0, 0], [1000, 0, 0]], false);
  const surfaces = surfacesAlong(drawn, [
    { surface: "tarmac", line: line([-100, 1], [300, 1]) },
    { surface: "cobbles", line: line([300, 1], [600, 1]) },
    { surface: "tarmac", line: line([600, 1], [1100, 1]) },
    { surface: "gravel", line: line([0, 6], [1000, 6]) },
    { surface: "gravel", line: line([100, -50], [100, 50]) },
    { surface: "cobbles", line: line([800, 0], [815, 0]) }, // too short to notice
  ]);
  expect(surfaces.map(([, surface]) => surface)).toEqual(["cobbles", "tarmac"]);
  expect([100, 295, 310, 590, 610, 807].map((distanceM) => surfaceAt(surfaces, distanceM))).toEqual(["tarmac", "tarmac", "cobbles", "cobbles", "tarmac", "tarmac"]);
  expect(surfaceAt([], 50)).toBe("tarmac");
});

test("a route may have surfaces, but only good ones", () => {
  const withSurfaces = (surfaces: unknown) => ({ ...FIRST_ROUTE, segments: [{ ...FIRST_ROUTE.segments[0]!, surfaces }] });
  expect(isRoute(withSurfaces([[0, "gravel"], [90, "tarmac"]]))).toBe(true);
  for (const bad of ["gravel", [[0, "ice"]], [[90, "gravel"], [0, "tarmac"]], [["0", "gravel"]]]) expect(isRoute(withSurfaces(bad)), JSON.stringify(bad)).toBe(false);
});

test("the same power is slower on cobbles, and slowest on gravel", () => {
  const speed = (rollingResistance?: number) => {
    const motion = new Motion(80);
    motion.advance(300, 200, 0, rollingResistance);
    return motion.speedMps;
  };
  const { cobbles, gravel } = ROLLING_RESISTANCE;
  expect(speed()).toBeGreaterThan(speed(cobbles));
  expect(speed(cobbles)).toBeGreaterThan(speed(gravel));
  expect(speed(gravel)).toBeGreaterThan(speed() * 0.85);
});

test.each([["koppenberg", 350], ["oude-kwaremont", 1000], ["muur", 700]])("%s has its cobbles", async (id, distanceM) => {
  const ride = new Ride((await loadFamous(`famous-${id}`))!, []);
  expect(surfaceAt(ride.surfaces, distanceM)).toBe("cobbles");
});

test("the message for the trainer is the one that is known to work", () => {
  const hex = (bytes: Uint8Array) => [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join(" ");
  expect(hex(encodeRoadFeel("cobbles", 20))).toBe("a4 09 4f 05 fc 00 00 00 00 03 14 00 0c");
  expect(hex(encodeRoadFeel("gravel", 20))).toBe("a4 09 4f 05 fc 00 00 00 00 07 14 00 08");
  expect(hex(encodeRoadFeel("tarmac", 20))).toBe("a4 09 4f 05 fc 00 00 00 00 00 00 00 1b");
  expect(() => encodeRoadFeel("cobbles", 101)).toThrow(RangeError);
});

test("the trainer hears only about changes, never more than the limit, and starts smooth after a new connection", () => {
  let tell = (_: ConnectionState) => {};
  const setRoadFeel = vi.fn(async () => {});
  const trainer = { capabilities: { targetPower: true, resistance: true, simulation: true, roadFeel: true }, setRoadFeel, onStateChange: (cb: typeof tell) => ((tell = cb), () => {}) };
  const feel = new RoadFeel(trainer, () => {});
  feel.update("tarmac", 8);
  expect(setRoadFeel).not.toHaveBeenCalled();
  feel.feel = 1;
  for (let i = 0; i < 5; i++) feel.update("cobbles", 8);
  feel.update("cobbles", 0);
  feel.update("gravel", 8);
  feel.update("tarmac", 8);
  expect(setRoadFeel.mock.calls).toEqual([["cobbles", 40], ["tarmac", 0], ["gravel", 40], ["tarmac", 0]]);
  feel.feel = 0;
  feel.update("cobbles", 8);
  expect(setRoadFeel).toHaveBeenCalledTimes(4);
  feel.feel = 0.5;
  feel.update("cobbles", 8);
  tell("connected");
  feel.update("cobbles", 8);
  expect(setRoadFeel.mock.calls.slice(4)).toEqual([["cobbles", 20], ["cobbles", 20]]);
  trainer.capabilities.roadFeel = false;
  feel.update("gravel", 8);
  expect(setRoadFeel).toHaveBeenCalledTimes(6);
});
