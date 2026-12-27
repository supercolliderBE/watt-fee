// SPDX-License-Identifier: AGPL-3.0-or-later
import { BluetoothTrainer } from "../adapters/devices/bluetooth-trainer.ts";
import { HeartRateStrap } from "../adapters/devices/heart-rate-strap.ts";
import { SimulatedTrainer } from "../adapters/devices/simulated-trainer.ts";
import { BrowserStorage } from "../adapters/storage/browser-storage.ts";
import { LatestValue } from "../core/latest-value.ts";
import { LoadControl } from "../core/load-control.ts";
import { DEFAULT_NAME } from "../core/profile.ts";
import { RecentAverage } from "../core/recent-average.ts";
import { DEFAULT_HILL_FEEL, HillControl } from "../core/ride/hill-control.ts";
import { Ride } from "../core/ride/ride.ts";
import { FIRST_ROUTE } from "../core/route/first-route.ts";
import { DEFAULT_WEIGHT, type Trainer } from "../core/trainer.ts";
import { RideView } from "../render/ride-view.ts";
import { reasonOf } from "../ui/connect-error.ts";
import { keepScreenOn } from "../ui/keep-screen-on.ts";
import { askProfile } from "../ui/profile-form.ts";
import { showRideControls } from "../ui/ride-controls.ts";
import { showRideScreen } from "../ui/ride-screen.ts";
import { SessionLog } from "../ui/session-log.ts";
import { generateWorld } from "../world/generate.ts";

const LONGEST_FRAME_S = 1; // while the page is hidden nothing is drawn, and the ride waits
const LOG_RIDE_EVERY_MS = 5000;

const store = new BrowserStorage(localStorage);
/** Riding also works if the browser does not allow saving. */
const trySaving = (save: () => void) => {
  try {
    save();
  } catch (error) {
    log.add(`Not saved in this browser: ${error}`);
  }
};
const log = new SessionLog();
let profile = store.load();
if (!profile) {
  const answers = await askProfile(document.body, { bikeKg: DEFAULT_WEIGHT.bikeKg });
  trySaving(() => store.save(answers));
  profile = answers;
}
document.body.replaceChildren();
document.body.style.cssText = "margin: 0; overflow: hidden";

const ride = new Ride(FIRST_ROUTE, [{ id: "me", massKg: profile.riderKg + profile.bikeKg }]);
const rider = ride.riders[0]!;
const view = new RideView(document.body, ride, generateWorld(ride.road, FIRST_ROUTE.seed));
const updateScreen = showRideScreen(document.body, ride, FIRST_ROUTE.name, profile.name ?? DEFAULT_NAME);
const power = new LatestValue();
const shownPower = new RecentAverage();
const heartRate = new LatestValue();
const cadence = new LatestValue();

/** Connects a trainer to the ride. Only one is in use at a time. */
function prepare(trainer: Trainer) {
  const load = new LoadControl(trainer);
  const hills = new HillControl(load);
  trainer.onReading((reading) => {
    power.update(reading.powerW, reading.timestamp);
    shownPower.update(reading.powerW, reading.timestamp);
    cadence.update(reading.cadenceRpm, reading.timestamp);
  });
  load.onEvent((event) => {
    if (trainer.state === "connected" && "error" in event) controls.setMessage(`The trainer did not follow: ${reasonOf(event.error)}`);
  });
  let previousState = trainer.state;
  trainer.onStateChange((state) => {
    if (state === "connected") hills.startEasy();
    else {
      power.clear();
      shownPower.clear();
      cadence.clear();
    }
    if (state === "reconnecting") controls.setMessage("The connection was lost. Click Connect trainer and choose it again. The page also keeps trying by itself for 2 minutes.");
    else if (state === "connected" && previousState === "reconnecting") controls.setMessage("Reconnected.");
    else if (state === "disconnected" && previousState === "reconnecting") controls.setMessage("Not reconnected. Check that the trainer and Bluetooth are on, then connect again.");
    previousState = state;
    updateScreenLock();
  });
  return { trainer, load, hills };
}

