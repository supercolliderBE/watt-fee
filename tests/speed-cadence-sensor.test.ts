// SPDX-License-Identifier: AGPL-3.0-or-later
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { SpeedCadenceSensor } from "../src/adapters/devices/speed-cadence-sensor.ts";
import { estimatePower } from "../src/core/estimated-power.ts";
import type { TrainerReading } from "../src/core/trainer.ts";

let source: EventTarget & { value?: DataView };
let readings: TrainerReading[];
let sensor: SpeedCadenceSensor;

beforeEach(async () => {
  vi.useFakeTimers();
  source = Object.assign(new EventTarget(), { startNotifications: async () => {} });
  const gatt = { connected: true, connect: async () => gatt, disconnect() {}, getPrimaryService: async () => ({ getCharacteristic: async () => source }) };
  const device = Object.assign(new EventTarget(), { name: "Sensor 12345", gatt });
  sensor = new SpeedCadenceSensor({ requestDevice: async () => device } as unknown as Bluetooth, "Cadence sensor");
  readings = [];
  sensor.onReading((r) => readings.push(r));
  await sensor.connect();
});
afterEach(() => vi.useRealTimers());

/** One message a second. `turns` are the counts of wheel and crank; both turn evenly. */
async function send({ wheel, crank }: { wheel?: number; crank?: number }, second: number) {
  const bytes: number[] = [(wheel === undefined ? 0 : 1) | (crank === undefined ? 0 : 2)];
  const time = [(second * 1024) & 0xff, ((second * 1024) >> 8) & 0xff];
  if (wheel !== undefined) bytes.push(wheel & 0xff, (wheel >> 8) & 0xff, (wheel >> 16) & 0xff, 0, ...time);
  if (crank !== undefined) bytes.push(crank & 0xff, crank >> 8, ...time);
  source.value = new DataView(Uint8Array.from(bytes).buffer);
  source.dispatchEvent(new Event("characteristicvaluechanged"));
  await vi.advanceTimersByTimeAsync(1000);
}

test("a sensor on the crank gives cadence, and 0 after stopping", async () => {
  for (let s = 0; s < 4; s++) await send({ crank: s }, s);
  expect(readings.at(-1)).toMatchObject({ cadenceRpm: 60 });
  expect(readings.at(-1)!.speedKmh).toBeUndefined();
  for (let i = 0; i < 5; i++) await send({ crank: 3 }, 3);
  expect(readings.at(-1)).toMatchObject({ cadenceRpm: 0 });
});

test("a sensor on the wheel gives speed, also when its counter passes 65,536", async () => {
  for (let s = 0; s < 4; s++) await send({ wheel: 65_530 + 4 * s }, s);
  expect(readings.at(-1)!.speedKmh).toBeCloseTo(4 * 2.1 * 3.6);
  expect(readings.at(-1)!.cadenceRpm).toBeUndefined();
});

test("a sensor that measures both gives both", async () => {
  for (let s = 0; s < 4; s++) await send({ wheel: 4 * s, crank: s }, s);
  expect(readings.at(-1)).toMatchObject({ cadenceRpm: 60 });
  expect(readings.at(-1)!.speedKmh).toBeGreaterThan(30);
});

test("estimated power: from speed if possible, otherwise from cadence, and nothing without either", () => {
  expect(estimatePower(150, { speedKmh: 30, cadenceRpm: 60 })).toBe(150);
  expect(estimatePower(150, { speedKmh: undefined, cadenceRpm: 90 })).toBe(150);
  expect(estimatePower(150, { speedKmh: undefined, cadenceRpm: 60 })).toBeCloseTo(82, 0);
  expect(estimatePower(150, { speedKmh: 0, cadenceRpm: 90 })).toBe(0);
  expect(estimatePower(150, { speedKmh: undefined, cadenceRpm: undefined })).toBeUndefined();
  expect(estimatePower(150, { speedKmh: 500, cadenceRpm: undefined })).toBeLessThan(450);
});
