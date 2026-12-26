// SPDX-License-Identifier: AGPL-3.0-or-later

// Fitness Machine Service messages (SPEC.md 3.2). Multi-byte values are little-endian.

const REQUEST_CONTROL = 0x00;
const SET_RESISTANCE = 0x04;
const SET_TARGET_POWER = 0x05;
const START = 0x07;
const SET_SIMULATION = 0x11;
const RESPONSE = 0x80;

export const RESULT_SUCCESS = 1;
export const RESULT_NOT_PERMITTED = 5;
const RESULT_TEXT: Record<number, string> = {
  2: "not supported", 3: "invalid value", 4: "failed", 5: "control not permitted",
};
export const describeResult = (result: number): string => RESULT_TEXT[result] ?? `unknown result ${result}`;

export interface FtmsFeatures {
  resistance: boolean;
  targetPower: boolean;
  simulation: boolean;
}

export interface FtmsRange {
  min: number;
  max: number;
  step: number;
}

export interface IndoorBikeData {
  speedKmh?: number;
  cadenceRpm?: number;
  powerW?: number;
  heartRateBpm?: number;
}

const view = (bytes: Uint8Array) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

/** Fitness Machine Feature (0x2ACC). */
export function decodeFeatures(bytes: Uint8Array): FtmsFeatures {
  const targets = bytes.length >= 8 ? view(bytes).getUint32(4, true) : 0;
  const has = (bit: number) => (targets & (1 << bit)) !== 0;
  return { resistance: has(2), targetPower: has(3), simulation: has(13) };
}

/** Supported Power Range (0x2AD8), in watts. */
export function decodePowerRange(bytes: Uint8Array): FtmsRange | undefined {
  if (bytes.length < 6) return undefined;
  const data = view(bytes);
  return { min: data.getInt16(0, true), max: data.getInt16(2, true), step: data.getUint16(4, true) };
}

/** Supported Resistance Level Range (0x2AD6), which is in steps of 0.1. */
export function decodeResistanceRange(bytes: Uint8Array): FtmsRange | undefined {
  const raw = decodePowerRange(bytes);
  return raw && { min: raw.min / 10, max: raw.max / 10, step: raw.step / 10 };
}

/** Indoor Bike Data (0x2AD2). Cut-off data gives the fields that arrived whole. */
export function decodeIndoorBikeData(bytes: Uint8Array): IndoorBikeData {
  const result: IndoorBikeData = {};
  if (bytes.length < 2) return result;
  const data = view(bytes);
  const flags = data.getUint16(0, true);
  let offset = 2;
  // Fields follow in a fixed order, so every one that is present must be stepped over.
  const field = (isPresent: boolean, size: number, read?: (at: number) => void): void => {
    if (!isPresent) return;
    if (read && offset + size <= bytes.length) read(offset);
    offset += size;
  };
  const has = (bit: number) => (flags & (1 << bit)) !== 0;

  field(!has(0), 2, (at) => (result.speedKmh = data.getUint16(at, true) / 100)); // present when the bit is 0
  field(has(1), 2); // average speed
  field(has(2), 2, (at) => (result.cadenceRpm = data.getUint16(at, true) / 2));
  field(has(3), 2); // average cadence
  field(has(4), 3); // total distance
  field(has(5), 2); // resistance level
  field(has(6), 2, (at) => (result.powerW = data.getInt16(at, true)));
  field(has(7), 2); // average power
  field(has(8), 5); // energy: total, per hour, per minute
  field(has(9), 1, (at) => {
    const bpm = data.getUint8(at);
    if (bpm > 0) result.heartRateBpm = bpm; // 0 means no sensor
  });
  // Metabolic equivalent, elapsed time and remaining time follow, and are not used.
  return result;
}

/** The trainer's answer to a command, from the Control Point (0x2AD9). */
export function decodeResponse(bytes: Uint8Array): { opcode: number; result: number } | undefined {
  if (bytes.length < 3 || bytes[0] !== RESPONSE) return undefined;
  return { opcode: bytes[1]!, result: bytes[2]! };
}

/** Refuses values the format cannot hold, which would otherwise wrap round to a wrong load. */
function checkRange(what: string, value: number, min: number, max: number): void {
  if (!(value >= min && value <= max)) throw new RangeError(`${what} must be from ${min} to ${max}, not ${value}`);
}

const int16 = (value: number): [number, number] => [value & 0xff, (value >> 8) & 0xff];

export const encodeRequestControl = () => Uint8Array.of(REQUEST_CONTROL);
export const encodeStart = () => Uint8Array.of(START);

export function encodeTargetPower(watts: number): Uint8Array<ArrayBuffer> {
  checkRange("Target power", watts, 0, 4000);
  return Uint8Array.of(SET_TARGET_POWER, ...int16(Math.round(watts)));
}

/**
 * Trainers differ in how they read this: as one byte or as two. This uses two only if the
 * trainer's highest level does not fit in one. TO BE CHECKED on a real FTMS trainer.
 */
export function encodeResistance(level: number, highestLevel: number): Uint8Array<ArrayBuffer> {
  checkRange("Resistance", level, 0, 3276);
  const raw = Math.round(level * 10);
  return highestLevel * 10 <= 0xff && raw <= 0xff
    ? Uint8Array.of(SET_RESISTANCE, raw)
    : Uint8Array.of(SET_RESISTANCE, ...int16(raw));
}

/** Gradient, without wind. Rolling and wind resistance are for a typical road bike. */
export function encodeGradient(percent: number): Uint8Array<ArrayBuffer> {
  checkRange("Gradient", percent, -100, 100);
  const rollingResistance = 40; // 0.004, in steps of 0.0001
  const windResistance = 51; // 0.51 kg/m, in steps of 0.01
  return Uint8Array.of(SET_SIMULATION, ...int16(0), ...int16(Math.round(percent * 100)), rollingResistance, windResistance);
}
