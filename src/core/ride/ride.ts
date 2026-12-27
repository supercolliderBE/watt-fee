// SPDX-License-Identifier: AGPL-3.0-or-later
import { Motion } from "../physics/motion.ts";
import { Road, type RoadPoint, type Route } from "../route/route.ts";

const STEP_S = 0.01;

export interface RoutePosition {
  segmentId: string;
  /** From the start of the segment. */
  distanceM: number;
  /** To the right of the middle of the road. */
  offsetM: number;
}

export interface Rider {
  readonly id: string;
  /** What the rider is doing now. Absent when unknown, and then they coast. */
  powerW?: number;
  cadenceRpm?: number;
  readonly position: RoutePosition;
  readonly speedMps: number;
  /** Since the start of the ride, over all laps. */
  readonly riddenM: number;
}

/** A ride on a route. It knows nothing about the screen or the trainer. */
export class Ride {
  readonly road: Road;
  readonly riders: readonly Rider[];
  elapsedS = 0;
  /** While paused, time and riders stand still. Everyone goes on at the speed they had. */
  isPaused = false;
  private motions: Motion[];
  private leftOverS = 0;

  constructor(route: Route, riders: { id: string; massKg: number }[]) {
    const segment = route.segments[0]!;
    const road = new Road(segment.points);
    this.road = road;
    this.motions = riders.map(({ massKg }) => new Motion(massKg));
    this.riders = riders.map(({ id }, i) => {
      const motion = this.motions[i]!;
      return {
        id,
        get position() {
          return { segmentId: segment.id, distanceM: motion.distanceM % road.lengthM, offsetM: 1.5 };
        },
        get speedMps() { return motion.speedMps; },
        get riddenM() { return motion.distanceM; },
      };
    });
  }

  /** Moves on by the time that really passed, in equal small steps. */
  advance(elapsedS: number): void {
    if (this.isPaused) return;
    this.leftOverS += elapsedS;
    while (this.leftOverS >= STEP_S) {
      this.leftOverS -= STEP_S;
      this.elapsedS += STEP_S;
      this.riders.forEach((rider, i) => {
        this.motions[i]!.advance(STEP_S, rider.powerW ?? 0, this.roadAt(rider).gradientPercent);
      });
    }
  }

  roadAt(rider: Rider): RoadPoint {
    return this.road.at(rider.riddenM);
  }

  /** Where to draw the rider: also counts time that is too short for a step, so movement is smooth. */
  shownDistanceM(rider: Rider): number {
    return rider.riddenM + rider.speedMps * this.leftOverS;
  }
}
