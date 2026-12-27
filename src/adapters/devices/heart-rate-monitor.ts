// SPDX-License-Identifier: AGPL-3.0-or-later
import { HeartRate } from "../../core/heart-rate.ts";
import { decodeBeatIntervals, decodeHeartRate } from "../../protocol/heart-rate.ts";
import { toHex } from "../../protocol/hex.ts";
import { BluetoothSensor } from "./bluetooth-sensor.ts";

/** Any strap, armband or watch with the standard Bluetooth heart rate service. */
export class HeartRateMonitor extends BluetoothSensor {
  private heartRate = new HeartRate();

  constructor(bluetooth: Bluetooth) {
    super(bluetooth, "Heart rate", 0x180d, 0x2a37);
  }

  protected start(): void {
    this.heartRate = new HeartRate();
  }

  protected handleData(bytes: Uint8Array): void {
    const timestamp = Date.now();
    const ownBpm = decodeHeartRate(bytes);
    const heartRateBpm = this.heartRate.update(ownBpm, decodeBeatIntervals(bytes), timestamp);
    this.log(`${toHex(bytes)} (heartRateBpm ${heartRateBpm ?? "-"}, sensor says ${ownBpm ?? "-"})`);
    if (heartRateBpm !== undefined) this.report({ timestamp, heartRateBpm });
  }
}
