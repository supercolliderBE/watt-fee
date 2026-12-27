// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Road } from "./route.ts";

const SMALLEST_CLIMB_M = 10; // less height than this is only a bump
const DIP_M = 3; // a climb ends when the road goes down by more than this
const FOOT_M = 1; // a climb starts once the road has risen this much, not on the flat before it

/** Height gained and climbs on a road. On a loop, distances may be longer than one lap. */
export class Elevation {
  readonly climbPerLapM: number;
  /** Height gained from the start to each sample, and to the end of the lap. */
  private gained: number[] = [0];
  readonly climbs: { startM: number; lengthM: number }[] = [];
  private road: Road;

  /** `isBack` is for riding the road from its end to its start. Then all distances are from the end. */
  constructor(road: Road, isBack = false) {
    this.road = road;
    const heights = road.samples.map((sample) => sample.height);
    if (isBack) heights.reverse();
    const count = heights.length;
    const steps = road.isLoop ? count : count - 1;
    for (let i = 0; i < steps; i++) this.gained.push(this.gained[i]! + Math.max(0, heights[(i + 1) % count]! - heights[i]!));
    this.climbPerLapM = this.gained[steps]!;

    // On a loop, go round once from the lowest point, so that no climb is cut in two by the start line.
    const lowest = road.isLoop ? heights.indexOf(heights.reduce((a, b) => Math.min(a, b))) : 0;
    const heightAt = (i: number) => heights[(lowest + i) % count]!;
    const spacingM = road.lengthM / steps;
    let [low, high] = [0, 0];
    for (let i = 1; i <= steps; i++) {
      if (heightAt(i) > heightAt(high)) high = i;
      const isOver = heightAt(high) - heightAt(i) > DIP_M || (!road.isLoop && i === steps);
      if (isOver && heightAt(high) - heightAt(low) >= SMALLEST_CLIMB_M) {
        let foot = low;
        while (heightAt(foot) < heightAt(low) + FOOT_M) foot++;
        this.climbs.push({ startM: ((lowest + foot) % count) * spacingM, lengthM: (high - foot) * spacingM });
      }
      if (isOver || heightAt(i) < heightAt(low)) low = high = i;
    }
  }

  /** Height gained after riding this far from the start. */
  gainedM(distanceM: number): number {
    const laps = Math.floor(distanceM / this.road.lengthM);
    const exact = (distanceM / this.road.lengthM - laps) * (this.gained.length - 1);
    const i = Math.floor(exact);
    const from = this.gained[i]!;
    return laps * this.climbPerLapM + from + ((this.gained[i + 1] ?? from) - from) * (exact - i);
  }

  /** Distance to the top of the climb that the rider is on, or undefined between climbs. */
  toTopM(distanceM: number): number | undefined {
    for (const { startM, lengthM } of this.climbs) {
      const lapM = this.road.lengthM;
      const onClimbM = this.road.isLoop ? (((distanceM - startM) % lapM) + lapM) % lapM : distanceM - startM;
      if (onClimbM >= 0 && onClimbM < lengthM) return lengthM - onClimbM;
    }
    return undefined;
  }
}
