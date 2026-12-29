// SPDX-License-Identifier: AGPL-3.0-or-later
import { isProfile } from "../../core/profile.ts";

// The same rider can have data in more places: in the app, in a browser and in a folder. This makes one of them.
// `changed` has the time at which each setting was last changed, such as {"profile.riderKg": 1798380000000}.

export type Data = Record<string, unknown>;

/** `done` has the training rides that were finished. `removed` tells which routes, rides and programs were deleted, or they would come back from another place. */
const PARTS = ["profile", "settings", "done", "removed"] as const;

export const isObject = (value: unknown): value is Data => typeof value === "object" && value !== null && !Array.isArray(value);
const partOf = (data: Data, part: string): Data => (isObject(data[part]) ? data[part] : {});

/** Whether two values are the same, in whatever order their fields are. */
export const isSame = (a: unknown, b: unknown): boolean => sorted(a) === sorted(b);
const sorted = (value: unknown): string | undefined => JSON.stringify(value, (_, inner: unknown) =>
  isObject(inner) ? Object.fromEntries(Object.entries(inner).sort(([a], [b]) => (a < b ? -1 : 1))) : inner);

/** Writes down which settings are different from before, and when that was. */
export function withTimes(before: Data, after: Data, now: number): Data {
  const changed = { ...partOf(after, "changed") };
  for (const part of PARTS) {
    const [old, made] = [partOf(before, part), partOf(after, part)];
    for (const name of new Set([...Object.keys(old), ...Object.keys(made)])) if (!isSame(old[name], made[name])) changed[`${part}.${name}`] = now;
  }
  return Object.keys(changed).length > 0 ? { ...after, changed } : after;
}

const timesOf = (data: Data) => new Map(Object.entries(partOf(data, "changed")).filter((entry): entry is [string, number] => Number.isFinite(entry[1])));

/** For each setting the newest counts, or that of `there` if nobody knows. No training program is lost, unless it was deleted. */
export function merged(here: Data, there: Data): Data {
  const [timesHere, timesThere] = [timesOf(here), timesOf(there)];
  const names = [...new Set([...timesHere.keys(), ...timesThere.keys()])];
  const made: Data = { ...here, ...there };
  if (names.length > 0) made.changed = Object.fromEntries(names.map((name) => [name, Math.max(timesHere.get(name) ?? 0, timesThere.get(name) ?? 0)]));
  for (const part of PARTS) {
    const [a, b] = [partOf(here, part), partOf(there, part)];
    const known = new Set([...Object.keys(a), ...Object.keys(b)]);
    if (known.size === 0) continue;
    made[part] = Object.fromEntries([...known].flatMap((name) => {
      const [timeA, timeB] = [timesHere.get(`${part}.${name}`) ?? 0, timesThere.get(`${part}.${name}`) ?? 0];
      const from = timeA > timeB || (timeA === timeB && !(name in b)) ? a : b;
      return name in from ? [[name, from[name]]] : []; // the newest change can be that it was taken away
    }));
  }
  if (!isProfile(made.profile) && isProfile(here.profile)) made.profile = here.profile;
  const programs = new Map<unknown, unknown>();
  for (const program of [there, here].flatMap(({ workouts }) => (Array.isArray(workouts) ? workouts : []) as unknown[])) {
    const id = isObject(program) && typeof program.id === "string" ? program.id : JSON.stringify(program);
    if (!programs.has(id) && !isRemoved(made, id)) programs.set(id, program);
  }
  if (programs.size > 0 || made.workouts) made.workouts = [...programs.values()];
  return made;
}

/** Whether a route, ride or program was deleted. */
export const isRemoved = (data: Data, id: string): boolean => {
  const removed = partOf(data, "removed");
  return Object.hasOwn(removed, id) && Boolean(removed[id]);
};
