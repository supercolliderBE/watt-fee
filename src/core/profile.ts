// SPDX-License-Identifier: AGPL-3.0-or-later

/** What the app remembers about the rider (SPEC.md 1.7). It never leaves their computer. */
export interface RiderProfile {
  riderKg: number;
  bikeKg: number;
}

/** Wide limits, only to catch typing mistakes. */
export const PROFILE_LIMITS = {
  riderKg: { min: 25, max: 250 },
  bikeKg: { min: 3, max: 50 },
};

export function isProfile(value: unknown): value is RiderProfile {
  if (typeof value !== "object" || value === null) return false;
  const fields = value as Record<string, unknown>;
  return Object.entries(PROFILE_LIMITS).every(([name, { min, max }]) => {
    const field = fields[name];
    return typeof field === "number" && field >= min && field <= max;
  });
}

export interface ProfileStore {
  /** Returns undefined if nothing usable was saved yet. */
  load(): RiderProfile | undefined;
  /** Throws if the browser does not allow saving. */
  save(profile: RiderProfile): void;
}
