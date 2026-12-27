// SPDX-License-Identifier: AGPL-3.0-or-later
import { CadenceFilter, CrankCadence } from "../../core/cadence.ts";
import { crankFromCadenceService, wheelFromCadenceService } from "../../protocol/crank.ts";
import { toHex } from "../../protocol/hex.ts";
import { BluetoothSensor } from "./bluetooth-sensor.ts";

const WHEEL_M = 2.1; // around a road wheel with a 25 mm tyre
const HIGHEST_PLAUSIBLE_KMH = 120;

/** A small sensor on the crank, on the wheel, or both. They all use the same standard service. NOT YET TESTED on a real one. */
export class SpeedCadenceSensor extends BluetoothSensor {
  private crank = new CrankCadence();
  private wheel = new CrankCadence();
  private filter = new CadenceFilter();

  constructor(bluetooth: Bluetooth, kind: string) {
    super(bluetooth, kind, 0x1816, 0x2a5b);
  }

  protected start(): void {
    this.crank = new CrankCadence();
    this.wheel = new CrankCadence();
    this.filter = new CadenceFilter();
  }

  protected handleData(bytes: Uint8Array): void {
    const timestamp = Date.now();
    const cadenceRpm = this.filter.accept(this.crank.update(crankFromCadenceService(bytes), timestamp));
    const wheelRpm = this.wheel.update(wheelFromCadenceService(bytes), timestamp);
    const speedKmh = wheelRpm === undefined ? undefined : (wheelRpm * WHEEL_M * 60) / 1000;
    const isPlausible = speedKmh !== undefined && speedKmh <= HIGHEST_PLAUSIBLE_KMH;
    this.log(`${toHex(bytes)} (cadenceRpm ${cadenceRpm?.toFixed(0) ?? "-"}, speedKmh ${speedKmh?.toFixed(1) ?? "-"})`);
    this.report({ timestamp, ...(cadenceRpm !== undefined && { cadenceRpm }), ...(isPlausible && { speedKmh }) });
  }
}
