// SPDX-License-Identifier: AGPL-3.0-or-later
import { CadenceFilter, CrankCadence } from "../../core/cadence.ts";
import {
  clamp, DEFAULT_WEIGHT, LIMITS, MOST_ROAD_FEEL_PERCENT,
  type CommandStatus, type ConnectionState, type Trainer, type TrainerCapabilities, type TrainerReading,
} from "../../core/trainer.ts";
import type { Surface } from "../../core/route/surface.ts";
import { crankFromCadenceService, crankFromPowerService, powerFromPowerService, type CrankData } from "../../protocol/crank.ts";
import { toHex } from "../../protocol/hex.ts";
import { CommandQueue } from "./command-queue.ts";
import { FTMS_SERVICE, FtmsProtocol } from "./ftms-protocol.ts";
import { publicName } from "./public-name.ts";
import { TACX_SERVICE, TacxProtocol } from "./tacx-protocol.ts";
import type { TrainerCommand, TrainerLink, TrainerProtocol } from "./trainer-protocol.ts";
import { withTimeout } from "./with-timeout.ts";

const POWER_SERVICE = 0x1818;
const CADENCE_SERVICE = 0x1816;
const DEVICE_INFO_SERVICE = 0x180a;

const GRADIENT_INTERVAL_MS = 1000;
const OTHER_INTERVAL_MS = 250; // Tacx recommends at most 4 messages a second
const HAS_ROAD_FEEL = /^tacx neo/i; // others would not know the command, so they never get it
const RETRY_DELAYS_MS = [1000, 2000, 4000, 8000];
const CONNECT_TIMEOUT_MS = 15_000;
const SETUP_TIMEOUT_MS = 15_000;
const RECOVER_FOR_MS = 120_000;
const CADENCE_MAX_AGE_MS = 3000;
const NO_CONTROL: TrainerCapabilities = { targetPower: false, resistance: false, simulation: false };

const refuse = (): never => {
  throw new Error("This device cannot be controlled.");
};
/** For a device that only measures power. Its data comes from the standard power service. */
const POWER_ONLY: TrainerProtocol = {
  label: "Power only", capabilities: NO_CONTROL,
  targetPower: refuse, resistance: refuse, gradient: refuse, release: refuse, send: refuse,
};

/** Where cadence comes from: the trainer's own messages, or one of two standard Bluetooth services. */
export type CadenceSource = "trainer" | "cadence-service" | "power-service";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** A trainer over Bluetooth. After connecting, it finds out which protocol the trainer offers. */
export class BluetoothTrainer implements Trainer {
  name = "Trainer";
  state: ConnectionState = "disconnected";
  firmware: string | undefined;

  private bluetooth: Bluetooth;
  private device: BluetoothDevice | undefined;
  /** Absent while there is no connection. */
  private protocol: TrainerProtocol | undefined;
  private commands = new CommandQueue();
  private rider = DEFAULT_WEIGHT;
  /** True while it may imitate a rough road. Also at first, because a page that was closed may have left it on. */
  private shakes = true;
  /** Counts attempts to open the connection, so that an abandoned one can notice and stop. */
  private attempt = 0;
  /** Counts recoveries in the same way. */
  private recovery = 0;
  /** True once a disconnect was asked for, so that it is not mistaken for a lost connection. */
  private closing = false;
  private chosenSource: CadenceSource = "trainer";
  private cadenceFilter = new CadenceFilter();
  /** The latest cadence from the chosen source, if that is not the trainer's own messages. */
  private serviceCadence: { rpm: number | undefined; timestamp: number } | undefined;
  private readingListeners = new Set<(r: TrainerReading) => void>();
  private stateListeners = new Set<(s: ConnectionState) => void>();
  private logListeners = new Set<(line: string) => void>();
  private statusListeners = new Set<(s: CommandStatus) => void>();

  constructor(bluetooth: Bluetooth) {
    this.bluetooth = bluetooth;
  }

  get capabilities(): TrainerCapabilities {
    if (!this.protocol) return NO_CONTROL;
    return { ...this.protocol.capabilities, roadFeel: this.protocol.roadFeel !== undefined && HAS_ROAD_FEEL.test(this.name) };
  }

  get protocolName(): string {
    return this.protocol?.label ?? "";
  }

  private get hasControl(): boolean {
    const { targetPower, resistance, simulation } = this.capabilities;
    return targetPower || resistance || simulation;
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
    this.name = publicName(device.name ?? "Trainer");
    device.addEventListener("gattserverdisconnected", this.handleDisconnect);
    await this.connectToDevice();
  }

  private async connectToDevice(): Promise<void> {
    this.closing = false;
    this.recovery++;
    this.setState("connecting");
    try {
      await this.open(CONNECT_TIMEOUT_MS);
    } catch (error) {
      this.log(`Not connected: ${error}`);
      if (!this.closing) this.setState("disconnected");
      throw error;
    }
    this.setState("connected");
  }

