// SPDX-License-Identifier: AGPL-3.0-or-later
import { Motion } from "../physics/motion.ts";
import { Road, type RoadPoint, type Route } from "../route/route.ts";
import { reversed, type TurningPlace } from "../route/turning-place.ts";
import { BendSpeed } from "./bend-speed.ts";
import { ROLLING_RESISTANCE, surfaceAt, type Surface, type SurfaceList } from "../route/surface.ts";

const STEP_S = 0.01;
const ROUNDABOUT_MPS = 6.5;
const BRAKES_MPS2 = 1.6; // gently
const FIRM_BRAKES_MPS2 = 4; // after a sprint to the finish

export interface RoutePosition {
  segmentId: string;
  /** From the start of the segment. */
  distanceM: number;
  /** Whether the rider goes from the end to the start. */
  isBack: boolean;
  /** To the right of the middle of the road, as the rider sees it. */
  /** To the right of the middle of the road; less than 0 where people ride on the left. */
  offsetM: number;
}

export interface Rider {
  readonly id: string;
  /** What the rider is doing now. Absent when unknown, and then they coast. */
  powerW?: number;
  cadenceRpm?: number;
  readonly position: RoutePosition;
  readonly speedMps: number;
  /** Since the start of the ride, over all laps, and with the way over roundabouts. */
  readonly riddenM: number;
}

/** A ride on a route. It knows nothing about the screen or the trainer. */
export class Ride {
  readonly road: Road;
  readonly riders: readonly Rider[];
  elapsedS = 0;
  /** While paused, time and riders stand still. Everyone goes on at the speed they had. */
  isPaused = false;
  /** Whether the end of the road is not the finish, because a training program is longer than the road. */
  isEndless = false;
  /** Can become known after the ride was made, when the map is there. */
  surfaces: SurfaceList;
  private motions: Motion[];
  private leftOverS = 0;
  private finishedLap: number | undefined;
  private bends: BendSpeed;
  /** What each rider is doing now: the way there or the way back, which started after `fromM`. On a loop, this never changes. */
  private legs: { count: number; fromM: number; isTurning: boolean }[];

  /** `keepsLeft` is for countries where people ride on the left. */
  constructor(route: Route, riders: { id: string; massKg: number }[], keepsLeft = false) {
    const segment = route.segments[0]!;
    const road = new Road(segment.points, segment.isLoop, keepsLeft ? -1 : 1);
    this.road = road;
    this.bends = new BendSpeed(road);
    this.surfaces = segment.surfaces ?? [];
    this.motions = riders.map(({ massKg }) => new Motion(massKg));
    this.legs = riders.map(() => ({ count: 0, fromM: 0, isTurning: false }));
    const onRoad = (i: number) => {
      const legM = Math.min(road.lengthM, this.onLegM(i));
      const isBack = this.isBack(i);
      return { distanceM: isBack ? road.lengthM - legM : legM, isBack };
    };
    this.riders = riders.map(({ id }, i) => {
      const motion = this.motions[i]!;
      return {
        id,
        get position() {
          return { segmentId: segment.id, ...(road.isLoop ? { distanceM: motion.distanceM % road.lengthM, isBack: false } : onRoad(i)), offsetM: 1.5 * road.side };
        },
        get speedMps() { return motion.speedMps; },
        get riddenM() { return motion.distanceM; },
      };
    });
  }

  /**
   * Whether the first rider came to the end of the road, or to its start after riding back, without a training program that goes on.
   * Nobody stops there: riders go round the roundabout and ride back. A loop has no finish.
   */
  get isFinished(): boolean {
    return this.finishedLap !== undefined;
  }

  /** Whether the first rider just finished, and is on the way over the roundabout. */
  get hasJustFinished(): boolean {
    return this.isTurning && this.finishedLap === this.lap;
  }

  /** Whether the first rider is past the end of the road, to turn round. */
  get isTurning(): boolean {
    return this.legs[0]!.isTurning;
  }

  /** The number of the lap, or of the time that the first rider does this road, there or back. */
  get lap(): number {
    return this.road.isLoop ? Math.floor(this.riders[0]!.riddenM / this.road.lengthM) + 1 : this.legs[0]!.count + 1;
  }

