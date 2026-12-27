// SPDX-License-Identifier: AGPL-3.0-or-later
import { DISPLAY_NAME } from "../core/name.ts";
import type { Ride } from "../core/ride/ride.ts";
import { Elevation } from "../core/route/elevation.ts";

export interface RideNumbers {
  hasStarted: boolean;
  /** Averaged, for reading. Absent when unknown, as is the heart rate. */
  powerW: number | undefined;
  heartRateBpm: number | undefined;
}

/** Shows the numbers of a ride over the 3D view. Returns a function that updates them. */
export function showRideScreen(root: HTMLElement, ride: Ride, routeName: string, riderName: string): (numbers: RideNumbers) => void {
  document.title = DISPLAY_NAME;
  const main = addPart(root, "card main");
  addPart(main, "rider").textContent = riderName;
  const power = addNumber(main, "W", { kind: "power" });
  const heartRate = addNumber(main, "bpm", { kind: "heart" });
  const cadence = addNumber(main, "rpm", { kind: "cadence" });
  const speed = addNumber(main, "km/h");
  const gradient = addNumber(main, "%");

  const bottom = addPart(root, "card route");
  const row = addPart(bottom, "row");
  const showLap = addNumber(row, "", { label: routeName });
  const time = addNumber(row, "", { label: "Time" });
  const ridden = addNumber(row, "km", { label: "Ridden" });
  const left = addNumber(row, "km", { label: "Left in lap" });
  const climbed = addNumber(row, "m", { label: "Climbed" });
  const climbLeft = addNumber(row, "m", { label: "Climb left in lap" });
  const toTop = addNumber(row, "m", { label: "To the top" });
  const profile = addPart(bottom, "profile");
  const note = addPart(root, "note");

  const { road } = ride;
  const elevation = new Elevation(road);
  const showPosition = drawProfile(profile, road.samples.map((sample) => sample.height));
  const rider = ride.riders[0]!;

  return ({ hasStarted, powerW, heartRateBpm }) => {
    const lapM = rider.position.distanceM;
    const gainedM = elevation.gainedM(rider.riddenM);
    const lap = Math.floor(rider.riddenM / road.lengthM) + 1;
    power(whole(powerW));
    heartRate(whole(heartRateBpm));
    cadence(whole(rider.cadenceRpm));
    speed((rider.speedMps * 3.6).toFixed(1));
    gradient((Math.round(ride.roadAt(rider).gradientPercent * 10) / 10 + 0).toFixed(1));
    time(clock(ride.elapsedS));
    ridden((rider.riddenM / 1000).toFixed(2));
    left(((road.lengthM - lapM) / 1000).toFixed(2));
    climbed(whole(gainedM));
    climbLeft(whole(lap * elevation.climbPerLapM - gainedM));
    toTop(whole(elevation.toTopM(lapM)));
    showPosition(lapM / road.lengthM);
    showLap(`Lap ${lap}`);
    note.hidden = hasStarted && !ride.isPaused;
    note.textContent = ride.isPaused ? "Paused" : "Start pedalling to begin";
  };
}

const whole = (value: number | undefined) => (value === undefined ? "–" : String(Math.round(value)));

function clock(elapsedS: number): string {
  const seconds = Math.floor(elapsedS);
  const two = (value: number) => String(value).padStart(2, "0");
  const minutes = Math.floor(seconds / 60);
  return minutes < 60 ? `${minutes}:${two(seconds % 60)}` : `${Math.floor(minutes / 60)}:${two(minutes % 60)}:${two(seconds % 60)}`;
}

function addPart(parent: HTMLElement, className: string, tag = "div"): HTMLElement {
  const part = document.createElement(tag);
  part.className = className;
  parent.append(part);
  return part;
}

/** Adds a number with its unit, and a label above it if there is one. Returns a function that changes it. */
function addNumber(parent: HTMLElement, unit: string, { label, kind = "" }: { label?: string; kind?: string } = {}): (text: string) => void {
  const item = addPart(parent, `number ${kind}`);
  if (label) addPart(item, "label").textContent = label;
  const value = addPart(item, "value", "span");
  if (label) item.append(" ");
  addPart(item, "unit", "span").textContent = unit;
  return (text) => {
    if (value.textContent !== text) value.textContent = text;
  };
}

/** Draws the heights of one lap. Returns a function that moves the rider's mark, from 0 to 1. */
function drawProfile(parent: HTMLElement, heights: number[]): (part: number) => void {
  const lowest = heights.reduce((a, b) => Math.min(a, b));
  const highest = heights.reduce((a, b) => Math.max(a, b));
  // From 5 to 90 of 100, so that the lowest road is still visible. The lap ends where it starts.
  const line = [...heights, heights[0]!].map((height, i) =>
    `${((i / heights.length) * 100).toFixed(2)},${(95 - ((height - lowest) / Math.max(1, highest - lowest)) * 85).toFixed(2)}`);
  const points = `0,100 ${line.join(" ")} 100,100`;
  parent.innerHTML = `
    <svg viewBox="0 0 100 100" preserveAspectRatio="none">
      <clipPath id="ridden-part"><rect width="0" height="100" /></clipPath>
      <polygon points="${points}" class="ahead" />
      <polygon points="${points}" class="ridden" clip-path="url(#ridden-part)" />
    </svg>
    <div class="mark"></div>`;
  const ridden = parent.querySelector("rect")!;
  const mark = parent.querySelector("div")!;
  return (part) => {
    ridden.setAttribute("width", String(part * 100));
    mark.style.left = `${part * 100}%`;
  };
}
