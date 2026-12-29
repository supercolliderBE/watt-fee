// SPDX-License-Identifier: AGPL-3.0-or-later
import { STEADY_POWER } from "../../core/estimated-power.ts";
import { isWeather, type WeatherChoice } from "../../core/ride/weather.ts";
import { isTimeOfDay, type TimeOfDay } from "../../core/ride/day.ts";
import { FTP_W, isWorkout, type Workout } from "../../core/workout/workout.ts";
import { isObject, isRemoved, withTimes } from "./merge.ts";
import { cleanName, isProfile, LOOKS, type ProfileStore, type RiderProfile } from "../../core/profile.ts";

const KEY = "watt-fee.data";
const FORMAT_VERSION = 1;

/** The training programs in saved data. A newer version of the app may have saved something else as well. */
export const workoutsIn = ({ workouts }: Record<string, unknown>): Workout[] => (Array.isArray(workouts) ? workouts.filter(isWorkout) : []);

/** Keeps the rider's settings in this browser, in the form that data.json will have (SPEC.md section 2). */
export class BrowserStorage implements ProfileStore {
  private storage: Pick<Storage, "getItem" | "setItem">;

  private key: string;

  constructor(storage: Pick<Storage, "getItem" | "setItem">, key = KEY) {
    this.storage = storage;
    this.key = key;
  }

  load(): RiderProfile | undefined {
    const { profile } = this.read();
    return isProfile(profile) ? { name: cleanName(profile.name), riderKg: profile.riderKg, bikeKg: profile.bikeKg, ftpW: this.loadFtp(), look: LOOKS.find((look) => look === profile.look) } : undefined;
  }

  /** Keeps everything it does not know, because a newer version of the app may have saved it. */
  save(profile: RiderProfile): void {
    this.saveIn("profile", { ...profile });
  }

  /** How much of each hill the trainer lets the rider feel, from 0 to 1. */
  loadHillFeel(): number | undefined {
    const settings = this.read().settings as { hillFeel?: unknown } | null | undefined;
    const feel = settings?.hillFeel;
    return typeof feel === "number" && feel >= 0 && feel <= 1 ? feel : undefined;
  }

  saveHillFeel(feel: number): void {
    this.saveIn("settings", { hillFeel: feel });
  }

  /** How much of a rough road the trainer lets the rider feel, from 0 to 1. */
  loadRoadFeel(): number | undefined {
    const settings = this.read().settings as { roadFeel?: unknown } | null | undefined;
    const feel = settings?.roadFeel;
    return typeof feel === "number" && feel >= 0 && feel <= 1 ? feel : undefined;
  }

  saveRoadFeel(feel: number): void {
    this.saveIn("settings", { roadFeel: feel });
  }

  loadTimeOfDay(): TimeOfDay | undefined {
    const time = (this.read().settings as { timeOfDay?: unknown } | null | undefined)?.timeOfDay;
    return isTimeOfDay(time) ? time : undefined;
  }

  saveTimeOfDay(time: TimeOfDay): void {
    this.saveIn("settings", { timeOfDay: time });
  }

  loadWeather(): WeatherChoice | undefined {
    const weather = (this.read().settings as { weather?: unknown } | null | undefined)?.weather;
    return isWeather(weather) ? weather : undefined;
  }

  saveWeather(weather: WeatherChoice): void {
    this.saveIn("settings", { weather });
  }

  /** How loud the game is, from 0 to 1. */
  loadVolume(): number | undefined {
    const settings = this.read().settings as { volume?: unknown } | null | undefined;
    const volume = settings?.volume;
    return typeof volume === "number" && volume >= 0 && volume <= 1 ? volume : undefined;
  }

  saveVolume(volume: number): void {
    this.saveIn("settings", { volume });
  }

  /** What riding steadily takes this rider in watts, to estimate power that is not measured. */
  loadSteadyPower(): number | undefined {
    const settings = this.read().settings as { steadyPowerW?: unknown } | null | undefined;
    const watts = settings?.steadyPowerW;
    return typeof watts === "number" && watts >= STEADY_POWER.min && watts <= STEADY_POWER.max ? watts : undefined;
  }

  saveSteadyPower(watts: number): void {
    this.saveIn("settings", { steadyPowerW: watts });
  }

  /** The route that was ridden last. */
  loadRouteId(): string | undefined {
    const settings = this.read().settings as { routeId?: unknown } | null | undefined;
    return typeof settings?.routeId === "string" ? settings.routeId : undefined;
  }

  saveRouteId(id: string): void {
    this.saveIn("settings", { routeId: id });
  }

  /** The power that the rider can hold for about an hour. */
  loadFtp(): number | undefined {
    const ftpW = (this.read().profile as { ftpW?: unknown } | null | undefined)?.ftpW;
    return typeof ftpW === "number" && ftpW >= FTP_W.min && ftpW <= FTP_W.max ? ftpW : undefined;
  }

