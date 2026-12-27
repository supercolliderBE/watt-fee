// SPDX-License-Identifier: AGPL-3.0-or-later
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { HeartRateMonitor } from "../src/adapters/devices/heart-rate-monitor.ts";
import { publicName } from "../src/adapters/devices/public-name.ts";
import type { TrainerReading } from "../src/core/trainer.ts";
import { decodeBeatIntervals, decodeHeartRate } from "../src/protocol/heart-rate.ts";

const decode = (...bytes: number[]) => decodeHeartRate(Uint8Array.from(bytes));

describe("heart rate messages", () => {
  test("one byte, also with energy and beat intervals after it", () => {
    expect(decode(0x00, 72)).toBe(72);
    expect(decode(0x18, 140, 0x10, 0x00, 0xb0, 0x01)).toBe(140);
  });
  test("two bytes", () => expect(decode(0x01, 0x2c, 0x01)).toBe(300));
  test("skin contact", () => {
    expect(decode(0b110, 72)).toBe(72);
    expect(decode(0b100, 72)).toBeUndefined(); // reported, but no contact
    expect(decode(0b010, 72)).toBe(72); // not reported by this strap
  });
  test("no heartbeat yet, or cut-off data", () => {
    expect(decode(0x00, 0)).toBeUndefined();
    expect(decode(0x01, 72)).toBeUndefined();
    expect(decode(0x00)).toBeUndefined();
    expect(decode()).toBeUndefined();
  });
});

test("times between heartbeats", () => {
  const intervals = (...bytes: number[]) => decodeBeatIntervals(Uint8Array.from(bytes));
  expect(intervals(0x00, 72)).toBeUndefined();
  expect(intervals(0x10, 60, 0x00, 0x04)).toEqual([1000]);
  expect(intervals(0x19, 60, 0, 0xff, 0xff, 0x00, 0x04, 0x00, 0x02)).toEqual([1000, 500]); // after energy
  expect(intervals(0x10, 60, 0x00)).toEqual([]); // cut off
});

test("unit numbers are left out of names", () => {
  expect(["Tacx Neo 2T 12345", "Polar H10 8C4CAD2D", "HRM-Dual:123456", "TICKR 1A2B", "Polar H10", "TICKR", "HRM-Dual"].map(publicName))
    .toEqual(["Tacx Neo 2T", "Polar H10", "HRM-Dual", "TICKR", "Polar H10", "TICKR", "HRM-Dual"]);
});

