// SPDX-License-Identifier: AGPL-3.0-or-later
import { CadenceFilter, CrankCadence } from "../../core/cadence.ts";
import {
  clamp, DEFAULT_WEIGHT, LIMITS,
  type CommandStatus, type ConnectionState, type Trainer, type TrainerReading,
} from "../../core/trainer.ts";
import { crankFromCadenceService, crankFromPowerService, type CrankData } from "../../protocol/crank.ts";
import { decode, encodeGradient, encodeResistance, encodeRider, encodeTargetPower, PAGE_TRAINER, type FecMessage } from "../../protocol/fec.ts";
import { CommandQueue } from "./command-queue.ts";
import { withTimeout } from "./with-timeout.ts";

const TACX_SERVICE = "6e40fec1-b5a3-f393-e0a9-e50e24dcca9e";
const TACX_DATA = "6e40fec2-b5a3-f393-e0a9-e50e24dcca9e";
const TACX_COMMANDS = "6e40fec3-b5a3-f393-e0a9-e50e24dcca9e";
const FTMS_SERVICE = 0x1826;
const POWER_SERVICE = 0x1818;
const CADENCE_SERVICE = 0x1816;
const DEVICE_INFO_SERVICE = 0x180a;

const GRADIENT_INTERVAL_MS = 1000;
const OTHER_INTERVAL_MS = 250; // Tacx recommends at most 4 messages a second
const RETRY_DELAYS_MS = [1000, 2000, 4000, 8000];
const CONNECT_TIMEOUT_MS = 10_000; // connecting to a trainer that is off may never answer
const CADENCE_MAX_AGE_MS = 3000;
const PAGE_PRODUCT_INFO = 0x51; // contains the trainer's serial number

/** Where cadence comes from: the Tacx messages, or one of two standard Bluetooth services. */
export type CadenceSource = "tacx" | "cadence-service" | "power-service";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const toHex = (bytes: Uint8Array) =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, "0").toUpperCase()).join(" ");

/**
 * A Tacx trainer that uses FE-C over Bluetooth (SPEC.md 3.2a).
 */
export class TacxTrainer implements Trainer {
  readonly capabilities = { targetPower: true, resistance: true, simulation: true };
  name = "Trainer";
  state: ConnectionState = "disconnected";
  firmware: string | undefined;

  private bluetooth: Bluetooth;
  private device: BluetoothDevice | undefined;
  private commandInput: BluetoothRemoteGATTCharacteristic | undefined;
  private commands = new CommandQueue();
  /** Counts attempts to open the connection, so that an abandoned one can notice and stop. */
  private attempt = 0;
  /** True once a disconnect was asked for, so that it is not mistaken for a lost connection. */
  private closing = false;
  private chosenSource: CadenceSource = "tacx";
  private cadenceFilter = new CadenceFilter();
  /** The latest cadence from the chosen source, if that is not the Tacx messages. */
  private serviceCadence: { rpm: number | undefined; timestamp: number } | undefined;
  private readingListeners = new Set<(r: TrainerReading) => void>();
  private stateListeners = new Set<(s: ConnectionState) => void>();
  private logListeners = new Set<(line: string) => void>();
  private statusListeners = new Set<(s: CommandStatus) => void>();

  constructor(bluetooth: Bluetooth) {
    this.bluetooth = bluetooth;
  }