  /**
   * One attempt at the full connection sequence. If it fails, the connection is closed.
   *
   * Chrome cannot cancel a pending connection: it completes when the trainer comes back, and
   * a new attempt joins the old one. So waiting long is better than trying often.
   */
  private async open(connectTimeoutMs: number): Promise<void> {
    const attempt = ++this.attempt;
    const connecting = this.device!.gatt!.connect();
    connecting.then((server) => {
      // Too late, and nobody is waiting any more: do not keep the trainer from other apps.
      if (attempt !== this.attempt && this.state === "disconnected") server.disconnect();
    }, () => {}); // failures are handled below
    try {
      const server = await withTimeout(connecting, connectTimeoutMs);
      await withTimeout(this.runSequence(attempt, server), SETUP_TIMEOUT_MS);
    } catch (error) {
      if (attempt === this.attempt) {
        this.attempt++;
        this.forgetProtocol();
        this.device!.gatt!.disconnect();
      }
      // A plain error, so the page cannot mistake it for the picker being closed.
      throw new Error(error instanceof Error ? error.message : String(error));
    }
  }

  private async runSequence(attempt: number, server: BluetoothRemoteGATTServer): Promise<void> {
    const check = () => {
      if (attempt !== this.attempt || !server.connected) throw new Error("The connection was lost.");
    };
    check();
    const services = await server.getPrimaryServices();
    this.log(`Connected to ${this.name}. Services: ${services.map((s) => s.uuid).join(", ")}`);

    await this.readFirmware(server);
    // Data from an abandoned attempt is ignored.
    const listen: TrainerLink["listen"] = async (service, id, handle) => {
      check();
      return this.listen(service, id, (bytes) => attempt === this.attempt && handle(bytes));
    };
    this.cadenceFilter = new CadenceFilter();
    this.serviceCadence = undefined;

    const protocol = await this.chooseProtocol(server, listen);
    check();
    this.protocol = protocol;
    await this.listenForCadence(listen, server, POWER_SERVICE, 0x2a63, "power-service", crankFromPowerService);
    await this.listenForCadence(listen, server, CADENCE_SERVICE, 0x2a5b, "cadence-service", crankFromCadenceService);
    check();
    this.log(`Using: ${this.protocolName}${this.hasControl ? "" : " (data only, no control)"}`);
    await this.sendRider();
    if (this.hasControl) await this.release(); // always start at an easy load
    check();
  }

  /**
   * By what the device offers, never by its name (SPEC.md 3.1): FTMS if it accepts control,
   * then Tacx FE-C, then data only.
   */
  private async chooseProtocol(
    server: BluetoothRemoteGATTServer, listen: TrainerLink["listen"],
  ): Promise<TrainerProtocol> {
    const find = (service: BluetoothServiceUUID) => server.getPrimaryService(service).catch(() => undefined);
    const linkFor = (isChosen: () => boolean): TrainerLink => ({
      listen,
      log: (line) => this.log(line),
      onReading: (values) => isChosen() && this.handleReading(values),
      onStatus: (status) => {
        if (isChosen()) for (const cb of this.statusListeners) cb(status);
      },
    });

    let ftms: FtmsProtocol | undefined;
    const ftmsService = await find(FTMS_SERVICE);
    if (ftmsService) {
      ftms = await FtmsProtocol.start(ftmsService, linkFor(() => this.protocol === ftms));
      const { targetPower, resistance, simulation } = ftms.capabilities;
      if (targetPower || resistance || simulation) return ftms;
    }
    const tacxService = await find(TACX_SERVICE);
    if (tacxService) {
      const tacx: TacxProtocol = await TacxProtocol.start(tacxService, linkFor(() => this.protocol === tacx));
      return tacx;
    }
    if (ftms) return ftms;
    if (await find(POWER_SERVICE)) return POWER_ONLY;
    throw new Error("This device offers no connection that the app can use.");
  }

  /** Tries to leave the trainer at an easy load, then disconnects even if that fails. */
  async disconnect(): Promise<void> {
    this.closing = true;
    this.recovery++;
    if (this.protocol) {
      const released = this.release();
      this.protocol = undefined; // nothing may follow the release
      await released.catch(() => {}); // the failure is in the log
    }
    this.attempt++;
    this.device?.gatt?.disconnect();
    this.forgetProtocol();
    if (this.state !== "disconnected") this.setState("disconnected");
  }

  /** Can be called before connecting: the trainer is told on every connection. */
  async setRider(riderKg: number, bikeKg: number): Promise<void> {
    this.rider = { riderKg, bikeKg };
    await this.sendRider();
  }

  private async sendRider(): Promise<void> {
    if (!this.protocol?.rider) return; // not connected, or this trainer has no use for it
    await this.send("rider", this.protocol.rider(this.rider.riderKg, this.rider.bikeKg));
  }

  // All kinds of load share the type "load", so a newer one always replaces a waiting one.

  /** Sent at once: use LoadControl for gradual changes and the automatic release. */
  async setTargetPower(watts: number): Promise<void> {
    const command = this.protocolFor("targetPower").targetPower(clamp(watts, LIMITS.powerW));
    await this.send("load", command, OTHER_INTERVAL_MS);
  }

