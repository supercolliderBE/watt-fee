// SPDX-License-Identifier: AGPL-3.0-or-later
import { readMessages } from "./fit-workout.ts";
import { LONGEST_STEP_S, summaryOf, type RideSample } from "../../core/ride/ride-recorder.ts";

/** Seconds from 1970 to the start of 1990 (one day before it), where FIT times begin. */
const FIT_EPOCH_S = 631_065_600;
/** How each kind of number is written: its code in the file, its size, and the value that means "unknown". */
const KINDS = {
  enum: { code: 0x00, size: 1, unknown: 0xff },
  uint8: { code: 0x02, size: 1, unknown: 0xff },
  uint16: { code: 0x84, size: 2, unknown: 0xffff },
  sint32: { code: 0x85, size: 4, unknown: 0x7fffffff },
  uint32: { code: 0x86, size: 4, unknown: 0xffffffff },
} as const;
type Field = [id: number, kind: keyof typeof KINDS, value: number | undefined];

// Numbers from the public FIT profile.
const FILE_ID = 0, SESSION = 18, LAP = 19, RECORD = 20, EVENT = 21, ACTIVITY = 34;
const [TIMER, START, STOP_ALL] = [0, 0, 4];
const CYCLING = 2;
/** The road is real, but the rider is at home: without this, Strava would count it as ridden outside. */
const VIRTUAL = 58;
const MADE_BY_NO_KNOWN_BRAND = 255;

