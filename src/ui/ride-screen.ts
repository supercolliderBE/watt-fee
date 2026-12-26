// SPDX-License-Identifier: AGPL-3.0-or-later
import { DISPLAY_NAME } from "../core/name.ts";
import type { Ride } from "../core/ride/ride.ts";

/** Shows the numbers of a ride over the 3D view. Returns a function that updates them. */
export function showRideScreen(root: HTMLElement, ride: Ride, routeName: string): (hasStarted: boolean) => void {
  document.title = DISPLAY_NAME;
  const panel = document.createElement("div");
  panel.style.cssText = "position: fixed; top: 0; left: 0; padding: 0.5rem 1rem; background: rgb(255 255 255 / 80%); font: 1.5rem sans-serif";
  const numbers = document.createElement("div");
  numbers.style.cssText = "white-space: pre; font-variant-numeric: tabular-nums";
  const note = document.createElement("div");
  note.style.cssText = "position: fixed; bottom: 0; left: 0; padding: 0.25rem 1rem; background: rgb(255 255 255 / 80%); font: 1rem sans-serif";
  const routeText = `${routeName}, ${(ride.road.lengthM / 1000).toFixed(1)} km`;
  panel.append(numbers);
  root.append(panel, note);

  const rider = ride.riders[0]!;
  const whole = (value: number | undefined) => (value === undefined ? "–" : String(Math.round(value)));
  return (hasStarted) => {
    note.textContent = hasStarted ? routeText : `${routeText}. The ride starts when you start pedalling.`;
    const seconds = Math.floor(ride.elapsedS);
    const gradient = ride.roadAt(rider).gradientPercent;
    numbers.textContent = [
      `${whole(rider.powerW)} W`,
      `${whole(rider.cadenceRpm)} rpm`,
      `${(rider.speedMps * 3.6).toFixed(1)} km/h`,
      `${(Math.round(gradient * 10) / 10 + 0).toFixed(1)} %`,
      `${(rider.riddenM / 1000).toFixed(2)} km, lap ${Math.floor(rider.riddenM / ride.road.lengthM) + 1}`,
      `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`,
    ].join("\n");
  };
}