  /** Opens Chrome's device picker, so it must be called from a click. */
  async connect(): Promise<void> {
    const device = await this.bluetooth.requestDevice({
      filters: [
        { namePrefix: "Tacx" },
        { services: [TACX_SERVICE] },
        { services: [FTMS_SERVICE] },
        { services: [POWER_SERVICE] },
      ],
      optionalServices: [TACX_SERVICE, FTMS_SERVICE, POWER_SERVICE, CADENCE_SERVICE, DEVICE_INFO_SERVICE],
    });
    this.device?.removeEventListener("gattserverdisconnected", this.handleDisconnect);
    this.device = device;
    this.name = (device.name ?? "Trainer").replace(/[\s#-]*\d{3,}$/, ""); // leave out the unit number
    device.addEventListener("gattserverdisconnected", this.handleDisconnect);
    await this.connectToDevice();
  }

  /** True once a trainer was chosen, so that it can be reconnected without the picker. */
  get canReconnect(): boolean {
    return this.device !== undefined;
  }

  /**
   * Connects to the trainer that was chosen before. If that fails, it opens the picker:
   * after Bluetooth was switched off, Chrome no longer knows the trainer until it has scanned,
   * and only the picker can start a scan. Call it from a click.
   */
  async reconnect(): Promise<void> {
    try {
      return await this.connectToDevice();
    } catch (error) {
      if (this.closing) throw error;
    }
    try {
      await this.connect();
    } catch (error) {
      // Chrome only opens the picker shortly after a click.
      if (!(error instanceof DOMException) || error.name !== "SecurityError") throw error;
      throw new Error("The trainer did not answer. Check that it is on, then click Connect trainer and choose it.");
    }
  }

  private async connectToDevice(): Promise<void> {
    this.closing = false;
    this.setState("connecting");
    try {
      await this.open();
    } catch (error) {
      this.log(`Not connected: ${error}`);
      if (!this.closing) this.setState("disconnected");
      throw error;
    }
    this.setState("connected");
  }

  /** One attempt at the full connection sequence. If it fails, the connection is closed. */
  private async open(): Promise<void> {
    const attempt = ++this.attempt;
    try {
      await withTimeout(this.runSequence(attempt), CONNECT_TIMEOUT_MS);
    } catch (error) {
      if (attempt === this.attempt) {
        this.attempt++;
        this.forgetCommands();
        this.device!.gatt!.disconnect();
      }
      // A plain error, so the page cannot mistake it for the picker being closed.
      throw new Error(error instanceof Error ? error.message : String(error));
    }
  }

  private async runSequence(attempt: number): Promise<void> {
    const server = await this.device!.gatt!.connect();
    const check = () => {
      if (attempt !== this.attempt || !server.connected) throw new Error("The connection was lost.");
    };
    check();
    const services = await server.getPrimaryServices();
    this.log(`Connected to ${this.name}. Services: ${services.map((s) => s.uuid).join(", ")}`);

    await this.readFirmware(server);
    const tacx = await server.getPrimaryService(TACX_SERVICE).catch(() => {
      check();
      throw new Error("This device does not offer the Tacx connection.");
    });
    // Data from an abandoned attempt is ignored.
    const listen = async (service: BluetoothRemoteGATTService, id: BluetoothCharacteristicUUID, handle: (b: Uint8Array) => void) => {
      check();
      await this.listen(service, id, (bytes) => attempt === this.attempt && handle(bytes));
    };
    this.cadenceFilter = new CadenceFilter();
    this.serviceCadence = undefined;
    await listen(tacx, TACX_DATA, this.handleTacxData);
    await this.listenForCadence(listen, server, POWER_SERVICE, 0x2a63, "power-service", crankFromPowerService);
    await this.listenForCadence(listen, server, CADENCE_SERVICE, 0x2a5b, "cadence-service", crankFromCadenceService);
    const commandInput = await tacx.getCharacteristic(TACX_COMMANDS);
    check();
    this.commandInput = commandInput;
    await this.setRider(DEFAULT_WEIGHT.riderKg, DEFAULT_WEIGHT.bikeKg);
    await this.release(); // always start at an easy load
    check();
  }

  /** Tries to leave the trainer at an easy load, then disconnects even if that fails. */
  async disconnect(): Promise<void> {
    this.closing = true;
    if (this.commandInput) {
      const released = this.release();
      this.commandInput = undefined; // nothing may follow the release
      await released.catch(() => {}); // the failure is in the log
    }
    this.attempt++;
    this.device?.gatt?.disconnect();
    this.forgetCommands();
    if (this.state !== "disconnected") this.setState("disconnected");
  }

  async setRider(riderKg: number, bikeKg: number): Promise<void> {
    await this.send("rider", encodeRider(riderKg, bikeKg), `rider ${riderKg} kg, bike ${bikeKg} kg`);
  }

  // All kinds of load share the type "load", so a newer one always replaces a waiting one.

  /** Sent at once: use LoadControl for gradual changes and the automatic release. */
  async setTargetPower(watts: number): Promise<void> {
    const safe = clamp(watts, LIMITS.powerW);
    await this.send("load", encodeTargetPower(safe), `target ${Math.round(safe)} W`, OTHER_INTERVAL_MS);
  }

  /** A percentage of the trainer's maximum. */
  async setResistance(percent: number): Promise<void> {
    const safe = clamp(percent, LIMITS.resistancePercent);
    await this.send("load", encodeResistance(safe), `resistance ${safe} %`, OTHER_INTERVAL_MS);
  }

  /** Sent at most once a second. If more arrive, only the newest is sent. */
  async setGradient(percent: number): Promise<void> {
    const safe = clamp(percent, LIMITS.gradientPercent);
    await this.send("load", encodeGradient(safe), `gradient ${safe} %`, GRADIENT_INTERVAL_MS);
  }

  /** Replaces any waiting load and is not held back by the limits above. Also ends target power mode. */
  async release(): Promise<void> {
    await this.send("load", encodeGradient(0), "release: gradient 0 %");
  }

  get cadenceSource(): CadenceSource {
    return this.chosenSource;
  }

  set cadenceSource(source: CadenceSource) {
    this.chosenSource = source;
    this.cadenceFilter = new CadenceFilter();
    this.serviceCadence = undefined;
    this.log(`Cadence source: ${source}`);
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

  /** Reports the trainer's own answer to a command. It may repeat, or not come at all. */
  onCommandStatus(cb: (s: CommandStatus) => void): () => void {
    this.statusListeners.add(cb);
    return () => this.statusListeners.delete(cb);
  }

  private send(type: string, bytes: Uint8Array<ArrayBuffer>, description: string, minIntervalMs = 0): Promise<void> {
    const input = this.commandInput;
    if (!input) return Promise.reject(new Error("The trainer is not connected."));
    return this.commands.send(type, async () => {
      this.log(`Sent: ${toHex(bytes)} (${description})`);
      try {
        await input.writeValueWithResponse(bytes);
      } catch (error) {
        this.log(`Not delivered: ${description}: ${error}`);
        throw error;
      }
    }, minIntervalMs);
  }

  private forgetCommands(): void {
    this.commandInput = undefined;
    this.commands.clear();
  }

  /** Never read 0x2A25 here: it is the serial number. */
  private async readFirmware(server: BluetoothRemoteGATTServer): Promise<void> {
    try {
      const info = await server.getPrimaryService(DEVICE_INFO_SERVICE);
      const value = await (await info.getCharacteristic(0x2a26)).readValue();
      this.firmware = new TextDecoder().decode(value).replace(/\0+$/, "");
      this.log(`Firmware: ${this.firmware}`);
    } catch (error) {
      this.log(`Firmware could not be read: ${error}`);
    }
  }

  private async listen(
    service: BluetoothRemoteGATTService, characteristic: BluetoothCharacteristicUUID, handle: (bytes: Uint8Array) => void,
  ): Promise<void> {
    const source = await service.getCharacteristic(characteristic);
    source.addEventListener("characteristicvaluechanged", () => {
      const { buffer, byteOffset, byteLength } = source.value!;
      handle(new Uint8Array(buffer, byteOffset, byteLength));
    });
    await source.startNotifications();
  }

  private async listenForCadence(
    listen: (s: BluetoothRemoteGATTService, id: number, handle: (b: Uint8Array) => void) => Promise<void>,
    server: BluetoothRemoteGATTServer, service: number, characteristic: number,
    source: CadenceSource, readCrank: (bytes: Uint8Array) => CrankData | undefined,
  ): Promise<void> {
    const crankCadence = new CrankCadence();
    try {
      await listen(await server.getPrimaryService(service), characteristic, (bytes) => {
        const timestamp = Date.now();
        const rpm = crankCadence.update(readCrank(bytes), timestamp);
        this.log(`${source}: ${toHex(bytes)} (cadenceRpm ${rpm === undefined ? "-" : Math.round(rpm)})`);
        if (this.chosenSource === source) this.serviceCadence = { rpm, timestamp };
      });
    } catch (error) {
      this.log(`${source} is not available: ${error}`);
    }
  }

  private handleTacxData = (bytes: Uint8Array): void => {
    if (bytes[4] === PAGE_PRODUCT_INFO) {
      this.log("Tacx: page 51 (not shown, because it contains the serial number)");
      return;
    }
    const message = decode(bytes);
    if (!message) {
      this.log(`Tacx: ${toHex(bytes)} (damaged, ignored)`);
      return;
    }
    const { page, command, ...values } = message;
    if (command) return this.handleCommandStatus(bytes, command);
    const decoded = Object.entries(values).map(([name, value]) => `${name} ${Number(value.toFixed(1))}`).join(", ");
    this.log(`Tacx: ${toHex(bytes)} (page ${page.toString(16)}${decoded && `: ${decoded}`})`);
    const reading: TrainerReading = { timestamp: Date.now(), ...values };
    if (page === PAGE_TRAINER) {
      const cadence = this.cadenceFilter.accept(this.rawCadence(values.cadenceRpm, reading.timestamp));
      if (cadence === undefined) delete reading.cadenceRpm;
      else reading.cadenceRpm = cadence;
    }
    for (const cb of this.readingListeners) cb(reading);
  };

  private rawCadence(tacxRpm: number | undefined, now: number): number | undefined {
    if (this.chosenSource === "tacx") return tacxRpm;
    const latest = this.serviceCadence;
    return latest && now - latest.timestamp <= CADENCE_MAX_AGE_MS ? latest.rpm : undefined;
  }

  private handleCommandStatus(bytes: Uint8Array, command: NonNullable<FecMessage["command"]>): void {
    const { page, status, ...load } = command;
    const decoded = Object.entries(load).map(([name, value]) => `, ${name} ${value}`).join("");
    this.log(`Tacx: ${toHex(bytes)} (page 47: last command ${page.toString(16)}${decoded}, status ${status})`);
    if (status > 3) return; // pending, or no command yet
    for (const cb of this.statusListeners) cb({ accepted: status === 0, ...load });
  }

  private handleDisconnect = (): void => {
    this.log("Disconnected");
    this.forgetCommands();
    // While connecting, the attempt itself notices and reports it.
    if (this.state === "connected" && !this.closing) void this.recover();
  };

  /** After an unexpected loss: tries again a few times, waiting longer each time. */
  private async recover(): Promise<void> {
    this.setState("reconnecting");
    for (const delay of RETRY_DELAYS_MS) {
      const { attempt } = this;
      this.log(`Trying again in ${delay / 1000} s`);
      await sleep(delay);
      if (attempt !== this.attempt) return; // disconnected by the rider meanwhile
      try {
        await this.open();
        return this.setState("connected");
      } catch (error) {
        if (this.closing) return;
        this.log(`Not reconnected: ${error}`);
      }
    }
    this.setState("disconnected");
  }

  private log(line: string): void {
    for (const cb of this.logListeners) cb(line);
  }

  private setState(state: ConnectionState): void {
    this.state = state;
    for (const cb of this.stateListeners) cb(state);
  }
}
