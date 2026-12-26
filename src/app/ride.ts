// SPDX-License-Identifier: AGPL-3.0-or-later
import { SimulatedTrainer } from "../adapters/devices/simulated-trainer.ts";
import { BrowserStorage } from "../adapters/storage/browser-storage.ts";
import { Ride } from "../core/ride/ride.ts";
import { FIRST_ROUTE } from "../core/route/first-route.ts";
import { DEFAULT_WEIGHT } from "../core/trainer.ts";
import { RideView } from "../render/ride-view.ts";
import { askProfile } from "../ui/profile-form.ts";
import { showRideScreen } from "../ui/ride-screen.ts";
import { generateWorld } from "../world/generate.ts";

const LONGEST_FRAME_S = 1; // while the page is hidden nothing is drawn, and the ride waits

const store = new BrowserStorage(localStorage);
let profile = store.load();
if (!profile) {
  profile = await askProfile(document.body, { bikeKg: DEFAULT_WEIGHT.bikeKg });
  try {
    store.save(profile);
  } catch {
    // This browser does not allow saving. Riding still works, and the rider is asked again next time.
  }
}
document.body.replaceChildren();
document.body.style.cssText = "margin: 0; overflow: hidden";

const ride = new Ride(FIRST_ROUTE, [{ id: "me", massKg: profile.riderKg + profile.bikeKg }]);
const rider = ride.riders[0]!;
const view = new RideView(document.body, ride, generateWorld(ride.road, FIRST_ROUTE.seed));
const updateScreen = showRideScreen(document.body, ride, FIRST_ROUTE.name,
  "Pretend rider. Up and down arrows: power. Left and right arrows: cadence.");

const trainer = new SimulatedTrainer();
trainer.onReading(({ powerW, cadenceRpm }) => Object.assign(rider, { powerW, cadenceRpm }));
window.addEventListener("keydown", (event) => {
  if (event.key === "ArrowUp") trainer.changeRiderPower(10);
  else if (event.key === "ArrowDown") trainer.changeRiderPower(-10);
  else if (event.key === "ArrowRight") trainer.changeRiderCadence(5);
  else if (event.key === "ArrowLeft") trainer.changeRiderCadence(-5);
  else return;
  event.preventDefault();
});
await trainer.connect();

let previous = performance.now();
const frame = (now: number) => {
  const elapsedS = Math.min(LONGEST_FRAME_S, Math.max(0, (now - previous) / 1000));
  previous = now;
  ride.advance(elapsedS);
  view.draw(elapsedS);
  updateScreen();
  requestAnimationFrame(frame);
};
requestAnimationFrame(frame);
