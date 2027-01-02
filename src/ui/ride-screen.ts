// SPDX-License-Identifier: AGPL-3.0-or-later
import { DISPLAY_NAME } from "../core/name.ts";
import type { Ride } from "../core/ride/ride.ts";
import { Elevation } from "../core/route/elevation.ts";
import type { Road } from "../core/route/route.ts";

export interface RideNumbers {
  /** Averaged, for reading. Absent when unknown, as is the heart rate. */
  powerW: number | undefined;
  heartRateBpm: number | undefined;
  /** Whether the power is a guess, which the rider must be able to see. */
  isEstimated: boolean;
}

/** Shows the numbers of a ride over the 3D view. Returns a function that updates them. */
export function showRideScreen(root: HTMLElement, ride: Ride, route: { name: string; country: string | undefined; flag: string | undefined }, riderName: string | undefined): (numbers: RideNumbers) => void {
  document.title = DISPLAY_NAME;
  const effort = addPart(root, "card effort");
  if (riderName) addPart(effort, "rider").textContent = riderName;
  const power = addNumber(effort, "W", { kind: "power" });
  const powerUnit = effort.querySelector<HTMLElement>(".power .unit")!;
  const body = addPart(effort, "body");
  const heartRate = addNumber(body, "bpm", { kind: "tile heart" });
  const cadence = addNumber(body, "rpm", { kind: "tile cadence" });

  const top = addPart(root, "top");
  const progress = addPart(top, "card progress");
  const speed = addNumber(progress, "km/h");
  const ridden = addNumber(progress, "km");
  const climbed = addNumber(progress, "m ↑"); // over the whole ride
  const time = addNumber(progress, "");
  const note = addPart(top, "note");

  const bottom = addPart(root, "route");
  const title = addPart(bottom, "title");
  addPart(title, "name-of-route", "b").textContent = route.name;
  if (route.country) addPart(title, "country-of-route", "span").textContent = [route.flag, route.country].filter(Boolean).join(" ");
  // Only while paused, when there is time to read them.
  const details = addPart(bottom, "details");
  const showLap = addNumber(details, "", { label: ride.road.isLoop ? "Lap" : "Length" });
  const left = addNumber(details, "km", { label: ride.road.isLoop ? "Left in lap" : "Left" });
  const climbLeft = addNumber(details, "m", { label: ride.road.isLoop ? "Climb left in lap" : "Climb left" });
  const strip = addPart(bottom, "strip");
  const gradient = addNumber(strip, "%", { kind: "gradient" });
  const profile = addPart(strip, "profile");
  const climb = addPart(strip, "climb");
  const toTop = addNumber(climb, "km", { label: "To the top" });

  const { road } = ride;
  const [there, back] = [new Elevation(road), new Elevation(road, true)];
  const showPosition = drawProfile(profile, road);
  const rider = ride.riders[0]!;

  return ({ powerW, heartRateBpm, isEstimated }) => {
    const { distanceM, isBack } = rider.position;
    const elevation = isBack ? back : there;
    const lapM = isBack ? road.lengthM - distanceM : distanceM;
    const gainedM = elevation.gainedM(lapM);
    const { lap } = ride;
    // On a road that is not a loop, every second time goes back.
    const timesBack = road.isLoop ? 0 : Math.floor((lap - 1) / 2);
    const beforeM = (lap - 1 - timesBack) * there.climbPerLapM + timesBack * back.climbPerLapM;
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
    climbed(whole(beforeM + gainedM));
    climbLeft(whole(elevation.climbPerLapM - gainedM));
    const toTopM = elevation.toTopM(lapM);
    climb.style.visibility = toTopM === undefined ? "hidden" : ""; // keeps its place, so the graph does not jump
    if (toTopM !== undefined) toTop((toTopM / 1000).toFixed(2));
    details.hidden = !ride.isPaused;
    showPosition(distanceM / road.lengthM, isBack);
    showLap(road.isLoop ? String(lap) : `${(road.lengthM / 1000).toFixed(1)} km`);
    note.hidden = !ride.isPaused && !ride.isTurning;
    note.textContent = ride.isPaused ? "Paused" : ride.hasJustFinished ? "Finished! Ride back, or choose another route in the menu" : "Round the roundabout, and back you go";
  };
}