/** Writes a ride in the format of Garmin devices, which Garmin Connect, Strava and most other training websites read. */
export function writeFitRide(samples: readonly RideSample[]): Uint8Array<ArrayBuffer> {
  const bytes: number[] = [];
  const write = (value: number, size: number) => {
    for (let i = 0; i < size; i++) bytes.push(Math.floor(value / 2 ** (8 * i)) & 0xff);
  };
  const shapes = new Map<number, number>();
  /** Each kind of message always has the same fields, so it is described only once. */
  const add = (message: number, fields: Field[]) => {
    let id = shapes.get(message);
    if (id === undefined) {
      shapes.set(message, (id = shapes.size));
      bytes.push(0x40 | id, 0, 0);
      write(message, 2);
      bytes.push(fields.length);
      for (const [field, kind] of fields) bytes.push(field, KINDS[kind].size, KINDS[kind].code);
    }
    bytes.push(id);
    for (const [, kind, value] of fields) {
      const { size, unknown } = KINDS[kind];
      const isKnown = value !== undefined && Number.isFinite(value);
      const lowest = kind === "sint32" ? -0x7fffffff : 0;
      write(isKnown ? Math.min(unknown - 1, Math.max(lowest, Math.round(value))) : unknown, size);
    }
  };
  const time = (timeS: number) => timeS - FIT_EPOCH_S;
  const angle = (degrees: number | undefined) => degrees === undefined ? undefined : (degrees / 180) * 2 ** 31;
  const times = (value: number | undefined, factor: number) => value === undefined ? undefined : value * factor;
  const timer = (timeS: number, type: number) => add(EVENT, [[253, "uint32", time(timeS)], [0, "enum", TIMER], [1, "enum", type]]);

  const summary = summaryOf(samples);
  const { startS, endS, average, highest } = summary;
  add(FILE_ID, [[0, "enum", 4], [1, "uint16", MADE_BY_NO_KNOWN_BRAND], [2, "uint16", 0], [4, "uint32", time(startS)]]);
  timer(startS, START);
  samples.forEach((sample, i) => {
    const before = samples[i - 1];
    if (before && sample.timeS - before.timeS > LONGEST_STEP_S) {
      timer(before.timeS, STOP_ALL);
      timer(sample.timeS, START);
    }
    add(RECORD, [
      [253, "uint32", time(sample.timeS)],
      [0, "sint32", angle(sample.latitude)], [1, "sint32", angle(sample.longitude)],
      [2, "uint16", (sample.heightM + 500) * 5],
      [3, "uint8", sample.heartRateBpm], [4, "uint8", sample.cadenceRpm],
      [5, "uint32", sample.distanceM * 100], [6, "uint16", sample.speedMps * 1000], [7, "uint16", sample.powerW],
    ]);
  });
  timer(endS, STOP_ALL);

  const [elapsedMs, movingMs] = [(endS - startS) * 1000, summary.movingS * 1000];
  // Used energy in kilocalories is about the work in kilojoules: a body turns nearly a quarter of it into work.
  const calories = times(summary.workJ, 1 / 1000);
  add(LAP, [
    [254, "uint16", 0], [253, "uint32", time(endS)], [0, "enum", 9], [1, "enum", 1], [2, "uint32", time(startS)],
    [7, "uint32", elapsedMs], [8, "uint32", movingMs], [9, "uint32", summary.distanceM * 100], [11, "uint16", calories],
    [13, "uint16", times(average.speedMps, 1000)], [14, "uint16", times(highest.speedMps, 1000)],
    [15, "uint8", average.heartRateBpm], [16, "uint8", highest.heartRateBpm], [17, "uint8", average.cadenceRpm], [18, "uint8", highest.cadenceRpm],
    [19, "uint16", average.powerW], [20, "uint16", highest.powerW], [21, "uint16", summary.climbM], [22, "uint16", summary.descentM],
    [25, "enum", CYCLING], [39, "enum", VIRTUAL],
  ]);
  add(SESSION, [
    [254, "uint16", 0], [253, "uint32", time(endS)], [0, "enum", 8], [1, "enum", 1], [2, "uint32", time(startS)],
    [3, "sint32", angle(samples[0]!.latitude)], [4, "sint32", angle(samples[0]!.longitude)], [5, "enum", CYCLING], [6, "enum", VIRTUAL],
    [7, "uint32", elapsedMs], [8, "uint32", movingMs], [9, "uint32", summary.distanceM * 100], [11, "uint16", calories],
    [14, "uint16", times(average.speedMps, 1000)], [15, "uint16", times(highest.speedMps, 1000)],
    [16, "uint8", average.heartRateBpm], [17, "uint8", highest.heartRateBpm], [18, "uint8", average.cadenceRpm], [19, "uint8", highest.cadenceRpm],
    [20, "uint16", average.powerW], [21, "uint16", highest.powerW], [22, "uint16", summary.climbM], [23, "uint16", summary.descentM],
    [25, "uint16", 0], [26, "uint16", 1], [48, "uint32", summary.workJ],
  ]);
  const localS = endS - new Date(endS * 1000).getTimezoneOffset() * 60;
  add(ACTIVITY, [[253, "uint32", time(endS)], [0, "uint32", movingMs], [1, "uint16", 1], [2, "enum", 0], [3, "enum", 26], [4, "enum", 1], [5, "uint32", time(localS)]]);

  const file = new Uint8Array(14 + bytes.length + 2);
  const view = new DataView(file.buffer);
  file.set([14, 0x20]);
  view.setUint16(2, 2100, true); // the version of the FIT profile
  view.setUint32(4, bytes.length, true);
  file.set(new TextEncoder().encode(".FIT"), 8);
  view.setUint16(12, checksum(file.subarray(0, 12)), true);
  file.set(bytes, 14);
  view.setUint16(14 + bytes.length, checksum(file.subarray(0, 14 + bytes.length)), true);
  return file;
}

/** Reads back what was measured each second in a file of writeFitRide(), without the places. A damaged file gives nothing. */
export function readFitRide(bytes: Uint8Array): RideSample[] {
  try {
    return readMessages(bytes).flatMap(({ kind, fields }) => {
      const number = (id: number) => {
        const value = fields.get(id);
        return typeof value === "number" ? value : undefined;
      };
      const [time, distance] = [number(253), number(5)];
      if (kind !== RECORD || time === undefined || distance === undefined) return [];
      return [{ timeS: time + FIT_EPOCH_S, distanceM: distance / 100, speedMps: (number(6) ?? 0) / 1000, heightM: (number(2) ?? 2500) / 5 - 500, heartRateBpm: number(3), cadenceRpm: number(4), powerW: number(7) }];
    });
  } catch {
    return [];
  }
}

/** The CRC-16 that FIT files end with. */
function checksum(bytes: Uint8Array): number {
  let sum = 0;
  for (const byte of bytes) {
    sum ^= byte;
    for (let i = 0; i < 8; i++) sum = sum & 1 ? (sum >> 1) ^ 0xa001 : sum >> 1;
  }
  return sum;
}