  /** A percentage of the trainer's maximum. */
  async setResistance(percent: number): Promise<void> {
    const command = this.protocolFor("resistance").resistance(clamp(percent, LIMITS.resistancePercent));
    await this.send("load", command, OTHER_INTERVAL_MS);
  }

  /** Sent at most once a second. If more arrive, only the newest is sent. */
  async setGradient(percent: number): Promise<void> {
    const command = this.protocolFor("simulation").gradient(clamp(percent, LIMITS.gradientPercent));
    await this.send("load", command, GRADIENT_INTERVAL_MS);
  }

  async setRoadFeel(surface: Surface, percent: number): Promise<void> {
    if (!this.capabilities.roadFeel) throw new Error("This trainer cannot imitate a road surface.");
    this.shakes = surface !== "tarmac";
    await this.send("surface", this.protocol!.roadFeel!(surface, Math.round(clamp(percent, { min: 0, max: MOST_ROAD_FEEL_PERCENT }))), OTHER_INTERVAL_MS);
  }

  /** Replaces any waiting load and is not held back by the limits above. */
  async release(): Promise<void> {
    if (!this.protocol) throw new Error("The trainer is not connected.");
    const calm = this.shakes && this.capabilities.roadFeel ? this.protocol.roadFeel!("tarmac", 0) : undefined;
    this.shakes = false;
    const released = this.hasControl ? this.send("load", this.protocol.release()) : undefined;
    if (calm) await this.send("surface", calm).catch(() => {}); // the failure is in the log
    await released;
  }

  private protocolFor(capability: "targetPower" | "resistance" | "simulation"): TrainerProtocol {
    if (!this.protocol) throw new Error("The trainer is not connected.");
    if (!this.protocol.capabilities[capability]) throw new Error("This trainer does not support that kind of load.");
    return this.protocol;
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

  private send(type: string, command: TrainerCommand, minIntervalMs = 0): Promise<void> {
    const protocol = this.protocol!;
    return this.commands.send(type, async () => {
      this.log(`Sent: ${toHex(command.bytes)} (${command.description})`);
      try {
        await protocol.send(command);
      } catch (error) {
        this.log(`Not delivered: ${command.description}: ${error}`);
        throw error;
      }
    }, minIntervalMs);
  }

  private forgetProtocol(): void {
    this.protocol = undefined;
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
  ): Promise<BluetoothRemoteGATTCharacteristic> {
    const source = await service.getCharacteristic(characteristic);
    source.addEventListener("characteristicvaluechanged", () => {
      const { buffer, byteOffset, byteLength } = source.value!;
      handle(new Uint8Array(buffer, byteOffset, byteLength));
    });
    await source.startNotifications();
    return source;
  }

  private async listenForCadence(
    listen: TrainerLink["listen"],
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
        if (this.protocol === POWER_ONLY && source === "power-service") {
          const powerW = powerFromPowerService(bytes);
          this.handleReading({ ...(powerW !== undefined && { powerW }), ...(rpm !== undefined && { cadenceRpm: rpm }) });
        }
      });
    } catch (error) {
      this.log(`${source} is not available: ${error}`);
    }
  }

  /** Adds the time and the chosen cadence to what a protocol read. */
  private handleReading(values: Omit<TrainerReading, "timestamp">): void {
    const reading: TrainerReading = { timestamp: Date.now(), ...values };
    if (values.powerW !== undefined || values.cadenceRpm !== undefined) {
      const cadence = this.cadenceFilter.accept(this.rawCadence(values.cadenceRpm, reading.timestamp));
      if (cadence === undefined) delete reading.cadenceRpm;
      else reading.cadenceRpm = cadence;
    }
    for (const cb of this.readingListeners) cb(reading);
  }

  private rawCadence(trainerRpm: number | undefined, now: number): number | undefined {
    if (this.chosenSource === "trainer") return trainerRpm;
    const latest = this.serviceCadence;
    return latest && now - latest.timestamp <= CADENCE_MAX_AGE_MS ? latest.rpm : undefined;
  }

  private handleDisconnect = (): void => {
    this.log("Disconnected");
    this.forgetProtocol();
    // While connecting, the attempt itself notices and reports it.
    if (this.state === "connected" && !this.closing) void this.recover();
  };

  /**
   * After an unexpected loss: waits for the trainer to come back, for 2 minutes.
   *
   * On a Mac this often cannot work: when a device disconnects, Chrome forgets it if its last
   * scan was over 3 minutes ago. Then only the picker finds it again, so the rider can also
   * call connect() at any moment, which ends this.
   */
  private async recover(): Promise<void> {
    const recovery = ++this.recovery;
    const end = performance.now() + RECOVER_FOR_MS;
    this.setState("reconnecting");
    for (let i = 0; performance.now() < end; i++) {
      // Attempts can also fail at once, so wait longer each time.
      await sleep(RETRY_DELAYS_MS[Math.min(i, RETRY_DELAYS_MS.length - 1)]!);
      if (recovery !== this.recovery) return; // the rider disconnected meanwhile
      try {
        this.log("Waiting for the trainer to come back");
        await this.open(Math.max(1000, end - performance.now()));
        return this.setState("connected");
      } catch (error) {
        if (recovery !== this.recovery) return;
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