  saveFtp(watts: number): void {
    this.saveIn("profile", { ftpW: watts });
  }

  loadWorkouts(): Workout[] {
    return workoutsIn(this.read());
  }

  saveWorkout(workout: Workout): void {
    this.write({ workouts: [...this.savedWorkouts(), workout] });
  }

  removeWorkout(id: string): void {
    this.write({ workouts: this.savedWorkouts().filter((saved) => (saved as Workout | null)?.id !== id) });
    this.markRemoved(id, true);
  }

  /** Remembers that a route, ride or program was deleted, or came back. `by` can be the rider who has it now. */
  markRemoved(id: string, by: boolean | string): void {
    if (by === false && !isRemoved(this.read(), id)) return;
    this.saveIn("removed", { [id]: by });
  }

  /** The training program that the rider is doing. */
  loadWorkoutId(): string | undefined {
    const settings = this.read().settings as { workoutId?: unknown } | null | undefined;
    return typeof settings?.workoutId === "string" ? settings.workoutId : undefined;
  }

  saveWorkoutId(id: string | undefined): void {
    this.saveIn("settings", { workoutId: id });
  }

  /** The ids of the rides in training collections that the rider has done. */
  loadDone(): Set<string> {
    return new Set(this.loadDoneAt().keys());
  }

  /** The same, with when each was done, in milliseconds since 1970. */
  loadDoneAt(): Map<string, number> {
    const { done } = this.read();
    return new Map(isObject(done) ? Object.entries(done).filter((entry): entry is [string, number] => typeof entry[1] === "number") : []);
  }

  /** The id of the training collection that the rider follows. Empty if they stopped, and undefined if they never chose. */
  loadTrainingId(): string | undefined {
    const settings = this.read().settings as { trainingId?: unknown } | null | undefined;
    return typeof settings?.trainingId === "string" ? settings.trainingId : undefined;
  }

  saveTrainingId(id: string): void {
    this.saveIn("settings", { trainingId: id });
  }

  /** Marks rides as done, or takes that back. */
  saveDone(ids: string[], isDone: boolean): void {
    this.saveIn("done", Object.fromEntries(ids.map((id) => [id, isDone ? Date.now() : undefined])));
  }

  /** Tells whose data this is, also on another computer. Random, so it says nothing about the rider. */
  loadRiderId(): string | undefined {
    const { riderId } = this.read();
    return typeof riderId === "string" ? riderId : undefined;
  }

  saveRiderId(id: string): void {
    this.write({ riderId: id });
  }

  /** Everything, also what this version does not know. */
  loadAll(): Record<string, unknown> {
    return this.read();
  }

  /** Replaces everything by what `merged` made. */
  replaceAll(data: Record<string, unknown>): void {
    this.storage.setItem(this.key, JSON.stringify(data));
  }

  /** Adds what was saved in another browser. Its profile and settings win. No training program is lost, and none is added twice. */
  addAll(other: Record<string, unknown>): void {
    const here = this.read();
    if (!here.profile) {
      const removed = { ...(isObject(other.removed) ? other.removed : {}) };
      delete removed.rider;
      this.replaceAll({ version: FORMAT_VERSION, ...other, removed }); // with the times of its changes
      return this.saveIn("removed", { rider: false }); // also if they were removed from the shared folder before
    }
    const known = this.savedWorkouts();
    const isNew = ({ id }: Workout) => !known.some((saved) => (saved as Workout | null)?.id === id);
    const both = (part: unknown, otherPart: unknown) => ({ ...(isObject(part) ? part : {}), ...(isObject(otherPart) ? otherPart : {}) });
    const { changed: _, removed: __, ...rest } = other;
    this.write({
      ...rest,
      profile: both(here.profile, isProfile(other.profile) ? other.profile : undefined),
      settings: both(here.settings, other.settings),
      ...((here.done || other.done) !== undefined && { done: both(here.done, other.done) }),
      workouts: [...known, ...workoutsIn(other).filter(isNew)],
    });
    for (const { id } of workoutsIn(other)) this.markRemoved(id, false);
  }

  private savedWorkouts(): unknown[] {
    const { workouts } = this.read();
    return Array.isArray(workouts) ? workouts : [];
  }

  private saveIn(part: "profile" | "settings" | "done" | "removed", values: Record<string, unknown>): void {
    const known = this.read()[part];
    this.write({ [part]: { ...(typeof known === "object" ? known : {}), ...values } });
  }

  private write(parts: Record<string, unknown>): void {
    const before = this.read();
    this.storage.setItem(this.key, JSON.stringify(withTimes(before, { version: FORMAT_VERSION, ...before, ...parts }, Date.now())));
  }

  private read(): Record<string, unknown> {
    try {
      const data: unknown = JSON.parse(this.storage.getItem(this.key) ?? "{}");
      return typeof data === "object" && data !== null && !Array.isArray(data) ? { ...data } : {};
    } catch {
      return {}; // damaged or not allowed: the rider is asked again
    }
  }
}
