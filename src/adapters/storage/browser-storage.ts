// SPDX-License-Identifier: AGPL-3.0-or-later
import { STEADY_POWER } from "../../core/estimated-power.ts";
import { cleanName, isProfile, type ProfileStore, type RiderProfile } from "../../core/profile.ts";

const KEY = "watt-fee.data";
const FORMAT_VERSION = 1;

/** Keeps the rider's settings in this browser, in the form that data.json will have (SPEC.md section 2). */
export class BrowserStorage implements ProfileStore {
  private storage: Pick<Storage, "getItem" | "setItem">;

  constructor(storage: Pick<Storage, "getItem" | "setItem">) {
    this.storage = storage;
  }

  load(): RiderProfile | undefined {
    const { profile } = this.read();
    return isProfile(profile) ? { name: cleanName(profile.name), riderKg: profile.riderKg, bikeKg: profile.bikeKg } : undefined;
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

  private saveIn(part: "profile" | "settings", values: Record<string, unknown>): void {
    const data = this.read();
    const known = typeof data[part] === "object" ? data[part] : {};
    this.storage.setItem(KEY, JSON.stringify({ version: FORMAT_VERSION, ...data, [part]: { ...known, ...values } }));
  }

  private read(): Record<string, unknown> {
    try {
      const data: unknown = JSON.parse(this.storage.getItem(KEY) ?? "{}");
      return typeof data === "object" && data !== null && !Array.isArray(data) ? { ...data } : {};
    } catch {
      return {}; // damaged or not allowed: the rider is asked again
    }
  }
}
