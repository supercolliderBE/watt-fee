// SPDX-License-Identifier: AGPL-3.0-or-later
import { Motion } from "../physics/motion.ts";
import { Road, type RoadPoint, type Route } from "../route/route.ts";
import { ROLLING_RESISTANCE, surfaceAt, type Surface, type SurfaceList } from "../route/surface.ts";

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
  /** Whether a road that is not a loop starts again at its end, for a training program that is longer than the road. */
  isEndless = false;
  /** Can become known after the ride was made, when the map is there. */
  surfaces: SurfaceList;
  private motions: Motion[];
  private leftOverS = 0;
  /** How often each rider was sent back to the start. Always 0 on a loop. */
  private timesAgain: number[];

  constructor(route: Route, riders: { id: string; massKg: number }[]) {
    const segment = route.segments[0]!;
    const road = new Road(segment.points, segment.isLoop);
    this.road = road;
    this.surfaces = segment.surfaces ?? [];
    this.motions = riders.map(({ massKg }) => new Motion(massKg));
    this.timesAgain = riders.map(() => 0);
    const onRoadM = (i: number) => this.onRoadM(i);
    this.riders = riders.map(({ id }, i) => {
      const motion = this.motions[i]!;
      return {
        id,
        get position() {
          return { segmentId: segment.id, distanceM: road.isLoop ? motion.distanceM % road.lengthM : onRoadM(i), offsetM: 1.5 };
        },
        get speedMps() { return motion.speedMps; },
        get riddenM() { return motion.distanceM; },
      };
    });
  }

  /** A loop never ends. Other rides end when the first rider in the list is at the end of the road. */
  get isFinished(): boolean {
    return !this.road.isLoop && !this.isEndless && this.onRoadM(0) >= this.road.lengthM;
  }

  /** The number of the lap, or of the time that the first rider does this road. */
  get lap(): number {
    return this.road.isLoop ? Math.floor(this.riders[0]!.riddenM / this.road.lengthM) + 1 : this.timesAgain[0]! + 1;
  }

  /** Moves on by the time that really passed, in equal small steps. */
  advance(elapsedS: number): void {
    if (this.isPaused) return;
    this.leftOverS += elapsedS;
    while (this.leftOverS >= STEP_S && !this.isFinished) {
      this.leftOverS -= STEP_S;
      this.elapsedS += STEP_S;
      this.riders.forEach((rider, i) => {
        const motion = this.motions[i]!;
        motion.advance(STEP_S, rider.powerW ?? 0, this.roadAt(rider).gradientPercent, ROLLING_RESISTANCE[this.surfaceAt(rider)]);
        if (this.road.isLoop || this.onRoadM(i) < this.road.lengthM) return;
        if (this.isEndless) return void this.timesAgain[i]!++;
        motion.distanceM = (this.timesAgain[i]! + 1) * this.road.lengthM;
        motion.speedMps = 0;
      });
    }
  }

  roadAt(rider: Rider): RoadPoint {
    return this.road.at(this.onRoadM(this.riders.indexOf(rider)));
  }

  surfaceAt(rider: Rider): Surface {
    return surfaceAt(this.surfaces, rider.position.distanceM);
  }

  /** From the start of the road, or over all laps on a loop. */
  private onRoadM(i: number): number {
    return this.motions[i]!.distanceM - this.timesAgain[i]! * this.road.lengthM;
  }

  /** Where to draw the rider: also counts time that is too short for a step, so movement is smooth. */
  shownDistanceM(rider: Rider): number {
    return this.onRoadM(this.riders.indexOf(rider)) + rider.speedMps * this.leftOverS;
  }
}
