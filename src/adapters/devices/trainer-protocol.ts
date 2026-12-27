// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Surface } from "../../core/route/surface.ts";
import type { CommandStatus, TrainerCapabilities, TrainerReading } from "../../core/trainer.ts";

export interface TrainerCommand {
  bytes: Uint8Array<ArrayBuffer>;
  description: string;
  /** What to report once the trainer has accepted it. */
  load?: Omit<CommandStatus, "accepted">;
}

/** One way of talking to a trainer. BluetoothTrainer does the connecting, queueing and limiting. */
export interface TrainerProtocol {
  readonly label: string;
  /** All false if the trainer gives data but no control. */
  readonly capabilities: TrainerCapabilities;
  rider?(riderKg: number, bikeKg: number): TrainerCommand;
  targetPower(watts: number): TrainerCommand;
  resistance(percent: number): TrainerCommand;
  gradient(percent: number): TrainerCommand;
  /** Absent if the protocol has no such command. Not all its trainers can do it. */
  roadFeel?(surface: Surface, percent: number): TrainerCommand;
  /** The easiest load. */
  release(): TrainerCommand;
  /** Resolves when the trainer has received the command, and rejects if it refuses it. */
  send(command: TrainerCommand): Promise<void>;
}

/** What a protocol may use of the connection. */
export interface TrainerLink {
  /** Subscribes to a characteristic. */
  listen(
    service: BluetoothRemoteGATTService, characteristic: BluetoothCharacteristicUUID, handle: (bytes: Uint8Array) => void,
  ): Promise<BluetoothRemoteGATTCharacteristic>;
  onReading(values: Omit<TrainerReading, "timestamp">): void;
  onStatus(status: CommandStatus): void;
  log(line: string): void;
}