describe("heart rate strap over (pretend) Bluetooth", () => {
  let strap: HeartRateMonitor;
  let source: EventTarget & { value?: DataView; startNotifications: () => Promise<void> };
  let device: EventTarget & { name: string; gatt: { connected: boolean; connect(): Promise<unknown>; disconnect(): void } };
  let connectWait: Promise<void> | undefined;
  let readings: TrainerReading[];
  let states: string[];
  let log: string[];

  const send = (...bytes: number[]) => {
    source.value = new DataView(Uint8Array.from(bytes).buffer);
    source.dispatchEvent(new Event("characteristicvaluechanged"));
  };

  beforeEach(() => {
    vi.useFakeTimers();
    connectWait = undefined;
    source = Object.assign(new EventTarget(), { startNotifications: async () => {} });
    const gatt = {
      connected: false,
      async connect() {
        await connectWait;
        gatt.connected = true;
        return gatt;
      },
      disconnect() {
        if (!gatt.connected) return;
        gatt.connected = false;
        device.dispatchEvent(new Event("gattserverdisconnected"));
      },
      getPrimaryService: async () => ({ getCharacteristic: async () => source }),
    };
    device = Object.assign(new EventTarget(), { name: "Polar H10 8C4CAD2D", gatt });
    strap = new HeartRateMonitor({ requestDevice: async () => device } as unknown as Bluetooth);
    readings = [];
    states = [];
    log = [];
    strap.onReading((r) => readings.push(r));
    strap.onStateChange((s) => states.push(s));
    strap.onLog((l) => log.push(l));
  });
  afterEach(() => vi.useRealTimers());

  test("connects and passes on heart rate, but not without skin contact", async () => {
    await strap.connect();
    send(0b110, 128);
    send(0b100, 0);
    expect(states).toEqual(["connecting", "connected"]);
    expect(readings).toMatchObject([{ heartRateBpm: 128 }]);
    expect(log.join()).not.toContain("8C4CAD2D");
  });

  /** Two messages a second, in which the strap says `bpm`, each with a time since the last beat (1/1024 s). */
  const ride = async (bpm: number, beats: number[]) => {
    readings.length = 0;
    for (const beat of beats) {
      send(0x10, bpm, beat & 0xff, beat >> 8);
      await vi.advanceTimersByTimeAsync(500);
    }
  };
  const at120 = [512, 515, 509, 509, 511, 520, 505, 516, 512, 508];
  const at60 = [1024, 1024, 1060, 1060, 990, 990, 1010, 1010, 1044, 1044, 1000, 1000, 1030, 1030, 1015, 1015, 1024, 1024];

  test("shows the strap's number only while the heartbeats agree with it", async () => {
    await strap.connect();
    await ride(118, at120);
    expect(readings.at(-1)).toMatchObject({ heartRateBpm: 118 });
    await ride(60, at60);
    expect(readings.at(-1)).toMatchObject({ heartRateBpm: 60 });
    await ride(130, at60); // the strap's number is wrong
    expect(readings).toEqual([]);
    await ride(60, [...at120, ...at120]); // false extra heartbeats
    expect(readings.filter((r) => r.heartRateBpm !== 60)).toEqual([]);
    expect(readings.length).toBeLessThanOrEqual(6); // 3 seconds
  });

  test("one odd heartbeat does not matter", async () => {
    await strap.connect();
    await ride(120, [...at120, 1100, 513]);
    expect(readings.at(-1)).toMatchObject({ heartRateBpm: 120 });
  });

  test.each([["become 0", [0]], ["freeze", [508]], ["are too long", [2465]], ["do not agree", [785, 1199, 401, 705, 1500, 350]]])(
    "taken off: stops soon when beat times %s, and resumes when worn again", async (_, beats) => {
      await strap.connect();
      await ride(120, at120);
      await ride(120, Array.from({ length: 24 }, (_, i) => beats[i % beats.length]!));
      expect(readings.length).toBeLessThanOrEqual(6); // 3 seconds
      await ride(120, [...at120, ...at120]);
      expect(readings.at(-1)).toMatchObject({ heartRateBpm: 120 });
    });

  test("without usable beat times, the strap's own number is used", async () => {
    await strap.connect();
    await ride(120, Array(20).fill(0));
    expect(readings).toHaveLength(20);
  });

  test("messages without a new heartbeat are checked too", async () => {
    await strap.connect();
    await ride(120, at120);
    send(0x00, 121);
    expect(readings.at(-1)).toMatchObject({ heartRateBpm: 121 });
    await vi.advanceTimersByTimeAsync(4000);
    readings.length = 0;
    send(0x00, 121);
    expect(readings).toEqual([]);
  });

  test("notices a lost connection, and can connect again without double readings", async () => {
    await strap.connect();
    device.gatt.disconnect();
    expect(states.at(-1)).toBe("disconnected");
    await strap.connect();
    send(0x00, 90);
    expect(readings).toHaveLength(1);
  });

  test("gives up after 15 seconds, and frees the strap if it answers later", async () => {
    let answer = () => {};
    connectWait = new Promise((resolve) => (answer = resolve));
    const connecting = expect(strap.connect()).rejects.toThrow("did not answer");
    await vi.advanceTimersByTimeAsync(15_000);
    await connecting;
    answer();
    await vi.advanceTimersByTimeAsync(100);
    expect(device.gatt.connected).toBe(false);
    expect(states).toEqual(["connecting", "disconnected"]);
  });
});
