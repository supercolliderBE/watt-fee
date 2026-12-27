// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Surface } from "./route/surface.ts";

export interface TrainerReading {
  timestamp: number; // ms
  powerW?: number;
  cadenceRpm?: number;
  speedKmh?: number; // trainer's own figure, for display only
  heartRateBpm?: number;
}

export interface TrainerCapabilities {
  targetPower: boolean;
  resistance: boolean;
  simulation: boolean;
  /** Whether it can imitate cobbles and gravel. */
  roadFeel?: boolean;
  powerRange?: { min: number; max: number; step: number };
  resistanceRange?: { min: number; max: number; step: number };
}

export type ConnectionState = "disconnected" | "connecting" | "connected" | "reconnecting";

/** Every trainer, real or simulated. The on... methods return a function that stops the updates. */
export interface Trainer {
  readonly name: string;
  readonly state: ConnectionState;
  readonly capabilities: TrainerCapabilities;
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  setTargetPower(watts: number): Promise<void>;
  setResistance(level: number): Promise<void>;
  setGradient(percent: number): Promise<void>;
  /** Only if it has `roadFeel`. Tarmac switches it off, and so does release(). */
  setRoadFeel?(surface: Surface, percent: number): Promise<void>;
  setRider?(riderKg: number, bikeKg: number): Promise<void>;
  release(): Promise<void>; // return to an easy, safe load
  onReading(cb: (r: TrainerReading) => void): () => void;
  onStateChange(cb: (s: ConnectionState) => void): () => void;
}

/** A device that only measures. */
export type Sensor = Pick<Trainer, "name" | "state" | "connect" | "disconnect" | "onReading" | "onStateChange">;

/** The app's own safety limits (SPEC.md 3.6). */
export const LIMITS = {
  powerW: { min: 0, max: 400 },
  gradientPercent: { min: -10, max: 15 },
  resistancePercent: { min: 0, max: 50 }, // not in the spec: a cautious start, as this mode has no automatic release
};

/** Of what a trainer can do. 50 % is said to feel intense already, and 100 % might damage it. */
export const MOST_ROAD_FEEL_PERCENT = 40;

export const clamp = (value: number, { min, max }: { min: number; max: number }): number =>
  Math.min(max, Math.max(min, value));

/** Used until the rider profile exists (SPEC.md 1.7). */
export const DEFAULT_WEIGHT = { riderKg: 75, bikeKg: 8 };

/** What a trainer says about the last command it received. */
export interface CommandStatus {
  accepted: boolean;
  gradientPercent?: number;
  targetPowerW?: number;
  resistancePercent?: number;
}
