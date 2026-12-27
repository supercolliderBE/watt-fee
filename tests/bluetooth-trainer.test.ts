// SPDX-License-Identifier: AGPL-3.0-or-later
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { BluetoothTrainer } from "../src/adapters/devices/bluetooth-trainer.ts";
import type { CommandStatus, TrainerReading } from "../src/core/trainer.ts";
import { LatestValue } from "../src/core/latest-value.ts";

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
function fakeDevice(services: (string | number)[], prepare: (id: string | number, c: FakeCharacteristic) => void) {
  const characteristics = new Map<string | number, FakeCharacteristic>();
  const service = (uuid: string | number) => ({
    uuid: String(uuid),
    getCharacteristic: async (id: string | number) => {
      if (!characteristics.has(id)) {
        characteristics.set(id, new FakeCharacteristic());
        prepare(id, characteristics.get(id)!);
      }
      return characteristics.get(id)!;
    },
  });
  const device = Object.assign(new EventTarget(), {
    name: "Tacx Neo 2T 12345",
    gatt: {
      connected: false,
      switchedOff: false as false | "fails" | "hangs",
      pending: [] as (() => void)[],
      /** As in Chrome, connections that were pending now complete. */
      comeBack() {
        this.switchedOff = false;
        for (const resolve of this.pending.splice(0)) resolve();
      },
      async connect() {
        if (this.switchedOff === "fails") throw new Error("out of range");
        if (this.switchedOff === "hangs") await new Promise<void>((resolve) => this.pending.push(resolve));
        this.connected = true;
        return this;
      },
      disconnect() {
        if (!this.connected) return;
        this.connected = false;
        characteristics.clear(); // as in a browser, a new connection brings new ones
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

function setUp(services: (string | number)[], prepare: Parameters<typeof fakeDevice>[1] = () => {}) {
  const { device, characteristics } = fakeDevice(services, prepare);
  const trainer = new BluetoothTrainer({ requestDevice: async () => device } as unknown as Bluetooth);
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
      "power-service: 00 00 FA 00 (cadenceRpm -)",
      "cadence-service: 02 01 00 00 04 (cadenceRpm -)",
    ]);
    expect(t.readings).toEqual([]);
  });

  test("uses only the expected characteristics, and writes only to the command one", () => {
    expect([...t.characteristics.keys()]).toEqual([0x2a26, TACX_COMMANDS, TACX_DATA, 0x2a63, 0x2a5b]);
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

});

describe("gradient control", () => {
  let t: ReturnType<typeof setUp>;
  let input: FakeCharacteristic;
  const ROAD_FEEL = 0xfc;
  const sent = () => input.writeValueWithResponse.mock.calls.filter(([bytes]) => bytes[4] !== ROAD_FEEL).map(([bytes]) => {
    if (bytes[4] === 0x37) return "rider";
    return ((bytes[9]! | (bytes[10]! << 8)) - 20000) / 100;
  });
  /** Surface and strength of each road feel command. */
  const felt = () => input.writeValueWithResponse.mock.calls.filter(([bytes]) => bytes[4] === ROAD_FEEL).map(([bytes]) => [bytes[9], bytes[10]]);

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
    expect(pages()).toEqual([0x37, 0x33, ROAD_FEEL, 0x33, 0x33]);
  });

  test("a rough road is limited to 40 %, and ends when the trainer is released or disconnected", async () => {
    expect(t.trainer.capabilities.roadFeel).toBe(true);
    expect(felt()).toEqual([[0, 0]]); // a page that was closed may have left it on
    void t.trainer.setRoadFeel("cobbles", 100);
    await vi.advanceTimersByTimeAsync(1000);
    await t.trainer.release();
    await vi.advanceTimersByTimeAsync(1000);
    void t.trainer.setRoadFeel("gravel", 20);
    await vi.advanceTimersByTimeAsync(1000);
    await t.trainer.disconnect();
    expect(felt()).toEqual([[0, 0], [3, 40], [0, 0], [7, 20], [0, 0]]);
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

test("the rider's weight is sent on every connection, and at once when it changes", async () => {
  const t = setUp([TACX]);
  const weights = () => t.characteristics.get(TACX_COMMANDS)!.writeValueWithResponse.mock.calls
    .map(([bytes]) => bytes).filter((bytes) => bytes[4] === 0x37).map((bytes) => (bytes[5]! | (bytes[6]! << 8)) / 100);
  await t.trainer.setRider(60, 7); // before connecting
  await t.trainer.connect();
  expect(weights()).toEqual([60]);
  await t.trainer.setRider(90, 10);
  expect(weights()).toEqual([60, 90]);
  await t.trainer.disconnect();
  await t.trainer.connect();
  expect(weights()).toEqual([90]);
});

describe("losing the connection", () => {
  let t: ReturnType<typeof setUp>;
  const lastWrites = () => t.characteristics.get(TACX_COMMANDS)?.writeValueWithResponse.mock.calls.map(([b]) => b[4]);
  beforeEach(async () => {
    vi.useFakeTimers();
    t = setUp([TACX, 0x1816]);
    await t.trainer.connect();
    t.states.length = 0;
  });
  afterEach(() => vi.useRealTimers());

  test("reconnects after 1 second, and starts again with weight and an easy load", async () => {
    t.device.gatt.disconnect();
    expect(t.states).toEqual(["reconnecting"]);
    await vi.advanceTimersByTimeAsync(1100);
    expect(t.states).toEqual(["reconnecting", "connected"]);
    expect(lastWrites()).toEqual([0x37, 0x33]);
    t.characteristics.get(TACX_DATA)!.send("A4 09 4E 05 19 05 5A 10 27 FA 60 30 3D");
    expect(t.readings).toHaveLength(1);
  });

  test("when attempts fail at once, keeps trying for 2 minutes, and then Connect works again", async () => {
    t.device.gatt.switchedOff = "fails";
    t.device.gatt.disconnect();
    await vi.advanceTimersByTimeAsync(115_000);
    expect(t.states).toEqual(["reconnecting"]);
    await vi.advanceTimersByTimeAsync(15_000);
    expect(t.states).toEqual(["reconnecting", "disconnected"]);
    t.device.gatt.switchedOff = false;
    await t.trainer.connect();
    expect(t.trainer.state).toBe("connected");
  });

  test("listens once, not twice, after choosing the same trainer again", async () => {
    await t.trainer.disconnect();
    await t.trainer.connect();
    t.device.gatt.disconnect();
    await vi.advanceTimersByTimeAsync(1100);
    expect(t.log.filter((l) => l === "Disconnected")).toHaveLength(2);
    expect(t.trainer.state).toBe("connected");
  });

  test("reconnects when the trainer comes back after 90 seconds, with one patient attempt", async () => {
    t.device.gatt.switchedOff = "hangs";
    t.device.gatt.disconnect();
    await vi.advanceTimersByTimeAsync(90_000);
    expect(t.device.gatt.pending).toHaveLength(1);
    t.device.gatt.comeBack();
    await vi.advanceTimersByTimeAsync(100);
    expect(t.states).toEqual(["reconnecting", "connected"]);
    expect(lastWrites()).toEqual([0x37, 0x33]);
  });

  test("the rider can choose the trainer again without waiting, and that ends the automatic attempts", async () => {
    t.device.gatt.switchedOff = "fails"; // Chrome has forgotten the trainer
    t.device.gatt.disconnect();
    await vi.advanceTimersByTimeAsync(5000);
    t.device.gatt.switchedOff = false; // choosing it brings it back
    await t.trainer.connect();
    expect(t.states).toEqual(["reconnecting", "connecting", "connected"]);
    await vi.advanceTimersByTimeAsync(200_000);
    expect(t.states).toHaveLength(3);
    expect(lastWrites()).toEqual([0x37, 0x33]);
  });

  test("if the trainer comes back after giving up, it is left free for other apps", async () => {
    t.device.gatt.switchedOff = "hangs";
    t.device.gatt.disconnect();
    await vi.advanceTimersByTimeAsync(121_000);
    expect(t.trainer.state).toBe("disconnected");
    t.device.gatt.comeBack();
    await vi.advanceTimersByTimeAsync(100);
    expect(t.device.gatt.connected).toBe(false);
    expect(t.trainer.state).toBe("disconnected");
  });

  test("connecting by hand while an old attempt is pending works, and is not disturbed later", async () => {
    t.device.gatt.switchedOff = "hangs";
    t.device.gatt.disconnect();
    await vi.advanceTimersByTimeAsync(2000);
    await t.trainer.disconnect();
    const connecting = t.trainer.connect();
    await vi.advanceTimersByTimeAsync(1000);
    t.device.gatt.comeBack();
    await connecting;
    t.states.length = 0;
    await vi.advanceTimersByTimeAsync(200_000);
    expect(t.device.gatt.connected).toBe(true);
    expect(t.states).toEqual([]);
  });

  test("Disconnect stops the reconnecting", async () => {
    t.device.gatt.disconnect();
    await t.trainer.disconnect();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(t.states).toEqual(["reconnecting", "disconnected"]);
    expect(t.device.gatt.connected).toBe(false);
  });

  test("Disconnect during an attempt also stops it", async () => {
    t.device.gatt.switchedOff = "hangs";
    t.device.gatt.disconnect();
    await vi.advanceTimersByTimeAsync(2000);
    await t.trainer.disconnect();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(t.states).toEqual(["reconnecting", "disconnected"]);
  });

  test("Disconnect by the rider does not reconnect", async () => {
    await t.trainer.disconnect();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(t.states).toEqual(["disconnected"]);
  });

  test("a gap in the data does not reconnect while Bluetooth is connected", async () => {
    await vi.advanceTimersByTimeAsync(60_000);
    expect(t.states).toEqual([]);
  });

  test("cadence can come from another source", async () => {
    const tacxSaysZero = "A4 09 4E 05 19 05 00 10 27 FA 60 30 67";
    t.trainer.cadenceSource = "cadence-service";
    t.characteristics.get(0x2a5b)!.send("03 51 95 00 00 97 D8 D7 42 90 44");
    await vi.advanceTimersByTimeAsync(1000);
    t.characteristics.get(0x2a5b)!.send("03 54 95 00 00 C2 DD D8 42 50 48");
    t.characteristics.get(TACX_DATA)!.send(tacxSaysZero);
    expect(t.readings.at(-1)).toMatchObject({ powerW: 250, cadenceRpm: 64 });
    await vi.advanceTimersByTimeAsync(3500);
    t.characteristics.get(TACX_DATA)!.send(tacxSaysZero);
    expect(t.readings.at(-1)).not.toHaveProperty("cadenceRpm"); // the source went quiet
  });
});

const FTMS = 0x1826;
const CONTROL_POINT = 0x2ad9;

/** Makes a pretend FTMS trainer. `answer` gives the result for each command: 1 is success. */
function ftmsTrainer(options: { features?: string; answer?: (opcode: number) => number | undefined } = {}) {
  const { features = "00 00 00 00 0C 20 00 00", answer = () => 1 } = options;
  return (id: string | number, c: FakeCharacteristic) => {
    const data: Record<string, string> = { [0x2acc]: features, [0x2ad8]: "19 00 D0 07 01 00", [0x2ad6]: "00 00 E8 03 0A 00" };
    if (data[id]) c.readValue = async () => new DataView(fromHex(data[id]!).buffer);
    if (id !== CONTROL_POINT) return;
    c.writeValueWithResponse.mockImplementation(async (bytes) => {
      const result = answer(bytes[0]!);
      if (result === undefined) return;
      queueMicrotask(() => c.send(`80 ${bytes[0]!.toString(16)} ${result}`));
    });
  };
}

describe("choosing a protocol", () => {
  const cases: [string, (string | number)[], Parameters<typeof ftmsTrainer>[0], string, boolean][] = [
    ["FTMS only", [FTMS], {}, "FTMS", true],
    ["Tacx FE-C only", [TACX, 0x1818], {}, "Tacx FE-C", true],
    ["both: FTMS", [FTMS, TACX], {}, "FTMS", true],
    ["both, but FTMS refuses control: Tacx FE-C", [FTMS, TACX], { answer: () => 5 }, "Tacx FE-C", true],
    ["both, but FTMS has nothing to control: Tacx FE-C", [FTMS, TACX], { features: "00 00 00 00 00 00 00 00" }, "Tacx FE-C", true],
    ["FTMS that refuses control: data only", [FTMS], { answer: () => 5 }, "FTMS", false],
    ["neither: power only", [0x1818], {}, "Power only", false],
  ];
  test.each(cases)("%s", async (_, services, options, protocol, hasControl) => {
    const t = setUp(services, ftmsTrainer(options));
    await t.trainer.connect();
    expect(t.trainer.state).toBe("connected");
    expect(t.trainer.protocolName).toBe(protocol);
    expect(Object.values(t.trainer.capabilities).includes(true)).toBe(hasControl);
    await t.trainer.disconnect();
    expect(t.device.gatt.connected).toBe(false);
  });

  test("power only: shows power and cadence, and refuses every load", async () => {
    const t = setUp([0x1818]);
    await t.trainer.connect();
    const power = t.characteristics.get(0x2a63)!;
    power.send("30 00 1B 00 51 95 00 00 AB B1 D7 42 90 44");
    power.send("30 00 16 00 54 95 00 00 02 BC D8 42 50 48");
    expect(t.readings).toMatchObject([{ powerW: 27 }, { powerW: 22, cadenceRpm: 64 }]);
    await expect(t.trainer.setGradient(1)).rejects.toThrow("does not support");
    await t.trainer.release(); // nothing to release, and no error
    expect(power.writeValueWithResponse).not.toHaveBeenCalled();
  });

  test("data from an FTMS service that is not used does not mix with the Tacx data", async () => {
    const t = setUp([FTMS, TACX], ftmsTrainer({ answer: () => 5 }));
    await t.trainer.connect();
    t.characteristics.get(0x2ad2)!.send("41 00 C8 00");
    expect(t.readings).toEqual([]);
  });
});

describe("FTMS trainer", () => {
  let t: ReturnType<typeof setUp>;
  let answer: (opcode: number) => number | undefined;
  const sent = () => t.characteristics.get(CONTROL_POINT)!.writeValueWithResponse.mock.calls
    .map(([bytes]) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join(" "));

  beforeEach(async () => {
    vi.useFakeTimers();
    answer = () => 1;
    t = setUp([FTMS], ftmsTrainer({ answer: (opcode) => answer(opcode) }));
    await t.trainer.connect();
  });
  afterEach(() => vi.useRealTimers());

  test("asks for control, starts, and sets an easy load", () => {
    expect(sent()).toEqual(["00", "07", "11 00 00 00 00 28 33"]);
  });

  test("sets each kind of load, and confirms it", async () => {
    const confirmed: CommandStatus[] = [];
    t.trainer.onCommandStatus((s) => confirmed.push(s));
    await vi.advanceTimersByTimeAsync(1000);
    await t.trainer.setGradient(5);
    await vi.advanceTimersByTimeAsync(1000);
    await t.trainer.setTargetPower(200);
    await vi.advanceTimersByTimeAsync(1000);
    await t.trainer.setResistance(20);
    expect(sent().slice(3)).toEqual(["11 00 00 f4 01 28 33", "05 c8 00", "04 c8 00"]);
    expect(confirmed).toEqual([
      { accepted: true, gradientPercent: 5 }, { accepted: true, targetPowerW: 200 }, { accepted: true, resistancePercent: 20 },
    ]);
  });

  test("keeps target power within the trainer's own range", async () => {
    await vi.advanceTimersByTimeAsync(1000);
    await t.trainer.setTargetPower(5);
    expect(sent().at(-1)).toBe("05 19 00"); // its lowest is 25 W
  });

  test("asks for control again if it was lost, and repeats the command once", async () => {
    let refusals = 1;
    answer = (opcode) => (opcode === 0x11 && refusals-- > 0 ? 5 : 1);
    await t.trainer.release();
    expect(sent().slice(3)).toEqual(["11 00 00 00 00 28 33", "00", "11 00 00 00 00 28 33"]);
  });

  test("reports a refused command and one without an answer, and then still works", async () => {
    answer = () => 3;
    await expect(t.trainer.release()).rejects.toThrow("invalid value");
    answer = () => undefined;
    const unanswered = expect(t.trainer.release()).rejects.toThrow("did not answer");
    await vi.advanceTimersByTimeAsync(3000);
    await unanswered;
    answer = () => 1;
    await t.trainer.release();
  });

  test("joins power and cadence that arrive in separate messages, but not old values", async () => {
    const data = t.characteristics.get(0x2ad2)!;
    data.send("41 00 C8 00");
    data.send("05 00 B4 00");
    expect(t.readings.at(-1)).toMatchObject({ powerW: 200, cadenceRpm: 90 });
    await vi.advanceTimersByTimeAsync(2500);
    data.send("05 00 B4 00");
    expect(t.readings.at(-1)).not.toHaveProperty("powerW");
  });

  test("without gradient control, Release uses the lowest power", async () => {
    const other = setUp([FTMS], ftmsTrainer({ features: "00 00 00 00 08 00 00 00" }));
    await other.trainer.connect();
    const writes = other.characteristics.get(CONTROL_POINT)!.writeValueWithResponse.mock.calls;
    expect(Array.from(writes.at(-1)![0])).toEqual([0x05, 25, 0]);
    await expect(other.trainer.setGradient(2)).rejects.toThrow("does not support");
  });
});

test("a device with nothing the app can use is refused and disconnected", async () => {
  const t = setUp([0x180a]);
  await expect(t.trainer.connect()).rejects.toThrow("no connection that the app can use");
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
