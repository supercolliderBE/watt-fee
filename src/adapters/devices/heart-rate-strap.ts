// SPDX-License-Identifier: AGPL-3.0-or-later
import { HeartbeatCheck } from "../../core/heartbeat-check.ts";
import type { ConnectionState, HeartRateSensor, TrainerReading } from "../../core/trainer.ts";
import { decodeBeatIntervals, decodeHeartRate } from "../../protocol/heart-rate.ts";
import { toHex } from "../../protocol/hex.ts";
import { publicName } from "./public-name.ts";
import { withTimeout } from "./with-timeout.ts";

const HEART_RATE_SERVICE = 0x180d;
const HEART_RATE_MEASUREMENT = 0x2a37;
const CONNECT_TIMEOUT_MS = 15_000;

/** Any strap or watch with the standard Bluetooth heart rate service. It only listens. */
export class HeartRateStrap implements HeartRateSensor {
  name = "Heart rate strap";
  state: ConnectionState = "disconnected";

  private bluetooth: Bluetooth;
  private device: BluetoothDevice | undefined;
  /** Counts attempts, so that an abandoned one can notice and stop. */
  private attempt = 0;
  private heartbeats = new HeartbeatCheck();
  private readingListeners = new Set<(r: TrainerReading) => void>();
  private stateListeners = new Set<(s: ConnectionState) => void>();
  private logListeners = new Set<(line: string) => void>();

  constructor(bluetooth: Bluetooth) {
    this.bluetooth = bluetooth;
  }

  /** Opens Chrome's device picker, so it must be called from a click. */
  async connect(): Promise<void> {
    const device = await this.bluetooth.requestDevice({ filters: [{ services: [HEART_RATE_SERVICE] }] });
    this.device?.removeEventListener("gattserverdisconnected", this.handleDisconnect);
    this.device = device;
    this.name = publicName(device.name ?? "Heart rate strap");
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

  private async listen(device: BluetoothDevice, attempt: number): Promise<void> {
    const server = await device.gatt!.connect();
    if (attempt !== this.attempt) {
      // Too late: do not keep the strap from other apps, unless a newer attempt uses it.
      if (this.state === "disconnected") server.disconnect();
      throw new Error("The connection was given up.");
    }
    this.heartbeats = new HeartbeatCheck();
    const service = await server.getPrimaryService(HEART_RATE_SERVICE);
    const source = await service.getCharacteristic(HEART_RATE_MEASUREMENT);
    source.addEventListener("characteristicvaluechanged", () => {
      if (attempt !== this.attempt) return;
      const { buffer, byteOffset, byteLength } = source.value!;
      this.handleData(new Uint8Array(buffer, byteOffset, byteLength));
    });
    await source.startNotifications();
    if (!server.connected) throw new Error("The connection was lost.");
    this.log(`Connected to ${this.name}`);
  }

  private handleData(bytes: Uint8Array): void {
    const heartRateBpm = decodeHeartRate(bytes);
    const timestamp = Date.now();
    const isReal = heartRateBpm !== undefined && this.heartbeats.accept(heartRateBpm, decodeBeatIntervals(bytes), timestamp);
    const note = heartRateBpm !== undefined && !isReal ? ", no heartbeats, ignored" : "";
    this.log(`${toHex(bytes)} (heartRateBpm ${heartRateBpm ?? "-"}${note})`);
    if (!isReal) return;
    for (const cb of this.readingListeners) cb({ timestamp, heartRateBpm });
  }

  private handleDisconnect = (): void => {
    this.log("Disconnected");
    // While connecting, the attempt itself notices and reports it.
    if (this.state !== "connected") return;
    this.attempt++;
    this.setState("disconnected");
  };

  private log(line: string): void {
    for (const cb of this.logListeners) cb(`Heart rate: ${line}`);
  }

  private setState(state: ConnectionState): void {
    this.state = state;
    for (const cb of this.stateListeners) cb(state);
  }
}
