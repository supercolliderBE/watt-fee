// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from "vitest";
import { writeFitRide } from "../src/adapters/files/fit-ride.ts";
import { RideRecorder, summaryOf, type RideSample } from "../src/core/ride/ride-recorder.ts";
import { rideFileName } from "../src/ui/ride-list.ts";

const at = (timeS: number, more: Partial<RideSample> = {}): RideSample => ({ timeS, distanceM: (timeS - 1000) * 10, speedMps: 10, heightM: 100, ...more });
const record = (samples: RideSample[]) => {
  const recorder = new RideRecorder();
  samples.forEach((sample) => recorder.add(sample));
  return recorder.samples;
};

test("keeps one sample a second, and none while the rider stands still", () => {
  const samples = record([at(1000), at(1000.4), at(1001.02), at(1002, { speedMps: 0 }), at(1003, { speedMps: 0, powerW: 90 })]);
  expect(samples.map(({ timeS }) => timeS)).toEqual([1000, 1001, 1003]);
});

test("a stop is not riding time, and unmeasured power is not zero", () => {
  const summary = summaryOf(record([at(1000), at(1001, { powerW: 200 }), at(1002, { powerW: 100 }), at(1062, { powerW: 300 })]));
  expect(summary).toMatchObject({ startS: 1000, endS: 1062, movingS: 2, workJ: 300, average: { powerW: 200 }, highest: { powerW: 300 } });
  expect(summary.average.heartRateBpm).toBeUndefined();
});

test("starting the road again is not a climb or a descent", () => {
  const summary = summaryOf(record([at(1000), at(1001, { heightM: 101 }), at(1002, { heightM: 1900 }), at(1003, { heightM: 1899 })]));
  expect([summary.climbM, summary.descentM]).toEqual([1, 1]);
});

test("the file has the right size, and both its checksums are right", () => {
  const file = writeFitRide(record([at(1_800_000_000, { distanceM: 0, latitude: -34.1, longitude: 18.4, powerW: 210, heartRateBpm: 140 }), at(1_800_000_001, { distanceM: 10 })]));
  const view = new DataView(file.buffer);
  expect(String.fromCharCode(...file.subarray(8, 12))).toBe(".FIT");
  expect(view.getUint32(4, true)).toBe(file.length - 16);
  // A CRC over something and its own CRC is always 0.
  const crc = (bytes: Uint8Array) => bytes.reduce((sum, byte) => {
    sum ^= byte;
    for (let i = 0; i < 8; i++) sum = sum & 1 ? (sum >> 1) ^ 0xa001 : sum >> 1;
    return sum;
  }, 0);
  expect([crc(file.subarray(0, 14)), crc(file)]).toEqual([0, 0]);
});

test("the name of the file tells when and where", () => {
  const samples = record([at(1_800_000_000), at(1_800_000_001)]);
  expect(rideFileName({ id: "a", routeName: "Alpe d'Huez", isPretend: false, summary: summaryOf(samples), fit: writeFitRide(samples) })).toMatch(/^watt-fee-2027-01-1\d-\d{4}-Alpe-d-Huez\.fit$/);
});
