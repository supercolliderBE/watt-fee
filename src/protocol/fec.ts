// SPDX-License-Identifier: AGPL-3.0-or-later

// Tacx FE-C over Bluetooth: ANT+ FE-C pages carried in ANT serial messages.
// Layout: sync, length, type, channel, 8 data bytes (the first is the page), checksum.
// See SPEC.md 3.2a. Multi-byte values are little-endian.

const SYNC = 0xa4;
const LENGTH = 9; // channel + 8 data bytes
const TYPE_ACKNOWLEDGED = 0x4f;
const CHANNEL = 5;
const MESSAGE_BYTES = 13;

const PAGE_GENERAL = 0x10;
const PAGE_TRAINER = 0x19;
const PAGE_RESISTANCE = 0x30;
const PAGE_TARGET_POWER = 0x31;
const PAGE_GRADIENT = 0x33;
const PAGE_RIDER = 0x37;
const PAGE_COMMAND_STATUS = 0x47;

const PAGE_ROAD_FEEL = 0xfc; // only Tacx Neo trainers. Not in the ANT+ standard: known from the open project pycycling
const ROAD_FEEL = { tarmac: 0, cobbles: 3, gravel: 7 };

const UNUSED = 0xff;

/** A valid message from the trainer. A value it did not supply is left out. */
export interface FecMessage {
  page: number;
  powerW?: number;
  cadenceRpm?: number;
  speedKmh?: number;
  heartRateBpm?: number;
  /** The trainer's answer to the last command it received. */
  command?: {
    page: number; status: number;
    gradientPercent?: number; targetPowerW?: number; resistancePercent?: number;
  };
}

/** Combines all bytes with XOR. */
function checksum(bytes: Uint8Array): number {
  return bytes.reduce((sum, byte) => sum ^ byte, 0);
}

function encode(page: number, ...data: [number, number, number, number, number, number, number]): Uint8Array<ArrayBuffer> {
  const message = new Uint8Array(MESSAGE_BYTES);
  message.set([SYNC, LENGTH, TYPE_ACKNOWLEDGED, CHANNEL, page, ...data]);
  message[MESSAGE_BYTES - 1] = checksum(message.subarray(0, -1));
  return message;
}

/**
 * Refuses values the format cannot hold, which would otherwise wrap round to a wrong load.
 * These are not the app's safety limits, which are much lower (SPEC.md 3.6).
 */
function checkRange(what: string, value: number, min: number, max: number): void {
  if (!(value >= min && value <= max)) {
    throw new RangeError(`${what} must be from ${min} to ${max}, not ${value}`);
  }
}

const lowByte = (value: number) => value & 0xff;
const highByte = (value: number) => value >> 8;

/** Resistance as a percentage of the trainer's maximum, in steps of 0.5. */
export function encodeResistance(percent: number): Uint8Array<ArrayBuffer> {
  checkRange("Resistance", percent, 0, 100);
  return encode(PAGE_RESISTANCE, UNUSED, UNUSED, UNUSED, UNUSED, UNUSED, UNUSED, Math.round(percent * 2));
}

export function encodeTargetPower(watts: number): Uint8Array<ArrayBuffer> {
  checkRange("Target power", watts, 0, 4000);
  const raw = Math.round(watts * 4);
  return encode(PAGE_TARGET_POWER, UNUSED, UNUSED, UNUSED, UNUSED, UNUSED, lowByte(raw), highByte(raw));
}

export function encodeGradient(percent: number, rollingResistance = 0.004): Uint8Array<ArrayBuffer> {
  checkRange("Gradient", percent, -200, 200);
  checkRange("Rolling resistance", rollingResistance, 0, 0.0127);
  const raw = Math.round((percent + 200) * 100);
  return encode(
    PAGE_GRADIENT, UNUSED, UNUSED, UNUSED, UNUSED,
    lowByte(raw), highByte(raw), Math.round(rollingResistance / 0.00005),
  );
}

/** Lets the pedals shake like on a road of cobbles or gravel. Tarmac switches it off. */
export function encodeRoadFeel(surface: keyof typeof ROAD_FEEL, percent: number): Uint8Array<ArrayBuffer> {
  checkRange("Road feel", percent, 0, 100);
  return encode(PAGE_ROAD_FEEL, 0, 0, 0, 0, ROAD_FEEL[surface], surface === "tarmac" ? 0 : Math.round(percent), 0);
}

export function encodeRider(riderKg: number, bikeKg: number): Uint8Array<ArrayBuffer> {
  checkRange("Rider weight", riderKg, 0, 655.34);
  checkRange("Bike weight", bikeKg, 0, 50);
  const rider = Math.round(riderKg * 100);
  const bike = Math.round(bikeKg * 20); // 12 bits
  const wheelOffsetNotSet = 0x0f;
  const wheelDiameterNotSet = 0xff;
  const gearRatioNotSet = 0x00;
  return encode(
    PAGE_RIDER, lowByte(rider), highByte(rider), UNUSED,
    ((bike & 0x0f) << 4) | wheelOffsetNotSet, bike >> 4,
    wheelDiameterNotSet, gearRatioNotSet,
  );
}

/** Reads a message from the trainer. Returns undefined if it is damaged or not FE-C. */
export function decode(bytes: Uint8Array): FecMessage | undefined {
  if (bytes.length !== MESSAGE_BYTES || bytes[0] !== SYNC || bytes[1] !== LENGTH) return undefined;
  // XOR over a whole message, checksum included, gives 0. The type byte may vary, so it is not checked.
  if (checksum(bytes) !== 0) return undefined;

  const data = new DataView(bytes.buffer, bytes.byteOffset + 4, 8);
  const message: FecMessage = { page: data.getUint8(0) };

  if (message.page === PAGE_GENERAL) {
    const speed = data.getUint16(4, true); // 0.001 m/s
    const heartRate = data.getUint8(6);
    if (speed !== 0xffff) message.speedKmh = speed * 0.0036;
    if (heartRate !== 0xff) message.heartRateBpm = heartRate;
  } else if (message.page === PAGE_TRAINER) {
    const cadence = data.getUint8(2);
    const power = data.getUint16(5, true) & 0x0fff; // the top 4 bits are trainer status
    if (cadence !== 0xff) message.cadenceRpm = cadence;
    if (power !== 0x0fff) message.powerW = power;
  } else if (message.page === PAGE_COMMAND_STATUS) {
    // Status: 0 accepted, 1 failed, 2 not supported, 3 rejected, 4 pending, 255 no command yet.
    message.command = { page: data.getUint8(1), status: data.getUint8(3) };
    if (message.command.page === PAGE_GRADIENT) {
      message.command.gradientPercent = (data.getUint16(5, true) - 20000) / 100;
    } else if (message.command.page === PAGE_TARGET_POWER) {
      message.command.targetPowerW = data.getUint16(6, true) / 4;
    } else if (message.command.page === PAGE_RESISTANCE) {
      message.command.resistancePercent = data.getUint8(7) / 2;
    }
  }
  return message;
}
