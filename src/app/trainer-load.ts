// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Surface } from "../core/route/surface.ts";
import type { Setup } from "./devices.ts";

const STEADY_PERCENT = 1; // like an almost flat road, so that gears can set any power

/** Everything that decides what the trainer has to do now. */
export interface Moment {
  /** Before the first push of the pedals the trainer is left alone. */
  hasStarted: boolean;
  /** The rider paused, or the training program waits for them. */
  isWaiting: boolean;
  isFinished: boolean;
  gradientPercent: number;
  surface: Surface;
  speedMps: number;
  /** What the training program asks for, if there is one. */
  program: { targetW: number | undefined; isSteady: boolean; isTest: boolean } | undefined;
}

/** Sets the load of the trainer. Call it for each picture: it sends only what is new. Returns the power that the trainer has to hold, if any. */
export function setLoad({ trainer, hills, target, roadFeel }: Setup, { hasStarted, isWaiting, isFinished, gradientPercent, surface, speedMps, program }: Moment, now: number): number | undefined {
  const { simulation: hasHills, targetPower: canHold } = trainer.capabilities;
  const targetW = isWaiting || hills.isReleased || !canHold ? undefined : program?.targetW;
  if (!hasStarted || trainer.state !== "connected") return targetW;
  if (targetW !== undefined) target.hold(targetW);
  else {
    target.letGo();
    // In a 20-minute test every rider gets the same easy slope, however strong they want to feel the hills.
    const isSteady = !isWaiting && program?.isSteady;
    if (hasHills) hills.update(isWaiting || isFinished ? 0 : isSteady ? STEADY_PERCENT : gradientPercent, now, isSteady ? 1 : undefined);
  }
  // Never while the trainer holds a power, and never while the rider asked for easy pedalling.
  roadFeel.update(targetW !== undefined || program?.isTest || isWaiting || hills.isReleased || isFinished ? "tarmac" : surface, speedMps);
  return targetW;
}

/** The same in words. */
export const describeLoad = ({ hills }: Setup, targetW: number | undefined): string =>
  targetW !== undefined ? `holds ${targetW} W for your training program` : hills.isReleased ? "released, easy pedalling" : `hill on the trainer ${hills.trainerPercent.toFixed(1)} %`;
