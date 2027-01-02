// SPDX-License-Identifier: AGPL-3.0-or-later
import { MOST_STEPS, WorkoutProblem, type Workout, type WorkoutStep } from "../../core/workout/workout.ts";
import type { ReadWorkout } from "./workout-file.ts";

// Numbers from the public FIT profile.
const FILE_ID = 0, WORKOUT = 26, WORKOUT_STEP = 27;
const FILE_IS_WORKOUT = 5;
const RUNNING = 1;
const TIME = 0, REPEAT = 6, REPETITION_TIME = 28;
const CADENCE = 3, POWER = [4, 7, 8, 9, 10];
/** The middle of the seven usual power zones, for steps that name only a zone. */
const ZONES = [0.5, 0.65, 0.83, 0.98, 1.13, 1.35, 1.6];

type Fields = Map<number, number | string>;

export const isFit = (bytes: Uint8Array): boolean => String.fromCharCode(...bytes.subarray(8, 12)) === ".FIT";

/** Reads a training program in the FIT format, which Garmin and Wahoo devices use. */
export function readFitWorkout(bytes: Uint8Array): ReadWorkout {
  let messages: { kind: number; fields: Fields }[];
  try {
    messages = readMessages(bytes);
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    throw new WorkoutProblem("This FIT file is damaged or not complete. Download it again.");
  }
  const type = messages.find(({ kind }) => kind === FILE_ID)?.fields.get(0);
  if (type !== undefined && type !== FILE_IS_WORKOUT) throw new WorkoutProblem("This FIT file is not a training program, but for example a recorded ride. Download the planned workout instead.");
  const about = messages.find(({ kind }) => kind === WORKOUT)?.fields;
  if (about?.get(4) === RUNNING) throw new WorkoutProblem("This program is for running. Only cycling programs work here.");

  const made: { step: WorkoutStep; text: string | undefined }[] = [];
  const startOf: number[] = []; // where each step of the file begins in `made`
  for (const { fields } of messages.filter(({ kind }) => kind === WORKOUT_STEP)) {
    const number = (field: number) => {
      const value = fields.get(field);
      return typeof value === "number" ? value : undefined;
    };
    startOf.push(made.length);
    const [duration, amount = 0] = [number(1), number(2)];
    if (duration === REPEAT) {
      const again = made.slice(startOf[amount] ?? made.length);
      if (again.length === 0) continue; // points at nothing, and could ask for that billions of times
      const times = (number(4) ?? 1) - 1; // they are there once already
      if (made.length + again.length * times > MOST_STEPS) throw new WorkoutProblem("This training program has too many steps.");
      for (let i = 0; i < times; i++) made.push(...again);
      continue;
    }
    if (duration !== TIME && duration !== REPETITION_TIME) throw new WorkoutProblem(`Step ${startOf.length} of this program has no fixed time, for example because it lasts until you press the lap button. Give it a time on your training website, and download it again.`);
    const durationS = Math.round(amount / 1000);
    if (durationS < 1) continue;
    const power = targetOf(number(3), number(4), number(5), number(6), POWER) ?? targetOf(number(19), number(20), number(21), number(22), POWER);
    const cadence = targetOf(number(3), number(4), number(5), number(6), [CADENCE]) ?? targetOf(number(19), number(20), number(21), number(22), [CADENCE]);
    const text = fields.get(8) || fields.get(0);
    made.push({
      step: { durationS, ...(power && { power: powerOf(power) }), ...(cadence?.middle && { cadenceRpm: cadence.middle }) },
      text: typeof text === "string" ? text : undefined,
    });
  }
  let atS = 0;
  const cues: Workout["cues"] = [];
  for (const { step, text } of made) {
    if (text) cues.push({ atS, text });
    atS += step.durationS;
  }
  const name = about?.get(8);
  return { name: typeof name === "string" ? name : undefined, steps: made.map(({ step }) => step), cues };
}

/** The target of a step, if it is one of these kinds: the middle of its range, or a zone. */
function targetOf(kind: number | undefined, zone: number | undefined, low: number | undefined, high: number | undefined, kinds: number[]): { zone?: number; middle?: number } | undefined {
  if (kind === undefined || !kinds.includes(kind)) return undefined;
  if (zone) return { zone };
  const [from, to] = [low || high, high || low];
  return from && to ? { middle: Math.round((from + to) / 2) } : undefined;
}

/** Up to 1000 is a percentage of FTP. Above that it is watts, plus 1000. */
function powerOf({ zone, middle = 0 }: { zone?: number; middle?: number }): NonNullable<WorkoutStep["power"]> {
  const part = zone ? ZONES[Math.min(zone, ZONES.length) - 1]! : middle / 100;
  return !zone && middle > 1000 ? { from: middle - 1000, to: middle - 1000, isWatts: true } : { from: part, to: part };
}

/** Reads all messages. Throws a RangeError if the file stops too early. */
export function readMessages(bytes: Uint8Array): { kind: number; fields: Fields }[] {
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const shapes = new Map<number, { kind: number; isLittle: boolean; fields: { id: number; size: number; type: number }[]; otherBytes: number }>();
  const messages: { kind: number; fields: Fields }[] = [];
  let at = data.getUint8(0);
  const end = at + data.getUint32(4, true);
  if (end > bytes.length) throw new RangeError("The file is cut off");
  while (at < end) {
    const head = data.getUint8(at++);
    const isShort = (head & 0x80) !== 0; // has its time in the head, and holds data
    const id = isShort ? (head >> 5) & 3 : head & 15;
    if (!isShort && head & 0x40) {
      const isLittle = data.getUint8(at + 1) === 0;
      const kind = data.getUint16(at + 2, isLittle);
      const count = data.getUint8(at + 4);
      at += 5;
      const fields = Array.from({ length: count }, (_, i) => ({ id: data.getUint8(at + i * 3), size: data.getUint8(at + i * 3 + 1), type: data.getUint8(at + i * 3 + 2) })).filter(({ size }) => size > 0);
      at += count * 3;
      let otherBytes = 0; // fields that only the maker's app knows
      if (head & 0x20) {
        const others = data.getUint8(at++);
        for (let i = 0; i < others; i++) otherBytes += data.getUint8(at + i * 3 + 1);
        at += others * 3;
      }
      shapes.set(id, { kind, isLittle, fields, otherBytes });
      continue;
    }
    const shape = shapes.get(id);
    if (!shape) throw new RangeError("A message has no description");
    const fields: Fields = new Map();
    for (const field of shape.fields) {
      const value = readValue(data, at, field, shape.isLittle);
      if (value !== undefined) fields.set(field.id, value);
      at += field.size;
    }
    at += shape.otherBytes;
    messages.push({ kind: shape.kind, fields });
  }
  return messages;
}

/** Text, or a whole number without a sign. Undefined if it is empty, or a kind that programs do not need. */
function readValue(data: DataView, at: number, { size, type }: { size: number; type: number }, isLittle: boolean): number | string | undefined {
  if (type === 7) return new TextDecoder().decode(new Uint8Array(data.buffer, data.byteOffset + at, size)).split("\0")[0]!.trim() || undefined;
  if (size === 1) return data.getUint8(at) === 0xff ? undefined : data.getUint8(at);
  if (size === 2) return data.getUint16(at, isLittle) === 0xffff ? undefined : data.getUint16(at, isLittle);
  if (size === 4) return data.getUint32(at, isLittle) === 0xffffffff ? undefined : data.getUint32(at, isLittle);
  return undefined;
}
