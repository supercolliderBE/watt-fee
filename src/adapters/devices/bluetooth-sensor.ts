// SPDX-License-Identifier: AGPL-3.0-or-later
import type { ConnectionState, Sensor, TrainerReading } from "../../core/trainer.ts";
import { publicName } from "./public-name.ts";
import { withTimeout } from "./with-timeout.ts";

const CONNECT_TIMEOUT_MS = 15_000;

/** A device with one standard Bluetooth service that sends measurements. The app only listens to it. */
export abstract class BluetoothSensor implements Sensor {
  name: string;
  state: ConnectionState = "disconnected";

  private bluetooth: Bluetooth;
  /** What it is called if it has no name of its own, and in the log. */
  private kind: string;
  private service: number;
  private measurement: number;
  private device: BluetoothDevice | undefined;
  /** Counts attempts, so that an abandoned one can notice and stop. */
  private attempt = 0;
  private readingListeners = new Set<(r: TrainerReading) => void>();
  private stateListeners = new Set<(s: ConnectionState) => void>();
  private logListeners = new Set<(line: string) => void>();

  constructor(bluetooth: Bluetooth, kind: string, service: number, measurement: number) {
    this.bluetooth = bluetooth;
    this.name = this.kind = kind;
    this.service = service;
    this.measurement = measurement;
  }

  /** Forgets everything from an earlier connection. */
  protected abstract start(): void;
  protected abstract handleData(bytes: Uint8Array): void;

  /** Opens Chrome's device picker, so it must be called from a click. */
  async connect(): Promise<void> {
    const device = await this.bluetooth.requestDevice({ filters: [{ services: [this.service] }] });
    this.device?.removeEventListener("gattserverdisconnected", this.handleDisconnect);
    this.device = device;
    this.name = publicName(device.name ?? this.kind);
    device.addEventListener("gattserverdisconnected", this.handleDisconnect);

    const attempt = ++this.attempt;
    this.setState("connecting");
    try {
      await withTimeout(this.listen(device, attempt), CONNECT_TIMEOUT_MS);
    } catch (error) {
      this.log(`Not connected: ${error}`);
      if (attempt === this.attempt) this.disconnect();
      // A plain error, so the page cannot mistake it for the picker being closed.
      throw new Error(error instanceof Error ? error.message : String(error));
    }
    this.setState("connected");
  }

  async disconnect(): Promise<void> {
    this.attempt++;
    this.device?.gatt?.disconnect();
    if (this.state !== "disconnected") this.setState("disconnected");
  }

  onReading(cb: (r: TrainerReading) => void): () => void {
    this.readingListeners.add(cb);
    return () => this.readingListeners.delete(cb);
  }

  onStateChange(cb: (s: ConnectionState) => void): () => void {
    this.stateListeners.add(cb);
    return () => this.stateListeners.delete(cb);
  }

  onLog(cb: (line: string) => void): () => void {
    this.logListeners.add(cb);
    return () => this.logListeners.delete(cb);
  }

  protected report(reading: TrainerReading): void {
    for (const cb of this.readingListeners) cb(reading);
  }

  protected log(line: string): void {
    for (const cb of this.logListeners) cb(`${this.kind}: ${line}`);
  }

  private async listen(device: BluetoothDevice, attempt: number): Promise<void> {
    const server = await device.gatt!.connect();
    if (attempt !== this.attempt) {
      // Too late: do not keep the device from other apps, unless a newer attempt uses it.
      if (this.state === "disconnected") server.disconnect();
      throw new Error("The connection was given up.");
    }
    this.start();
    const service = await server.getPrimaryService(this.service);
    const source = await service.getCharacteristic(this.measurement);
    source.addEventListener("characteristicvaluechanged", () => {
      if (attempt !== this.attempt) return;
      const { buffer, byteOffset, byteLength } = source.value!;
      this.handleData(new Uint8Array(buffer, byteOffset, byteLength));
    });
    await source.startNotifications();
    if (!server.connected) throw new Error("The connection was lost.");
    this.log(`Connected to ${this.name}`);
  }

  private handleDisconnect = (): void => {
    this.log("Disconnected");
    // While connecting, the attempt itself notices and reports it.
    if (this.state !== "connected") return;
    this.attempt++;
    this.setState("disconnected");
  };

  private setState(state: ConnectionState): void {
    this.state = state;
    for (const cb of this.stateListeners) cb(state);
  }
}
