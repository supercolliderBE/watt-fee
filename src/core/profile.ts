// SPDX-License-Identifier: AGPL-3.0-or-later

/** The riders to choose from. It is only about the picture: the game never asks who somebody is. */
export const LOOKS = ["male", "female", "neutral"] as const;
export type Look = (typeof LOOKS)[number];

/** What the app remembers about the rider (SPEC.md 1.7). It never leaves their computer. */
export interface RiderProfile {
  /** Tells riders apart, also in a file. Only absent if it was saved before a name was asked. */
  name?: string | undefined;
  riderKg: number;
  bikeKg: number;
  /** The power that they can hold for about an hour. Training programs are a part of it. Absent if they do not know it. */
  ftpW?: number | undefined;
  /** Which rider they see on the road. Neutral if they never chose. */
  look?: Look | undefined;
}

export const LONGEST_NAME = 20;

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

/** Returns undefined if there is no usable name. */
export function cleanName(value: unknown): string | undefined {
  return typeof value === "string" ? value.trim().slice(0, LONGEST_NAME) || undefined : undefined;
}

export interface ProfileStore {
  /** Returns undefined if nothing usable was saved yet. */
  load(): RiderProfile | undefined;
  /** Throws if the browser does not allow saving. */
  save(profile: RiderProfile): void;
}
