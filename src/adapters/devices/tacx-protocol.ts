// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  decode, encodeGradient, encodeResistance, encodeRider, encodeRoadFeel, encodeTargetPower, type FecMessage,
} from "../../protocol/fec.ts";
import type { Surface } from "../../core/route/surface.ts";
import { toHex } from "../../protocol/hex.ts";
import type { TrainerCommand, TrainerLink, TrainerProtocol } from "./trainer-protocol.ts";

export const TACX_SERVICE = "6e40fec1-b5a3-f393-e0a9-e50e24dcca9e";
const TACX_DATA = "6e40fec2-b5a3-f393-e0a9-e50e24dcca9e";
const TACX_COMMANDS = "6e40fec3-b5a3-f393-e0a9-e50e24dcca9e";
const PAGE_PRODUCT_INFO = 0x51; // contains the trainer's serial number

/** Tacx FE-C over Bluetooth (SPEC.md 3.2a). */
export class TacxProtocol implements TrainerProtocol {
  readonly label = "Tacx FE-C";
  readonly capabilities = { targetPower: true, resistance: true, simulation: true };
  private link: TrainerLink;
  private input: BluetoothRemoteGATTCharacteristic;

  private constructor(link: TrainerLink, input: BluetoothRemoteGATTCharacteristic) {
    this.link = link;
    this.input = input;
  }

  static async start(service: BluetoothRemoteGATTService, link: TrainerLink): Promise<TacxProtocol> {
    const protocol = new TacxProtocol(link, await service.getCharacteristic(TACX_COMMANDS));
    await link.listen(service, TACX_DATA, (bytes) => protocol.handleData(bytes));
    return protocol;
  }

  rider(riderKg: number, bikeKg: number): TrainerCommand {
    return { bytes: encodeRider(riderKg, bikeKg), description: `rider ${riderKg} kg, bike ${bikeKg} kg` };
  }

  targetPower(watts: number): TrainerCommand {
    return { bytes: encodeTargetPower(watts), description: `target ${Math.round(watts)} W` };
  }

  resistance(percent: number): TrainerCommand {
    return { bytes: encodeResistance(percent), description: `resistance ${percent} %` };
  }

  gradient(percent: number): TrainerCommand {
    return { bytes: encodeGradient(percent), description: `gradient ${percent} %` };
  }

  roadFeel(surface: Surface, percent: number): TrainerCommand {
    return { bytes: encodeRoadFeel(surface, percent), description: `road feel ${surface === "tarmac" ? "off" : `${surface}, ${percent} %`}` };
  }

  /** Also ends target power mode. */
  release(): TrainerCommand {
    return { bytes: encodeGradient(0), description: "release: gradient 0 %" };
  }

  /** The trainer's own answer comes later, in the data. */
  async send({ bytes }: TrainerCommand): Promise<void> {
    await this.input.writeValueWithResponse(bytes);
  }

  private handleData(bytes: Uint8Array): void {
    if (bytes[4] === PAGE_PRODUCT_INFO) {
      this.link.log("Tacx: page 51 (not shown, because it contains the serial number)");
      return;
    }
    const message = decode(bytes);
    if (!message) {
      this.link.log(`Tacx: ${toHex(bytes)} (damaged, ignored)`);
      return;
    }
    const { page, command, ...values } = message;
    if (command) return this.handleCommandStatus(bytes, command);
    const decoded = Object.entries(values).map(([name, value]) => `${name} ${Number(value.toFixed(1))}`).join(", ");
    this.link.log(`Tacx: ${toHex(bytes)} (page ${page.toString(16)}${decoded && `: ${decoded}`})`);
    this.link.onReading(values);
  }

  private handleCommandStatus(bytes: Uint8Array, command: NonNullable<FecMessage["command"]>): void {
    const { page, status, ...load } = command;
    const decoded = Object.entries(load).map(([name, value]) => `, ${name} ${value}`).join("");
    this.link.log(`Tacx: ${toHex(bytes)} (page 47: last command ${page.toString(16)}${decoded}, status ${status})`);
    if (status > 3) return; // pending, or no command yet
    this.link.onStatus({ accepted: status === 0, ...load });
  }
}
