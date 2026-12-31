// SPDX-License-Identifier: AGPL-3.0-or-later
import { BluetoothTrainer } from "../adapters/devices/bluetooth-trainer.ts";
import { HeartRateMonitor } from "../adapters/devices/heart-rate-monitor.ts";
import { SimulatedTrainer } from "../adapters/devices/simulated-trainer.ts";
import { SpeedCadenceSensor } from "../adapters/devices/speed-cadence-sensor.ts";
import { estimatePower, STEADY } from "../core/estimated-power.ts";
import { LatestValue } from "../core/latest-value.ts";
import { LoadControl } from "../core/load-control.ts";
import { RecentAverage } from "../core/recent-average.ts";
import { HillControl } from "../core/ride/hill-control.ts";
import { RoadFeel } from "../core/ride/road-feel.ts";
import { TargetControl } from "../core/ride/target-control.ts";
import type { Sensor, Trainer } from "../core/trainer.ts";
import { reasonOf } from "../ui/connect-error.ts";
import { type ControlsState, DEVICES, type DeviceKind } from "../ui/ride-controls.ts";

/** A trainer, with everything that sets its load. */
export interface Setup { trainer: Trainer; load: LoadControl; hills: HillControl; target: TargetControl; roadFeel: RoadFeel }

/** What the rider does at a moment, from everything that is connected. */
export interface Effort {
  powerW: number | undefined;
  /** The same, unless it is only a guess. */
  measuredW: number | undefined;
  /** What to show. A real rider's power jumps, so that is an average. A pretend rider does what was chosen, at once. */
  shownW: number | undefined;
  /** What the power is estimated from, such as "90 rpm". Absent if it is measured or unknown. */
  estimatedAt: string | undefined;
  cadenceRpm: number | undefined;
  /** The trainer's own cadence, because that is what decides when it lets go. */
  trainerRpm: number | undefined;
  heartRateBpm: number | undefined;
}

interface Events {
  log(line: string): void;
  /** Tells the rider something. */
  say(message: string): void;
  /** The trainer let go of the power of a training program. */
  letGo(): void;
  /** Something was connected or disconnected. */
  changed(): void;
}

const NOT_CONNECTED = { connection: "disconnected", name: "" } as const;

/** The trainer and the sensors, which are connected with the buttons. Only one trainer is in use at a time: the real or the pretend one. */
export class Devices {
  readonly pretend = new SimulatedTrainer();
  /** The one in use. */
  current: Setup;
  /** The rider's power at the steady speed or cadence, for estimates. */
  steadyPowerW = 0;
  private readonly pretendSetup: Setup;
  private readonly bluetoothSetup: Setup | undefined;
  private readonly sensors: Record<Exclude<DeviceKind, "main">, Sensor> | undefined;
  private readonly events: Events;
  /** True while the rider disconnects something, which is not a loss. */
  private isDisconnecting = false;

  private readonly power = new LatestValue();
  private readonly averagePower = new RecentAverage();
  private readonly heartRate = new LatestValue();
  private readonly cadence = new LatestValue();
  // From separate sensors, which can be used beside a trainer or without one.
  private readonly sensorCadence = new LatestValue();
  private readonly sensorSpeed = new LatestValue();

  /** `bluetooth` is absent if this browser has none. */
  constructor(bluetooth: Bluetooth | undefined, rider: { riderKg: number; bikeKg: number }, events: Events) {
    this.events = events;
    this.pretendSetup = this.prepare(this.pretend);
    if (bluetooth) {
      const trainer = new BluetoothTrainer(bluetooth);
      this.bluetoothSetup = this.prepare(trainer);
      trainer.onLog(events.log);
      void trainer.setRider(rider.riderKg, rider.bikeKg);
      const sensors = {
        speed: new SpeedCadenceSensor(bluetooth, "Speed sensor"),
        cadence: new SpeedCadenceSensor(bluetooth, "Cadence sensor"),
        heartRate: new HeartRateMonitor(bluetooth),
      };
      this.sensors = sensors;
      for (const kind of ["speed", "cadence", "heartRate"] as const) {
        sensors[kind].onLog(events.log);
        this.listen(kind, sensors[kind]);
      }
    }
    this.current = this.bluetoothSetup ?? this.pretendSetup;
  }

  get hasBluetooth(): boolean {
    return this.bluetoothSetup !== undefined;
  }

  get isPretending(): boolean {
    return this.pretend.state === "connected";
  }

  /** Whether anything is connected, or trying to. */
  get isInUse(): boolean {
    return [this.current.trainer, ...this.allSensors].some(({ state }) => state !== "disconnected");
  }

  /** The names of everything that is connected, without the pretend trainer. */
  get connectedNames(): string[] {
    const all = [...(this.current === this.pretendSetup ? [] : [this.current.trainer]), ...this.allSensors];
    return all.filter(({ state }) => state === "connected").map(({ name }) => name);
  }

  connect(kind: DeviceKind): Promise<void> {
    if (!this.bluetoothSetup || !this.sensors) return Promise.reject(new Error("This browser has no Bluetooth"));
    if (kind !== "main") return this.sensors[kind].connect();
    this.current = this.bluetoothSetup;
    return this.current.trainer.connect();
  }

  async disconnect(kind: DeviceKind): Promise<void> {
    if (kind === "main") return this.current.load.disconnect();
    this.isDisconnecting = true;
    try {
      await this.sensors?.[kind].disconnect();
    } finally {
      this.isDisconnecting = false;
    }
  }