const pretend = new SimulatedTrainer();
const pretendSetup = prepare(pretend);
const bluetooth = "bluetooth" in navigator ? new BluetoothTrainer(navigator.bluetooth) : undefined;
const bluetoothSetup = bluetooth && prepare(bluetooth);
if (bluetooth) {
  bluetooth.onLog((line) => log.add(line));
  void bluetooth.setRider(profile.riderKg, profile.bikeKg);
}
const strap = "bluetooth" in navigator ? new HeartRateStrap(navigator.bluetooth) : undefined;
if (strap) {
  strap.onLog((line) => log.add(line));
  strap.onReading((reading) => heartRate.update(reading.heartRateBpm, reading.timestamp));
  let previousState = strap.state;
  strap.onStateChange((state) => {
    if (state !== "connected") heartRate.clear();
    if (state === "disconnected" && previousState === "connected") controls.setMessage("The heart rate strap's connection was lost. Click Connect heart rate strap to use it again.");
    previousState = state;
  });
}
let current = bluetoothSetup ?? pretendSetup;

const setHillFeel = (feel: number) => {
  for (const setup of [pretendSetup, bluetoothSetup]) if (setup) setup.hills.feel = feel;
};
const hillFeel = store.loadHillFeel() ?? DEFAULT_HILL_FEEL;
setHillFeel(hillFeel);

const controls = showRideControls(document.body, hillFeel, {
  connect: bluetoothSetup && (() => {
    current = bluetoothSetup;
    return bluetoothSetup.trainer.connect();
  }),
  pretend: () => {
    current = pretendSetup;
    return pretend.connect();
  },
  disconnect: () => current.load.disconnect(),
  connectStrap: strap && (() => strap.connect()),
  disconnectStrap: () => void strap?.disconnect(),
  changeRider: () => {
    void askProfile(document.body, profile).then((answers) => {
      trySaving(() => store.save(answers));
      location.reload();
    });
  },
  setPaused: (isPaused) => {
    ride.isPaused = isPaused;
    log.add(isPaused ? "Paused" : "Continued");
  },
  release: () => current.hills.release(),
  resume: () => current.hills.resume(),
  setHillFeel: (feel) => {
    setHillFeel(feel);
    trySaving(() => store.saveHillFeel(feel));
  },
  saveLog: () => log.save(),
});
const updateScreenLock = keepScreenOn(() => current.trainer.state !== "disconnected", (error) => log.add(`The screen may turn off: ${error}`));
// May not complete while the page closes, so nothing relies on it.
window.addEventListener("pagehide", () => current.load.release());

window.addEventListener("keydown", (event) => {
  if (pretend.state !== "connected") return;
  if (event.key === "ArrowUp") pretend.changeRiderPower(10);
  else if (event.key === "ArrowDown") pretend.changeRiderPower(-10);
  else if (event.key === "ArrowRight") pretend.changeRiderCadence(5);
  else if (event.key === "ArrowLeft") pretend.changeRiderCadence(-5);
  else return;
  event.preventDefault();
});

let previous = performance.now();
let loggedAt = -Infinity;
let hasStarted = false;
const frame = (now: number) => {
  const elapsedS = Math.min(LONGEST_FRAME_S, Math.max(0, (now - previous) / 1000));
  previous = now;
  const { trainer, hills } = current;
  rider.powerW = power.get(Date.now());
  rider.cadenceRpm = cadence.get(Date.now());
  hasStarted ||= (rider.powerW ?? 0) > 0; // the clock starts with the first push
  if (hasStarted) ride.advance(elapsedS);
  const { gradientPercent } = ride.roadAt(rider);
  const hasHills = trainer.capabilities.simulation;
  if (hasStarted && hasHills && trainer.state === "connected") hills.update(ride.isPaused ? 0 : gradientPercent, now);
  if (hasStarted && now - loggedAt >= LOG_RIDE_EVERY_MS) {
    loggedAt = now;
    log.add(`Ride: ${rider.riddenM.toFixed(0)} m, ${(rider.speedMps * 3.6).toFixed(1)} km/h, road ${gradientPercent.toFixed(1)} %, trainer ${hills.trainerPercent} %, power ${rider.powerW ?? "-"} W`);
  }
  view.draw(ride.isPaused ? 0 : elapsedS);
  const heartRateBpm = heartRate.get(Date.now());
  updateScreen({ hasStarted, powerW: shownPower.get(Date.now()), heartRateBpm });
  controls.update({
    connection: trainer.state, name: trainer.name, hasHills, isReleased: hills.isReleased, trainerPercent: hills.trainerPercent,
    hasStarted, isPaused: ride.isPaused,
    strap: strap && { connection: strap.state, name: strap.name, hasHeartbeat: heartRateBpm !== undefined },
  });
  requestAnimationFrame(frame);
};
requestAnimationFrame(frame);
