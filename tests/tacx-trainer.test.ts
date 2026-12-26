// SPDX-License-Identifier: AGPL-3.0-or-later
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { TacxTrainer } from "../src/adapters/devices/tacx-trainer.ts";
import type { CommandStatus, TrainerReading } from "../src/core/trainer.ts";
import { LatestValue } from "../src/ui/latest-value.ts";

const TACX = "6e40fec1-b5a3-f393-e0a9-e50e24dcca9e";
const TACX_DATA = "6e40fec2-b5a3-f393-e0a9-e50e24dcca9e";
const TACX_COMMANDS = "6e40fec3-b5a3-f393-e0a9-e50e24dcca9e";
const fromHex = (hex: string) => Uint8Array.from(hex.split(" "), (b) => parseInt(b, 16));

class FakeCharacteristic extends EventTarget {
  value: DataView | undefined;
  startNotifications = vi.fn(async () => this);
  writeValueWithResponse = vi.fn(async (_: Uint8Array) => {});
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

  test("uses only the expected characteristics, and writes only to the command one", () => {
    expect([...t.characteristics.keys()]).toEqual([0x2a26, TACX_DATA, 0x2a63, 0x2a5b, TACX_COMMANDS]);
    for (const [id, c] of t.characteristics) {
      if (id !== TACX_COMMANDS) expect(c.writeValueWithResponse).not.toHaveBeenCalled();
      expect(c.writeValueWithoutResponse).not.toHaveBeenCalled();
    }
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

describe("gradient control", () => {
  let t: ReturnType<typeof setUp>;
  let input: FakeCharacteristic;
  const sent = () => input.writeValueWithResponse.mock.calls.map(([bytes]) => {
    if (bytes[4] === 0x37) return "rider";
    return ((bytes[9]! | (bytes[10]! << 8)) - 20000) / 100;
  });

  beforeEach(async () => {
    vi.useFakeTimers();
    t = setUp([TACX]);
    await t.trainer.connect();
    input = t.characteristics.get(TACX_COMMANDS)!;
  });
  afterEach(() => vi.useRealTimers());

  test("connecting sends the weight, then an easy load", () => {
    expect(sent()).toEqual(["rider", 0]);
  });

  test("sends at most one gradient a second, and only the newest", async () => {
    for (const percent of [1, 2, 3]) void t.trainer.setGradient(percent);
    await vi.advanceTimersByTimeAsync(900);
    expect(sent()).toEqual(["rider", 0]);
    await vi.advanceTimersByTimeAsync(200);
    expect(sent()).toEqual(["rider", 0, 3]);
  });

  test("limits the gradient to -10 % and +15 %", async () => {
    void t.trainer.setGradient(80);
    await vi.advanceTimersByTimeAsync(1000);
    void t.trainer.setGradient(-80);
    await vi.advanceTimersByTimeAsync(1000);
    expect(sent()).toEqual(["rider", 0, 15, -10]);
  });

  test("Release is sent at once, and cancels a waiting gradient", async () => {
    void t.trainer.setGradient(5);
    await vi.advanceTimersByTimeAsync(1000);
    void t.trainer.setGradient(10);
    await t.trainer.release();
    await vi.advanceTimersByTimeAsync(5000);
    expect(sent()).toEqual(["rider", 0, 5, 0]);
  });

  test("a failed or unanswered command is reported, and the next one still works", async () => {
    input.writeValueWithResponse.mockRejectedValueOnce(new Error("radio trouble"));
    await expect(t.trainer.release()).rejects.toThrow("radio trouble");
    input.writeValueWithResponse.mockReturnValueOnce(new Promise(() => {}));
    const unanswered = expect(t.trainer.release()).rejects.toThrow("did not answer");
    await vi.advanceTimersByTimeAsync(3000);
    await unanswered;
    await t.trainer.release();
  });

  test("disconnecting releases first, even if a gradient is waiting", async () => {
    void t.trainer.setGradient(5);
    await vi.advanceTimersByTimeAsync(1000);
    void t.trainer.setGradient(8);
    await t.trainer.disconnect();
    expect(sent()).toEqual(["rider", 0, 5, 0]);
    expect(t.device.gatt.connected).toBe(false);
  });

  test("nothing can follow the release while disconnecting", async () => {
    const disconnecting = t.trainer.disconnect();
    await expect(t.trainer.setTargetPower(200)).rejects.toThrow("not connected");
    await disconnecting;
    expect(sent()).toEqual(["rider", 0, 0]);
  });

  test("Release replaces a waiting target power or resistance", async () => {
    const pages = () => input.writeValueWithResponse.mock.calls.map(([bytes]) => bytes[4]);
    void t.trainer.setTargetPower(200);
    await t.trainer.release();
    void t.trainer.setResistance(20);
    await t.trainer.release();
    await vi.advanceTimersByTimeAsync(3000);
    expect(pages()).toEqual([0x37, 0x33, 0x33, 0x33]);
  });

  test("limits target power to 400 W and resistance to 50 %", async () => {
    void t.trainer.setTargetPower(1000);
    await vi.advanceTimersByTimeAsync(1000);
    void t.trainer.setResistance(100);
    await vi.advanceTimersByTimeAsync(1000);
    const [power, resistance] = input.writeValueWithResponse.mock.calls.slice(-2).map(([bytes]) => bytes);
    expect((power![10]! | (power![11]! << 8)) / 4).toBe(400);
    expect(resistance![11]).toBe(100); // steps of 0.5 %
  });

  test("still disconnects when the release fails", async () => {
    input.writeValueWithResponse.mockRejectedValueOnce(new Error("radio trouble"));
    await t.trainer.disconnect();
    expect(t.device.gatt.connected).toBe(false);
  });

  test("a dropped connection rejects waiting and later commands", async () => {
    const waiting = expect(t.trainer.setGradient(5)).rejects.toThrow("connection was lost");
    t.device.gatt.disconnect();
    await waiting;
    await expect(t.trainer.setGradient(5)).rejects.toThrow("not connected");
  });

  test("passes on what the trainer says about a command", () => {
    const answers: CommandStatus[] = [];
    t.trainer.onCommandStatus((s) => answers.push(s));
    const data = t.characteristics.get(TACX_DATA)!;
    data.send("A4 09 4E 05 47 33 03 00 FF 20 4E 50 50"); // accepted
    data.send("A4 09 4E 05 47 33 03 03 FF 20 4E 50 53"); // rejected
    data.send("A4 09 4E 05 47 33 03 04 FF 20 4E 50 54"); // pending
    expect(answers).toEqual([{ accepted: true, gradientPercent: 0 }, { accepted: false, gradientPercent: 0 }]);
    expect(t.readings).toEqual([]);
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