  startPretending(): Promise<void> {
    this.current = this.pretendSetup;
    return this.pretend.connect();
  }

  setHillFeel(feel: number): void {
    for (const setup of [this.pretendSetup, this.bluetoothSetup]) if (setup) setup.hills.feel = feel;
  }

  setRoadFeel(feel: number): void {
    for (const setup of [this.pretendSetup, this.bluetoothSetup]) if (setup) setup.roadFeel.feel = feel;
  }

  effortAt(time: number): Effort {
    const [speedKmh, sensorRpm, trainerRpm] = [this.sensorSpeed.get(time), this.sensorCadence.get(time), this.cadence.get(time)];
    // Measured power always wins. A trainer that is lost for a moment is not replaced by a guess.
    const estimatedW = this.current.trainer.state === "disconnected" ? estimatePower(this.steadyPowerW, { speedKmh, cadenceRpm: sensorRpm }) : undefined;
    const isEstimated = estimatedW !== undefined;
    const powerW = estimatedW ?? this.power.get(time);
    return {
      powerW,
      measuredW: isEstimated ? undefined : powerW,
      shownW: estimatedW ?? (this.current === this.pretendSetup ? this.power : this.averagePower).get(time),
      estimatedAt: !isEstimated ? undefined : speedKmh !== undefined ? `${STEADY.speedKmh} km/h` : `${STEADY.cadenceRpm} rpm`,
      cadenceRpm: sensorRpm ?? trainerRpm,
      trainerRpm,
      heartRateBpm: this.heartRate.get(time),
    };
  }

  /** What the panel with the buttons shows. `load` is what the trainer does now. */
  shown(load: string, heartRateBpm: number | undefined): Pick<ControlsState, "devices" | "hasHills" | "hasRoadFeel" | "canRelease" | "isReleased"> {
    const { current: { trainer, hills }, sensors } = this;
    const { simulation: hasHills, targetPower, roadFeel: hasRoadFeel = false } = trainer.capabilities;
    const shown = ({ state, name }: Sensor, note?: string) => ({ connection: state, name, ...(note && { note }) });
    const noHeartbeat = heartRateBpm === undefined ? "no clear heartbeat yet. If it is a strap, wet the contacts, tighten it and wait about 10 seconds." : undefined;
    return {
      devices: {
        main: shown(trainer, hasHills ? load : "measures your power. You see the hills, but cannot feel them."),
        speed: sensors ? shown(sensors.speed) : NOT_CONNECTED,
        cadence: sensors ? shown(sensors.cadence) : NOT_CONNECTED,
        heartRate: sensors ? shown(sensors.heartRate, noHeartbeat) : NOT_CONNECTED,
      },
      hasHills, hasRoadFeel, canRelease: hasHills || targetPower, isReleased: hills.isReleased,
    };
  }

  private get allSensors(): Sensor[] {
    return Object.values(this.sensors ?? {});
  }

  private prepare(trainer: Trainer): Setup {
    const { log, say, letGo, changed } = this.events;
    const load = new LoadControl(trainer);
    const hills = new HillControl(load);
    const target = new TargetControl(load, hills);
    const roadFeel = new RoadFeel(trainer, (error) => log(`The road surface was not felt: ${error}`));
    trainer.onReading((reading) => {
      this.power.update(reading.powerW, reading.timestamp);
      this.averagePower.update(reading.powerW, reading.timestamp);
      this.cadence.update(reading.cadenceRpm, reading.timestamp);
    });
    load.onEvent((event) => {
      // The rider stopped or could not go on. The program goes on when they pedal again.
      if (event.type === "released") {
        log(`Target power released: ${event.reason}`);
        letGo();
      }
      if (trainer.state === "connected" && "error" in event) say(`The trainer did not follow: ${reasonOf(event.error)}`);
    });
    let previousState = trainer.state;
    trainer.onStateChange((state) => {
      target.forget();
      if (state === "connected") hills.startEasy();
      else {
        this.power.clear();
        this.averagePower.clear();
        this.cadence.clear();
      }
      if (state === "reconnecting") say("The connection was lost. Under Sensors, click Connect trainer or power meter and choose it again. The page also keeps trying by itself for 2 minutes.");
      else if (state === "connected" && previousState === "reconnecting") say("Reconnected.");
      else if (state === "disconnected" && previousState === "reconnecting") say("Not reconnected. Check that it is awake and Bluetooth is on, then connect again.");
      previousState = state;
      changed();
    });
    return { trainer, load, hills, target, roadFeel };
  }

  private listen(kind: DeviceKind, sensor: Sensor): void {
    sensor.onReading((reading) => {
      this.heartRate.update(reading.heartRateBpm, reading.timestamp);
      // Whatever a sensor measures is used, also if it was connected with the other button.
      this.sensorCadence.update(reading.cadenceRpm, reading.timestamp);
      this.sensorSpeed.update(reading.speedKmh, reading.timestamp);
    });
    let previousState = sensor.state;
    sensor.onStateChange((state) => {
      if (state !== "connected" && kind === "heartRate") this.heartRate.clear();
      if (state === "disconnected" && previousState === "connected" && !this.isDisconnecting) {
        this.events.say(`The connection with ${sensor.name} was lost. Many sensors switch off when nothing moves. Click Connect ${DEVICES[kind]} to use it again.`);
      }
      previousState = state;
      this.events.changed();
    });
  }
}
