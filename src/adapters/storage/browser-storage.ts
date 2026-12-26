// SPDX-License-Identifier: AGPL-3.0-or-later
import { isProfile, type ProfileStore, type RiderProfile } from "../../core/profile.ts";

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
    return isProfile(profile) ? { riderKg: profile.riderKg, bikeKg: profile.bikeKg } : undefined;
  }

  /** Keeps everything it does not know, because a newer version of the app may have saved it. */
  save(profile: RiderProfile): void {
    const data = this.read();
    const known = typeof data.profile === "object" ? data.profile : {};
    this.storage.setItem(KEY, JSON.stringify({ version: FORMAT_VERSION, ...data, profile: { ...known, ...profile } }));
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
