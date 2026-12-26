// SPDX-License-Identifier: AGPL-3.0-or-later
import { clamp, type TrainerCapabilities } from "../../core/trainer.ts";
import {
  decodeFeatures, decodeIndoorBikeData, decodePowerRange, decodeResistanceRange, decodeResponse, describeResult,
  encodeGradient, encodeRequestControl, encodeResistance, encodeStart, encodeTargetPower,
  RESULT_NOT_PERMITTED, RESULT_SUCCESS,
} from "../../protocol/ftms.ts";
import { toHex } from "../../protocol/hex.ts";
import type { TrainerCommand, TrainerLink, TrainerProtocol } from "./trainer-protocol.ts";
import { withTimeout } from "./with-timeout.ts";

export const FTMS_SERVICE = 0x1826;
const FEATURE = 0x2acc;
const INDOOR_BIKE_DATA = 0x2ad2;
const RESISTANCE_RANGE = 0x2ad6;
const POWER_RANGE = 0x2ad8;
const CONTROL_POINT = 0x2ad9;
const STATUS = 0x2ada;

const ANSWER_TIMEOUT_MS = 2500; // within the queue's limit of 3 seconds
const VALUE_MAX_AGE_MS = 2000;
const NO_CONTROL: TrainerCapabilities = { targetPower: false, resistance: false, simulation: false };

/** The standard Fitness Machine Service (SPEC.md 3.2). NOT YET TESTED on a real trainer. */
export class FtmsProtocol implements TrainerProtocol {
  readonly label = "FTMS";
  capabilities: TrainerCapabilities = NO_CONTROL;
  private link: TrainerLink;
  private controlPoint: BluetoothRemoteGATTCharacteristic | undefined;
  private waiting: { opcode: number; answer: (result: number) => void } | undefined;
  /** The latest values, because a trainer may spread them over several messages. */
  private latest = new Map<"powerW" | "cadenceRpm", { value: number; at: number }>();

  private constructor(link: TrainerLink) {
    this.link = link;
  }

  /** If the trainer does not accept control, the result still gives data, with no capabilities. */
  static async start(service: BluetoothRemoteGATTService, link: TrainerLink): Promise<FtmsProtocol> {
    const protocol = new FtmsProtocol(link);
    await link.listen(service, INDOOR_BIKE_DATA, (bytes) => protocol.handleData(bytes));
    await link.listen(service, STATUS, (bytes) => link.log(`FTMS status: ${toHex(bytes)}`))
      .catch((error: unknown) => link.log(`FTMS status is not available: ${error}`));
    try {
      const capabilities = await protocol.readCapabilities(service);
      protocol.controlPoint = await link.listen(service, CONTROL_POINT, (bytes) => protocol.handleAnswer(bytes));
      await protocol.request(encodeRequestControl());
      await protocol.request(encodeStart());
      protocol.capabilities = capabilities;
    } catch (error) {
      link.log(`FTMS control is not available: ${error}`);
    }
    return protocol;
  }

  targetPower(watts: number): TrainerCommand {
    const { powerRange } = this.capabilities;
    const safe = powerRange ? clamp(watts, powerRange) : watts;
    return { bytes: encodeTargetPower(safe), description: `target ${Math.round(safe)} W`, load: { targetPowerW: safe } };
  }

  resistance(percent: number): TrainerCommand {
    const { min, max } = this.capabilities.resistanceRange!;
    const level = min + ((max - min) * percent) / 100;
    return {
      bytes: encodeResistance(level, max),
      description: `resistance ${percent} %, level ${level.toFixed(1)}`,
      load: { resistancePercent: percent },
    };
  }

  gradient(percent: number): TrainerCommand {
    return { bytes: encodeGradient(percent), description: `gradient ${percent} %`, load: { gradientPercent: percent } };
  }

  release(): TrainerCommand {
    const { simulation, targetPower } = this.capabilities;
    const easiest = simulation ? this.gradient(0) : targetPower ? this.targetPower(0) : this.resistance(0);
    return { ...easiest, description: `release: ${easiest.description}` };
  }

  async send({ bytes, load }: TrainerCommand): Promise<void> {
    await this.request(bytes);
    if (load) this.link.onStatus({ accepted: true, ...load });
  }

  private async readCapabilities(service: BluetoothRemoteGATTService): Promise<TrainerCapabilities> {
    const read = async (id: number) => {
      const { buffer, byteOffset, byteLength } = await (await service.getCharacteristic(id)).readValue();
      const bytes = new Uint8Array(buffer, byteOffset, byteLength);
      this.link.log(`FTMS ${id.toString(16)}: ${toHex(bytes)}`);
      return bytes;
    };
    const features = decodeFeatures(await read(FEATURE));
    const powerRange = await read(POWER_RANGE).then(decodePowerRange, () => undefined);
    const resistanceRange = await read(RESISTANCE_RANGE).then(decodeResistanceRange, () => undefined);
    return {
      targetPower: features.targetPower,
      simulation: features.simulation,
      // Without a range, the meaning of a resistance level is unknown.
      resistance: features.resistance && resistanceRange !== undefined && resistanceRange.min >= 0,
      ...(powerRange && { powerRange }),
      ...(resistanceRange && { resistanceRange }),
    };
  }

  /** Sends one request and waits for its answer. If control was lost, asks for it again once. */
  private async request(bytes: Uint8Array<ArrayBuffer>): Promise<void> {
    let result = await this.ask(bytes);
    if (result === RESULT_NOT_PERMITTED && bytes[0] !== encodeRequestControl()[0]) {
      this.link.log("FTMS: control was lost, asking for it again");
      if ((await this.ask(encodeRequestControl())) === RESULT_SUCCESS) result = await this.ask(bytes);
    }
    if (result !== RESULT_SUCCESS) throw new Error(`The trainer refused the command: ${describeResult(result)}.`);
  }

  private async ask(bytes: Uint8Array<ArrayBuffer>): Promise<number> {
    const answered = new Promise<number>((answer) => (this.waiting = { opcode: bytes[0]!, answer }));
    await this.controlPoint!.writeValueWithResponse(bytes);
    return withTimeout(answered, ANSWER_TIMEOUT_MS);
  }

  private handleAnswer(bytes: Uint8Array): void {
    const response = decodeResponse(bytes);
    this.link.log(`FTMS answer: ${toHex(bytes)}`);
    if (!response || response.opcode !== this.waiting?.opcode) return; // late or unrelated
    this.waiting.answer(response.result);
    this.waiting = undefined;
  }

  private handleData(bytes: Uint8Array): void {
    const values = decodeIndoorBikeData(bytes);
    const decoded = Object.entries(values).map(([name, value]) => `${name} ${value}`).join(", ");
    this.link.log(`FTMS: ${toHex(bytes)} (${decoded})`);
    const now = Date.now();
    for (const name of ["powerW", "cadenceRpm"] as const) {
      const value = values[name];
      if (value !== undefined) this.latest.set(name, { value, at: now });
      const latest = this.latest.get(name);
      if (latest && now - latest.at <= VALUE_MAX_AGE_MS) values[name] = latest.value;
    }
    this.link.onReading(values);
  }
}
