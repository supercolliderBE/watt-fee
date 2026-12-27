// SPDX-License-Identifier: AGPL-3.0-or-later
import { DISPLAY_NAME } from "../core/name.ts";
import type { Ride } from "../core/ride/ride.ts";
import { Elevation } from "../core/route/elevation.ts";

export interface RideNumbers {
  hasStarted: boolean;
  /** Averaged, for reading. Absent when unknown, as is the heart rate. */
  powerW: number | undefined;
  heartRateBpm: number | undefined;
  /** Whether the power is a guess, which the rider must be able to see. */
  isEstimated: boolean;
}

/** Shows the numbers of a ride over the 3D view. Returns a function that updates them. */
export function showRideScreen(root: HTMLElement, ride: Ride, routeName: string, riderName: string | undefined): (numbers: RideNumbers) => void {
  document.title = DISPLAY_NAME;
  const effort = addPart(root, "card effort");
  if (riderName) addPart(effort, "rider").textContent = riderName;
  const power = addNumber(effort, "W", { kind: "power" });
  const powerUnit = effort.querySelector<HTMLElement>(".power .unit")!;
  const body = addPart(effort, "body");
  const heartRate = addNumber(body, "bpm", { kind: "heart" });
  const cadence = addNumber(body, "rpm", { kind: "cadence" });

  const top = addPart(root, "top");
  const progress = addPart(top, "card progress");
  const speed = addNumber(progress, "km/h");
  const ridden = addNumber(progress, "km");
  const time = addNumber(progress, "");
  const note = addPart(top, "note");

  const bottom = addPart(root, "card route");
  // Only while paused, when there is time to read them.
  const details = addPart(bottom, "details");
  const showLap = addNumber(details, "", { label: routeName });
  const left = addNumber(details, "km", { label: "Left in lap" });
  const climbed = addNumber(details, "m", { label: "Climbed" });
  const climbLeft = addNumber(details, "m", { label: "Climb left in lap" });
  const strip = addPart(bottom, "strip");
  const gradient = addNumber(strip, "%", { kind: "gradient" });
  const profile = addPart(strip, "profile");
  const climb = addPart(strip, "climb");
  const toTop = addNumber(climb, "km", { label: "To the top" });

  const { road } = ride;
  const elevation = new Elevation(road);
  const showPosition = drawProfile(profile, road.samples.map((sample) => sample.height), road.lengthM);
  const rider = ride.riders[0]!;

  return ({ hasStarted, powerW, heartRateBpm, isEstimated }) => {
    const lapM = rider.position.distanceM;
    const gainedM = elevation.gainedM(rider.riddenM);
    const lap = Math.floor(rider.riddenM / road.lengthM) + 1;
    power(whole(powerW));
    const unit = isEstimated ? "W est." : "W";
    if (powerUnit.textContent !== unit) powerUnit.textContent = unit;
    heartRate(whole(heartRateBpm));
    cadence(whole(rider.cadenceRpm));
    speed((rider.speedMps * 3.6).toFixed(1));
    gradient((Math.round(ride.roadAt(rider).gradientPercent * 10) / 10 + 0).toFixed(1));
    time(clock(ride.elapsedS));
    ridden((rider.riddenM / 1000).toFixed(2));
    left(((road.lengthM - lapM) / 1000).toFixed(2));
    climbed(whole(gainedM));
    climbLeft(whole(lap * elevation.climbPerLapM - gainedM));
    const toTopM = elevation.toTopM(lapM);
    climb.style.visibility = toTopM === undefined ? "hidden" : ""; // keeps its place, so the graph does not jump
    if (toTopM !== undefined) toTop((toTopM / 1000).toFixed(2));
    details.hidden = !ride.isPaused;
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
  if (unit) item.append(" ");
  addPart(item, "unit", "span").textContent = unit;
  return (text) => {
    if (value.textContent !== text) value.textContent = text;
  };
}

/** Where to write distances along a route: round numbers, at most about six, and always the end. */
export function distanceMarks(lengthM: number): { at: number; text: string }[] {
  const lengthKm = lengthM / 1000;
  const stepKm = [0.5, 1, 2, 5, 10, 20, 50, 100].find((step) => lengthKm / step <= 6) ?? 200;
  const marks = [];
  // The last round number is left out if it would touch the end.
  for (let i = 0; i * stepKm < lengthKm - 0.4 * stepKm; i++) marks.push({ at: (i * stepKm) / lengthKm, text: String(i * stepKm) });
  return [...marks, { at: 1, text: `${lengthKm.toFixed(1)} km` }];
}

/** Draws the heights of one lap, with distances below. Returns a function that moves the rider's mark, from 0 to 1. */
function drawProfile(parent: HTMLElement, heights: number[], lengthM: number): (part: number) => void {
  const lowest = heights.reduce((a, b) => Math.min(a, b));
  const highest = heights.reduce((a, b) => Math.max(a, b));
  // From 5 to 90 of 100, so that the lowest road is still visible. The lap ends where it starts.
  const line = [...heights, heights[0]!].map((height, i) =>
    `${((i / heights.length) * 100).toFixed(2)},${(95 - ((height - lowest) / Math.max(1, highest - lowest)) * 85).toFixed(2)}`);
  const points = `0,100 ${line.join(" ")} 100,100`;
  parent.innerHTML = `
    <svg viewBox="0 0 100 100" preserveAspectRatio="none">
      <linearGradient id="ahead-shade" x2="0" y2="1"><stop offset="0" stop-color="#dfe8f5" stop-opacity="0.75" /><stop offset="1" stop-color="#8fa3bf" stop-opacity="0.25" /></linearGradient>
      <linearGradient id="ridden-shade" x2="0" y2="1"><stop offset="0" stop-color="#7dffc4" /><stop offset="1" stop-color="#1c9c68" /></linearGradient>
      <clipPath id="ridden-part"><rect width="0" height="100" /></clipPath>
      <polygon points="${points}" class="ahead" />
      <polygon points="${points}" class="ridden" clip-path="url(#ridden-part)" />
    </svg>
    ${distanceMarks(lengthM).map(({ at, text }) => `<span class="distance" style="left: ${at * 100}%">${text}</span>`).join("")}
    <div class="mark"></div>`;
  const ridden = parent.querySelector("rect")!;
  const mark = parent.querySelector<HTMLElement>(".mark")!;
  return (part) => {
    ridden.setAttribute("width", String(part * 100));
    mark.style.left = `${part * 100}%`;
  };
}