/** Shown for a number that is not known. */
export const UNKNOWN = "–";
const whole = (value: number | undefined) => (value === undefined ? UNKNOWN : String(Math.round(value)));

export function clock(elapsedS: number): string {
  const seconds = Math.floor(elapsedS);
  const two = (value: number) => String(value).padStart(2, "0");
  const minutes = Math.floor(seconds / 60);
  return minutes < 60 ? `${minutes}:${two(seconds % 60)}` : `${Math.floor(minutes / 60)}:${two(minutes % 60)}:${two(seconds % 60)}`;
}

/** The way back to the list that a page came from. Always at the top, where it stays in the same place. */
export function addBack(page: HTMLElement, to: string, act: () => void): void {
  const back = document.createElement("button");
  back.className = "back";
  back.textContent = `‹ ${to}`; // never as HTML: names come from files
  back.addEventListener("click", act);
  page.prepend(back);
}

export function addPart(parent: HTMLElement, className: string, tag = "div"): HTMLElement {
  const part = document.createElement(tag);
  part.className = className;
  parent.append(part);
  return part;
}

/** Adds a number with its unit, and a label above it if there is one. Returns a function that changes it. */
export function addNumber(parent: HTMLElement, unit: string, { label, kind = "" }: { label?: string; kind?: string } = {}): (text: string) => void {
  const item = addPart(parent, `number ${kind}`);
  if (label) addPart(item, "label").textContent = label;
  const value = addPart(item, "value", "span");
  if (unit) item.append(" ");
  addPart(item, "unit", "span").textContent = unit;
  return (text) => {
    if (value.textContent === text) return;
    value.textContent = text;
    value.classList.toggle("unknown", text === UNKNOWN);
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

const MOST_CORNERS = 500; // more could not be seen

/** The heights along a road, enough to draw them. */
export function heightsAlong(road: Road): number[] {
  const corners = Math.min(MOST_CORNERS, road.samples.length);
  return Array.from({ length: corners + 1 }, (_, i) => road.at((i / corners) * road.lengthM).height);
}

/** Heights as the corners of a shape, 100 wide and 100 high. */
export function profileLine(heights: number[]): string {
  const lowest = heights.reduce((a, b) => Math.min(a, b));
  const highest = heights.reduce((a, b) => Math.max(a, b));
  // From 5 to 90 of 100, so that the lowest road is still visible. A road with hardly any hills looks like one.
  const line = heights.map((height, i) =>
    `${((i / (heights.length - 1)) * 100).toFixed(2)},${(95 - ((height - lowest) / Math.max(20, highest - lowest)) * 85).toFixed(2)}`);
  return `0,100 ${line.join(" ")} 100,100`;
}

/** Draws the heights of the road, with distances below. Returns a function that moves the rider's mark, from 0 to 1. On the way back, it is the part behind the rider that is ridden. */
function drawProfile(parent: HTMLElement, road: Road): (part: number, isBack: boolean) => void {
  const { lengthM } = road;
  const points = profileLine(heightsAlong(road));
  parent.innerHTML = `
    <svg viewBox="0 0 100 100" preserveAspectRatio="none">
      <linearGradient id="ahead-shade" x2="0" y2="1"><stop offset="0" stop-color="#f2f6fc" stop-opacity="0.5" /><stop offset="1" stop-color="#dfe8f5" stop-opacity="0.12" /></linearGradient>
      <linearGradient id="ridden-shade" x2="0" y2="1"><stop offset="0" stop-color="#7dffc4" stop-opacity="0.75" /><stop offset="1" stop-color="#3ddc97" stop-opacity="0.2" /></linearGradient>
      <clipPath id="ridden-part"><rect width="0" height="100" /></clipPath>
      <polygon points="${points}" class="ahead" />
      <polygon points="${points}" class="ridden" clip-path="url(#ridden-part)" />
    </svg>
    ${distanceMarks(lengthM).map(({ at, text }) => `<span class="distance" style="left: ${at * 100}%">${text}</span>`).join("")}
    <div class="mark"></div>`;
  const ridden = parent.querySelector("rect")!;
  const mark = parent.querySelector<HTMLElement>(".mark")!;
  return (part, isBack) => {
    ridden.setAttribute("x", String(isBack ? part * 100 : 0));
    ridden.setAttribute("width", String((isBack ? 1 - part : part) * 100));
    mark.style.left = `${part * 100}%`;
  };
}