  /** Moves on by the time that really passed, in equal small steps. */
  advance(elapsedS: number): void {
    if (this.isPaused) return;
    this.leftOverS += elapsedS;
    while (this.leftOverS >= STEP_S) {
      this.leftOverS -= STEP_S;
      this.elapsedS += STEP_S;
      this.riders.forEach((rider, i) => {
        const motion = this.motions[i]!;
        motion.advance(STEP_S, rider.powerW ?? 0, this.roadAt(rider).gradientPercent, ROLLING_RESISTANCE[this.surfaceAt(rider)]);
        // Riders brake for bends by themselves: there are no brakes to pull on a trainer.
        if (!this.legs[i]!.isTurning) motion.speedMps = Math.min(motion.speedMps, this.bends.at(rider.position.distanceM, rider.position.isBack));
        if (!this.road.isLoop) this.guide(i);
      });
    }
  }

  /** Lets a rider brake before a roundabout, and turn round at the end of the road. */
  private guide(i: number): void {
    const [motion, leg, { lengthM }] = [this.motions[i]!, this.legs[i]!, this.road];
    const turn = this.turnAfter(leg.count);
    const pastM = this.onLegM(i) - lengthM;
    if (pastM >= 0 && !leg.isTurning) {
      if (i === 0 && !this.isEndless) this.finishedLap ??= this.lap;
      leg.isTurning = true;
    }
    if (pastM >= turn.lengthM) {
      this.legs[i] = { count: leg.count + 1, fromM: leg.fromM + lengthM + turn.lengthM, isTurning: false };
      return;
    }
    if (!this.isEndless && !this.isFinished && !leg.isTurning) return; // nobody brakes before a finish
    const brakes = i === 0 && this.hasJustFinished ? FIRM_BRAKES_MPS2 : BRAKES_MPS2;
    if (turn.isBend(pastM)) motion.speedMps = Math.min(motion.speedMps, ROUNDABOUT_MPS);
    else if (pastM < turn.bendFromM) motion.speedMps = Math.min(motion.speedMps, Math.sqrt(ROUNDABOUT_MPS ** 2 + 2 * brakes * (turn.bendFromM - pastM)));
  }

  /** The road where the rider is, as the rider sees it: on the way back, a descent is a climb. `aheadM` is for looking ahead, or back if it is less than 0. */
  roadAt(rider: Rider, aheadM = 0): RoadPoint {
    const i = this.riders.indexOf(rider);
    const legM = this.onLegM(i) + aheadM;
    if (this.road.isLoop) return this.road.at(legM);
    const { lengthM } = this.road;
    const { count } = this.legs[i]!;
    const turn = this.turnAfter(count);
    if (legM < 0 && count > 0) {
      const before = this.turnAfter(count - 1);
      return before.at(before.lengthM + legM);
    }
    if (legM > lengthM + turn.lengthM) return this.onWay(count + 1, legM - lengthM - turn.lengthM);
    return legM > lengthM ? turn.at(legM - lengthM) : this.onWay(count, legM);
  }

  /** The same, but it also counts time that is too short for a step, so that movement is smooth. */
  shownAt(rider: Rider, aheadM = 0): RoadPoint {
    return this.roadAt(rider, aheadM + rider.speedMps * this.leftOverS);
  }

  /** How far the rider rode, as `shownAt` shows it. */
  shownDistanceM(rider: Rider): number {
    return rider.riddenM + rider.speedMps * this.leftOverS;
  }

  surfaceAt(rider: Rider): Surface {
    return surfaceAt(this.surfaces, rider.position.distanceM);
  }

  /** Every second time, the road goes back. */
  private onWay(count: number, distanceM: number): RoadPoint {
    return count % 2 ? reversed(this.road.at(this.road.lengthM - distanceM)) : this.road.at(distanceM);
  }

  private turnAfter(count: number): TurningPlace {
    return this.road.turns![count % 2 ? 0 : 1];
  }

  private isBack = (i: number): boolean => this.legs[i]!.count % 2 === 1;

  /** Since the rider started on the way there or the way back. On a loop, over all laps. */
  private onLegM(i: number): number {
    return this.motions[i]!.distanceM - this.legs[i]!.fromM;
  }
}
