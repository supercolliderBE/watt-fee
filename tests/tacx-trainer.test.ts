// SPDX-License-Identifier: AGPL-3.0-or-later
import { beforeEach, describe, expect, test, vi } from "vitest";
import { TacxTrainer } from "../src/adapters/devices/tacx-trainer.ts";
import type { TrainerReading } from "../src/core/trainer.ts";
import { LatestValue } from "../src/ui/latest-value.ts";

const TACX = "6e40fec1-b5a3-f393-e0a9-e50e24dcca9e";
const TACX_DATA = "6e40fec2-b5a3-f393-e0a9-e50e24dcca9e";
const fromHex = (hex: string) => Uint8Array.from(hex.split(" "), (b) => parseInt(b, 16));

class FakeCharacteristic extends EventTarget {
  value: DataView | undefined;
  startNotifications = vi.fn(async () => this);
  writeValueWithResponse = vi.fn();
  writeValueWithoutResponse = vi.fn();
  readValue = async () => new DataView(new TextEncoder().encode("2.70\0").buffer);
  send(hex: string) {
    this.value = new DataView(fromHex(hex).buffer);
    this.dispatchEvent(new Event("characteristicvaluechanged"));
  }
}

/** A pretend Bluetooth device holding the given services. */
function fakeDevice(services: (string | number)[]) {
  const characteristics = new Map<string | number, FakeCharacteristic>();
  const service = (uuid: string | number) => ({
    uuid: String(uuid),
    getCharacteristic: async (id: string | number) => {
      if (!characteristics.has(id)) characteristics.set(id, new FakeCharacteristic());
      return characteristics.get(id)!;
    },
  });
  const device = Object.assign(new EventTarget(), {
    name: "Tacx Neo 2T 12345",
    gatt: {
      connected: false,
      async connect() {
        this.connected = true;
        return this;
      },
      disconnect() {
        if (!this.connected) return;
        this.connected = false;
        device.dispatchEvent(new Event("gattserverdisconnected"));
      },
      getPrimaryServices: async () => services.map(service),
      getPrimaryService: async (uuid: string | number) => {
        if (!services.includes(uuid)) throw new Error("no such service");
        return service(uuid);
      },
    },
  });
  return { device, characteristics };
}

function setUp(services: (string | number)[]) {
  const { device, characteristics } = fakeDevice(services);
  const trainer = new TacxTrainer({ requestDevice: async () => device } as unknown as Bluetooth);
  const log: string[] = [];
  const states: string[] = [];
  const readings: TrainerReading[] = [];
  trainer.onLog((line) => log.push(line));
  trainer.onStateChange((s) => states.push(s));
  trainer.onReading((r) => readings.push(r));
  return { device, characteristics, trainer, log, states, readings };
}

describe("Tacx trainer over (pretend) Bluetooth", () => {
  let t: ReturnType<typeof setUp>;
  beforeEach(async () => {
    t = setUp([TACX, 0x1818, 0x1816, 0x180a]);
    await t.trainer.connect();
  });

  test("connects, and reads the firmware version", () => {
    expect(t.states).toEqual(["connecting", "connected"]);
    expect(t.trainer.firmware).toBe("2.70");
  });

  test("passes on power and cadence", () => {
    t.characteristics.get(TACX_DATA)!.send("A4 09 4E 05 19 05 5A 10 27 FA 60 30 3D");
    expect(t.readings).toMatchObject([{ powerW: 250, cadenceRpm: 90 }]);
  });

  test("logs all three data sources, and marks damaged messages", () => {
    t.characteristics.get(TACX_DATA)!.send("A4 09 4E 05 19 05 5A 10 27 FA 60 30 00");
    t.characteristics.get(0x2a63)!.send("00 00 FA 00");
    t.characteristics.get(0x2a5b)!.send("02 01 00 00 04");
    expect(t.log.slice(-3)).toEqual([
      "Tacx: A4 09 4E 05 19 05 5A 10 27 FA 60 30 00 (damaged, ignored)",
      "Power service: 00 00 FA 00",
      "Cadence service: 02 01 00 00 04",
    ]);
    expect(t.readings).toEqual([]);
  });

  test("never writes to the trainer", () => {
    for (const c of t.characteristics.values()) {
      expect(c.writeValueWithResponse).not.toHaveBeenCalled();
      expect(c.writeValueWithoutResponse).not.toHaveBeenCalled();
    }
    expect([...t.characteristics.keys()]).toEqual([0x2a26, TACX_DATA, 0x2a63, 0x2a5b]);
  });

  test("keeps the unit number and serial number out of the name and log", () => {
    t.characteristics.get(TACX_DATA)!.send("A4 09 4E 05 51 FF FF 1B 39 30 00 00 AB");
    expect(t.trainer.name).toBe("Tacx Neo 2T");
    expect(t.log.join()).not.toMatch(/12345|39 30/);
  });

  test("notices when the connection drops", () => {
    t.device.gatt.disconnect();
    expect(t.trainer.state).toBe("disconnected");
    expect(t.log.at(-1)).toBe("Disconnected");
  });
});

test("a device without the Tacx service is refused and disconnected", async () => {
  const t = setUp([0x1818]);
  await expect(t.trainer.connect()).rejects.toThrow("does not offer the Tacx connection");
  expect(t.states).toEqual(["connecting", "disconnected"]);
  expect(t.device.gatt.connected).toBe(false);
});

test("a live value becomes a dash when missing or older than 3 seconds", () => {
  const value = new LatestValue();
  expect(value.show(0)).toBe("–");
  value.update(0, 1000);
  expect(value.show(1000)).toBe("0");
  value.update(undefined, 3000);
  expect(value.show(4000)).toBe("0");
  expect(value.show(4001)).toBe("–");
});
