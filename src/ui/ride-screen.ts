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

// Sizes are parts of the window's height (vh), so the numbers stay readable from 2 metres.
const PANEL = "position: fixed; box-sizing: border-box; background: rgb(255 255 255 / 85%); font-family: sans-serif; font-variant-numeric: tabular-nums";

/** Shows the numbers of a ride over the 3D view. Returns a function that updates them. */
export function showRideScreen(root: HTMLElement, ride: Ride, routeName: string, riderName: string): (numbers: RideNumbers) => void {
  document.title = DISPLAY_NAME;
  const main = document.createElement("div");
  main.style.cssText = `${PANEL}; top: 0; left: 0; min-width: 34vh; padding: 1vh 2vh`;
  const name = document.createElement("div");
  name.style.cssText = "font-size: 3vh; font-weight: bold";
  name.textContent = riderName;
  main.append(name);

  const bottom = document.createElement("div");
  bottom.style.cssText = `${PANEL}; bottom: 0; left: 0; right: 0; padding: 1vh 2vh`;
  const row = document.createElement("div");
  row.style.cssText = "display: grid; grid-template-columns: repeat(6, 1fr)";
  const profile = document.createElement("div");
  bottom.append(row, profile);
  const note = document.createElement("div");
  note.style.cssText = "font-size: 2.2vh";
  bottom.append(note);
  root.append(main, bottom);

  const power = addNumber(main, 9, "W");
  const heartRate = addNumber(main, 9, "bpm");
  const cadence = addNumber(main, 9, "rpm");
  const speed = addNumber(main, 9, "km/h");
  const gradient = addNumber(main, 9, "%");
  const time = addNumber(row, 5.5, "", "Time");
  const ridden = addNumber(row, 5.5, "km", "Ridden");
  const left = addNumber(row, 5.5, "km", "Left in lap");
  const climbed = addNumber(row, 5.5, "m", "Climbed");
  const climbLeft = addNumber(row, 5.5, "m", "Climb left in lap");
  const toTop = addNumber(row, 5.5, "m", "To the top");

  const { road } = ride;
  const elevation = new Elevation(road);
  const showPosition = drawProfile(profile, road.samples.map((sample) => sample.height));
  const routeText = `${routeName}, ${(road.lengthM / 1000).toFixed(1)} km`;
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
    note.textContent = `${routeText}, lap ${lap}. ${ride.isPaused ? "Paused." : hasStarted ? "" : "The ride starts when you start pedalling."}`;
  };
}

const whole = (value: number | undefined) => (value === undefined ? "–" : String(Math.round(value)));

function clock(elapsedS: number): string {
  const seconds = Math.floor(elapsedS);
  const two = (value: number) => String(value).padStart(2, "0");
  const minutes = Math.floor(seconds / 60);
  return minutes < 60 ? `${minutes}:${two(seconds % 60)}` : `${Math.floor(minutes / 60)}:${two(minutes % 60)}:${two(seconds % 60)}`;
}

/** Adds a number with its unit, and a label above it if there is one. Returns a function that changes it. */
function addNumber(parent: HTMLElement, sizeVh: number, unit: string, label?: string): (text: string) => void {
  const item = document.createElement("div");
  item.style.cssText = "white-space: nowrap";
  if (label) {
    const line = document.createElement("div");
    line.style.cssText = "font-size: 2.2vh";
    line.textContent = label;
    item.append(line);
  }
  const value = document.createElement("span");
  value.style.cssText = `font-size: ${sizeVh}vh; line-height: 1.1; font-weight: bold`;
  const unitText = document.createElement("span");
  unitText.style.cssText = `font-size: ${sizeVh * 0.45}vh`;
  unitText.textContent = ` ${unit}`;
  item.append(value, unitText);
  parent.append(item);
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
  parent.style.cssText = "position: relative; height: 13vh; margin: 0.5vh 0";
  parent.innerHTML = `
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" style="width: 100%; height: 100%; display: block">
      <clipPath id="ridden"><rect width="0" height="100" /></clipPath>
      <polygon points="${points}" fill="#9db38a" />
      <polygon points="${points}" fill="#4c6b3c" clip-path="url(#ridden)" />
    </svg>
    <div style="position: absolute; top: 0; bottom: 0; width: 0.6vh; margin-left: -0.3vh; background: #d1362f"></div>`;
  const ridden = parent.querySelector("rect")!;
  const mark = parent.querySelector("div")!;
  return (part) => {
    ridden.setAttribute("width", String(part * 100));
    mark.style.left = `${part * 100}%`;
  };
}
