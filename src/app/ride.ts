// SPDX-License-Identifier: AGPL-3.0-or-later
/// <reference types="vite/client" />
import { BluetoothTrainer } from "../adapters/devices/bluetooth-trainer.ts";
import { HeartRateMonitor } from "../adapters/devices/heart-rate-monitor.ts";
import { SimulatedTrainer } from "../adapters/devices/simulated-trainer.ts";
import { SpeedCadenceSensor } from "../adapters/devices/speed-cadence-sensor.ts";
import { LARGEST_FILE_BYTES, readGpx } from "../adapters/files/gpx.ts";
import { LARGEST_WORKOUT_BYTES, readWorkoutFile } from "../adapters/files/workout-file.ts";
import { writeFitRide } from "../adapters/files/fit-ride.ts";
import { SoundPlayer } from "../adapters/sound/sound-player.ts";
import { writeBackup } from "../adapters/storage/backup.ts";
import { loadFoundGraphics, loadGraphics, saveFoundGraphics, saveGraphics } from "../adapters/storage/graphics-choice.ts";
import { Riders } from "../adapters/storage/riders.ts";
import { useMapsFrom } from "../adapters/terrain/map-pictures.ts";
import { forgetMaps } from "../adapters/terrain/saved-maps.ts";
import { streetMapAround } from "../adapters/terrain/street-map.ts";
import { CoverTiles } from "../adapters/terrain/cover-tiles.ts";
import { TerrainTiles } from "../adapters/terrain/terrain-tiles.ts";
import { estimatePower, STEADY, STEADY_POWER } from "../core/estimated-power.ts";
import { type Graphics, GraphicsGuide } from "../core/graphics.ts";
import { LatestValue } from "../core/latest-value.ts";
import { LoadControl } from "../core/load-control.ts";
import { RecentAverage } from "../core/recent-average.ts";
import { DEFAULT_HILL_FEEL, HillControl } from "../core/ride/hill-control.ts";
import { DEFAULT_ROAD_FEEL, RoadFeel } from "../core/ride/road-feel.ts";
import { sprintPower } from "../core/ride/posture.ts";
import { juryScore, type Occasion, picturesOf, prizeFor, type Trophy } from "../core/ride/prize.ts";
import { RideRecorder, summaryOf } from "../core/ride/ride-recorder.ts";
import { birdsAwake } from "../core/ride/day.ts";
import { DEFAULT_VOLUME, rideSounds } from "../core/ride/ride-sounds.ts";
import { Ride } from "../core/ride/ride.ts";
import { TargetControl } from "../core/ride/target-control.ts";
import { toDegrees } from "../core/route/location.ts";
import type { Route } from "../core/route/route.ts";
import { shareOf } from "../core/route/surface.ts";
import { RouteProblem, routeFromTrack } from "../core/route/track.ts";
import type { Sensor, Trainer } from "../core/trainer.ts";
import { completes, findRide, findWorkout, nextRide, ridesOf, trainingNow } from "../core/workout/collection.ts";
import { TRAINING } from "../core/workout/collections/all.ts";
import { type FtpTestResult, highestFtp, isFtpTest, watchTest } from "../core/workout/ftp-test.ts";
import { type StageCue, StageCues } from "../core/workout/stage-cues.ts";
import { WorkoutRun } from "../core/workout/workout-run.ts";
import { needsFtp, WorkoutProblem, type Workout } from "../core/workout/workout.ts";
import { RideView } from "../render/ride-view.ts";
import { reasonOf } from "../ui/connect-error.ts";
import { showDataMenu } from "../ui/data-menu.ts";
import { keepScreenOn } from "../ui/keep-screen-on.ts";
import { askProfile } from "../ui/profile-form.ts";
import { DEVICES, showRideControls, type DeviceKind } from "../ui/ride-controls.ts";
import { showPrize } from "../ui/prize-card.ts";
import { showRouteMenu, summaryOfOwn } from "../ui/route-menu.ts";
import { rideFileName, showRideList } from "../ui/ride-list.ts";
import { letDraw, showLoading } from "../ui/loading-screen.ts";
import { type LobbyState, showLobby } from "../ui/lobby.ts";
import { addPart, showRideScreen } from "../ui/ride-screen.ts";
import { showFolder } from "../ui/folder-menu.ts";
import { fileNameOf, saveFile } from "../ui/save-file.ts";
import { SessionLog } from "../ui/session-log.ts";
import { cleanWorkoutName, showWorkoutMenu } from "../ui/workout-menu.ts";
import { showStageCue } from "../ui/stage-cue.ts";
import { describeStep, showWorkoutPanel } from "../ui/workout-panel.ts";
import { COLLECTIONS, loadStage } from "./collections.ts";
import { DEFAULT_ROUTE_ID, FAMOUS_ROUTES, loadFamous } from "./famous-routes.ts";
import { openFolder } from "./folder.ts";
import { dataReader, findRider } from "./find-rider.ts";
import { keepGame, offlineRoutes } from "./offline.ts";
import { withCountry } from "./with-country.ts";
import { World } from "../world/generate.ts";
import { Ground } from "../world/ground.ts";
import { treatsOf } from "../world/roadside.ts";

const STEADY_PERCENT = 1; // like an almost flat road, so that gears can set any power
const LONGEST_FRAME_S = 1; // while the page is hidden nothing is drawn, and the ride waits
const LOG_RIDE_EVERY_MS = 5000;
const SAVE_RIDE_EVERY_MS = 10_000; // a crash loses no more than this
const SHARE_RIDE_EVERY_MS = 30_000;
const SHARE_AFTER_MS = 1000; // so that moving a slider is one change
const SHORTEST_RIDE_S = 10;
const PRIZE_MS: Record<Occasion, number> = { route: 12_000, ride: 12_000, test: 12_000, week: 14_000, collection: 18_000 };
const SPECIAL_SURFACE = 0.15; // so much of a road has to be cobbles or gravel to be known for it

const isGameKept = keepGame();
const riders = new Riders(localStorage, sessionStorage);
/** Riding also works if the browser does not allow saving. */
const trySaving = (save: () => void) => {
  try {
    save();
  } catch (error) {
    log.add(`Not saved in this browser: ${error}`);
  }
  share();
};
const log = new SessionLog();
const { sync, view: folderView } = await openFolder(riders, (line) => log.add(line));
const { slot, profile, problem } = await findRider(riders, { ...(sync && { sync }), ...(folderView && { view: folderView }) });
if (problem) log.add(`Not saved in this browser: ${problem}`);
const store = riders.store(slot);
const notShared = (error: unknown) => log.add(`The shared folder could not be used: ${error}`);
let shareTimer: ReturnType<typeof setTimeout> | undefined;
/** Puts what was changed in the shared folder. If that does not work, it is done the next time that the page is opened. */
function share(afterMs = SHARE_AFTER_MS): void {
  clearTimeout(shareTimer);
  shareTimer = setTimeout(() => void sync?.data(slot).catch(notShared), afterMs);
}
trySaving(() => {
  if (sync && !store.loadRiderId()) store.saveRiderId(crypto.randomUUID());
});
void sync?.rides(slot).catch(notShared);
const routeStore = riders.routes(slot);
const rideStore = riders.rides(slot);
/** The FTP can change during a ride, when a training program starts. */
const riderNow = () => store.load() ?? profile;
document.body.replaceChildren();
document.body.style.cssText = "margin: 0; overflow: hidden";

const ownRoutes = await routeStore.list().then((routes) => Promise.all(routes.map(withCountry))).catch((error: unknown): Route[] => {
  log.add(`Saved routes could not be read: ${error}`);
  return [];
});
const loadBuiltIn = async (id: string | undefined) => (await loadStage(id)) ?? (await loadFamous(id));
const countryOf = ({ location }: Route) => location?.country;
const STANDARD = FAMOUS_ROUTES.find(({ id }) => id === DEFAULT_ROUTE_ID)!;
/** What the start page tells about a route, or about the standard one if it is gone. */
const summaryWith = (id: string | undefined): LobbyState["route"] => {
  const own = ownRoutes.find((one) => one.id === id);
  if (own) return { ...summaryOfOwn(own), country: countryOf(own) };
  return [...FAMOUS_ROUTES, ...COLLECTIONS.flatMap(({ routes }) => routes)].find((one) => one.id === id) ?? STANDARD;
};
/** The route and the training program for the ride. */
let chosenRoute = summaryWith(store.loadRouteId());
let planned: { workout: Workout; ftpW: number | undefined } | undefined;
/** Before this the start page is shown, and there is no ride, world or view yet. */
let isRiding = false;
let hasStarted = false;
let timeOfDay = store.loadTimeOfDay() ?? "changes";
let weather = store.loadWeather() ?? "changes";
const graphics = loadGraphics(localStorage);
/** Finds the best level for this computer, unless the rider chose one. */
let guide = graphics === "automatic" ? new GraphicsGuide(loadFoundGraphics(localStorage)) : undefined;
let drawnGraphics: Graphics = graphics === "automatic" ? guide!.level : graphics;
const power = new LatestValue();
const shownPower = new RecentAverage();
const heartRate = new LatestValue();
const cadence = new LatestValue();
// From separate sensors, which can be used beside a trainer or without one.
const sensorCadence = new LatestValue();
const sensorSpeed = new LatestValue();

/** Connects a trainer to the ride. Only one is in use at a time. */
function prepare(trainer: Trainer) {
  const load = new LoadControl(trainer);
  const hills = new HillControl(load);
  const target = new TargetControl(load, hills);
  const roadFeel = new RoadFeel(trainer, (error) => log.add(`The road surface was not felt: ${error}`));
  trainer.onReading((reading) => {
    power.update(reading.powerW, reading.timestamp);
    shownPower.update(reading.powerW, reading.timestamp);
    cadence.update(reading.cadenceRpm, reading.timestamp);
  });
  load.onEvent((event) => {
    // The rider stopped or could not go on. The program goes on when they pedal again.
    if (event.type === "released") {
      log.add(`Target power released: ${event.reason}`);
      program?.run.wait();
    }
    if (trainer.state === "connected" && "error" in event) controls.setMessage(`The trainer did not follow: ${reasonOf(event.error)}`);
  });
  let previousState = trainer.state;
  trainer.onStateChange((state) => {
    target.forget();
    if (state === "connected") hills.startEasy();
    else {
      power.clear();
      shownPower.clear();
      cadence.clear();
    }
    if (state === "reconnecting") controls.setMessage("The connection was lost. Under Devices, click Connect trainer or power meter and choose it again. The page also keeps trying by itself for 2 minutes.");
    else if (state === "connected" && previousState === "reconnecting") controls.setMessage("Reconnected.");
    else if (state === "disconnected" && previousState === "reconnecting") controls.setMessage("Not reconnected. Check that it is awake and Bluetooth is on, then connect again.");
    previousState = state;
    updateScreenLock();
  });
  return { trainer, load, hills, target, roadFeel };
}

const recorder = new RideRecorder();
const recordedId = crypto.randomUUID();
let recordedWorkout: string | undefined;
let isPretendRide = false;
let savedAt = -Infinity;
let savedSamples = 0;
let couldNotSave = false;
/** The rider deleted the ride of this moment, so it must not be saved again. */
let isDeleted = false;
let sharedAt = -Infinity;
let sharedSamples = 0;
/** The ride of this moment, also if the browser does not keep it. */
const rideNow = () => recorder.samples.length < SHORTEST_RIDE_S ? undefined
  : { id: recordedId, routeName: route.name, workoutName: recordedWorkout, isPretend: isPretendRide, summary: summaryOf(recorder.samples), fit: writeFitRide(recorder.samples) };
/** Keeps the ride so far, in place of what was kept of it before. */
const keepRide = async (isEnd = false) => {
  if (isDeleted) return;
  const { samples } = recorder;
  if (sync && samples.length >= SHORTEST_RIDE_S && samples.length !== sharedSamples && (isEnd || performance.now() - sharedAt >= SHARE_RIDE_EVERY_MS)) {
    sharedAt = performance.now();
    sharedSamples = samples.length;
    void sync.ride(slot, rideNow()!).catch(notShared);
  }
  if (samples.length < SHORTEST_RIDE_S || samples.length === savedSamples) return;
  savedSamples = samples.length;
  try {
    await rideStore.save(rideNow()!);
    couldNotSave = false;
  } catch (error) {
    savedSamples = 0;
    if (!couldNotSave) log.add(`The ride could not be kept: ${error}`);
    if (!couldNotSave) controls.setMessage("Your ride cannot be kept in this browser. You can still save it as a file under My rides, before you close this page.");
    couldNotSave = true;
  }
};

/** The training program that the rider is doing. */
let program: { run: WorkoutRun; panel: ReturnType<typeof showWorkoutPanel>; cues: StageCues; cueCard: ReturnType<typeof showStageCue>; cue?: StageCue | undefined; test?: FtpTestResult } | undefined;

const pretend = new SimulatedTrainer();
const pretendSetup = prepare(pretend);
const bluetooth = "bluetooth" in navigator ? new BluetoothTrainer(navigator.bluetooth) : undefined;
const bluetoothSetup = bluetooth && prepare(bluetooth);
if (bluetooth) {
  bluetooth.onLog((line) => log.add(line));
  void bluetooth.setRider(profile.riderKg, profile.bikeKg);
}
const sensors = "bluetooth" in navigator ? {
  speed: new SpeedCadenceSensor(navigator.bluetooth, "Speed sensor"),
  cadence: new SpeedCadenceSensor(navigator.bluetooth, "Cadence sensor"),
  heartRate: new HeartRateMonitor(navigator.bluetooth),
} : undefined;
for (const [kind, sensor] of Object.entries(sensors ?? {}) as [DeviceKind, Sensor & { onLog(cb: (line: string) => void): void }][]) {
  sensor.onLog((line) => log.add(line));
  sensor.onReading((reading) => {
    heartRate.update(reading.heartRateBpm, reading.timestamp);
    // Whatever a sensor measures is used, also if it was connected with the other button.
    sensorCadence.update(reading.cadenceRpm, reading.timestamp);
    sensorSpeed.update(reading.speedKmh, reading.timestamp);
  });
  let previousState = sensor.state;
  sensor.onStateChange((state) => {
    if (state !== "connected" && kind === "heartRate") heartRate.clear();
    if (state === "disconnected" && previousState === "connected" && !isDisconnecting) {
      controls.setMessage(`The connection with ${sensor.name} was lost. Many sensors switch off when nothing moves. Click Connect ${DEVICES[kind]} to use it again.`);
    }
    previousState = state;
    updateScreenLock();
  });
}
/** True while the rider disconnects something, which is not a loss. */
let isDisconnecting = false;
let current = bluetoothSetup ?? pretendSetup;

const setHillFeel = (feel: number) => {
  for (const setup of [pretendSetup, bluetoothSetup]) if (setup) setup.hills.feel = feel;
};
const hillFeel = store.loadHillFeel() ?? DEFAULT_HILL_FEEL;
setHillFeel(hillFeel);

const setRoadFeel = (feel: number) => {
  for (const setup of [pretendSetup, bluetoothSetup]) if (setup) setup.roadFeel.feel = feel;
};
const roadFeel = store.loadRoadFeel() ?? DEFAULT_ROAD_FEEL;
setRoadFeel(roadFeel);
const volume = store.loadVolume() ?? DEFAULT_VOLUME;
const player = new SoundPlayer(volume, (error) => log.add(`No sound: ${error}`));

let steadyPowerW = store.loadSteadyPower() ?? STEADY_POWER.usual;

const controls = showRideControls(document.body, { rider: riderNow, hillFeel, roadFeel, volume, timeOfDay, weather, graphics, steadyPowerW, steadyPower: STEADY_POWER }, {
  connect: bluetoothSetup && sensors && ((kind) => {
    if (kind !== "main") return sensors[kind].connect();
    current = bluetoothSetup;
    return bluetoothSetup.trainer.connect();
  }),
  disconnect: async (kind) => {
    if (kind === "main") return current.load.disconnect();
    isDisconnecting = true;
    try {
      await sensors?.[kind].disconnect();
    } finally {
      isDisconnecting = false;
    }
  },
  pretend: () => {
    current = pretendSetup;
    return pretend.connect();
  },
  changeRider: () => {
    void keepRide(true);
    if (isRiding) ride.isPaused = true;
    trySaving(() => riders.keepProgram(workoutNow()?.id));
    void askProfile(document.body, riderNow(), { title: "User settings" }, (page) => {
      const cancel = addPart(page, "wide", "button");
      cancel.textContent = "Cancel";
      cancel.addEventListener("click", () => location.reload());
    }).then((answers) => {
      trySaving(() => store.save(answers));
      location.reload();
    });
  },
  switchRider: async () => {
    await keepRide(true);
    trySaving(() => riders.askAgain());
    location.reload();
  },
  setPaused: (isPaused) => {
    void keepRide(true);
    ride.isPaused = isPaused;
    program?.run.wait();
    log.add(isPaused ? "Paused" : "Continued");
  },
  release: () => {
    program?.run.wait();
    current.hills.release();
  },
  resume: () => current.hills.resume(),
  setHillFeel: (feel) => {
    setHillFeel(feel);
    trySaving(() => store.saveHillFeel(feel));
  },
  setRoadFeel: (feel) => {
    setRoadFeel(feel);
    trySaving(() => store.saveRoadFeel(feel));
  },
  setTimeOfDay: (time) => {
    timeOfDay = time;
    if (isRiding) view.setTimeOfDay(time);
    trySaving(() => store.saveTimeOfDay(time));
  },
  setWeather: (choice) => {
    weather = choice;
    if (isRiding) view.setWeather(choice);
    trySaving(() => store.saveWeather(choice));
  },
  setGraphics: (choice) => {
    guide = choice === "automatic" ? new GraphicsGuide(drawnGraphics) : undefined;
    if (choice === "automatic") controls.setFoundGraphics(drawnGraphics);
    else {
      drawnGraphics = choice;
      if (isRiding) view.setGraphics(choice);
    }
    trySaving(() => saveGraphics(localStorage, choice));
  },
  setVolume: (value) => {
    player.setVolume(value);
    trySaving(() => store.saveVolume(value));
  },
  setSteadyPower: (watts) => {
    steadyPowerW = watts;
    trySaving(() => store.saveSteadyPower(watts));
  },
  saveLog: () => log.save(),
  openRoutes: () => showAllRoutes(),
  openWorkouts: () => workoutMenu.open(),
  openRides: () => void showRides(),
  openData: () => showData(),
});
/** The program that the rider is doing, or chose for the ride. */
const workoutNow = () => (isRiding ? program?.run.workout : planned?.workout);
const openRoutes = () => {
  showAllRoutes();
  controls.show("routes");
};

const training = () => trainingNow(TRAINING, store.loadTrainingId(), store.loadDoneAt());
/** Tells in the menu what comes next. */
const showNextRide = () => {
  const next = training()?.next;
  controls.setNextRide(next ? `Next: ${next.ride.name}` : "");
};
showNextRide();
const stopProgram = () => {
  program?.panel.remove();
  program?.cueCard.remove();
  program = undefined;
  if (isRiding) ride.isEndless = false;
};
const startProgram = (workout: Workout, ftpW: number | undefined) => {
  stopProgram();
  const run = new WorkoutRun(workout, ftpW);
  recordedWorkout = workout.name;
  const isTest = isFtpTest(workout);
  // The graph of a ramp test is drawn for the highest FTP it can find, or its last steps would look the same.
  const panel = showWorkoutPanel(document.querySelector<HTMLElement>(".effort")!, run, highestFtp(workout) ?? ftpW ?? store.loadFtp(), isTest ? () => endTest() : undefined);
  const cueCard = showStageCue(document.querySelector<HTMLElement>(".top")!, picturesOf(treatsOf(countryOf(route))), (step) => describeStep(run, step));
  program = { run, panel, cues: new StageCues(run, Math.random), cueCard, ...(isTest && { test: watchTest(run) }) };
  ride.isEndless = true;
  log.add(`Training program: ${workout.steps.length} steps, ${run.durationS} s, FTP ${ftpW ?? "not needed, in"} W`);
  trySaving(() => {
    if (ftpW) store.saveFtp(ftpW);
    const found = findRide(TRAINING, workout.id);
    if (found) store.saveTrainingId(found.collection.id); // who starts a ride of a collection, follows it
  });
  showNextRide();
};
/** Counts down to a new stage of the program, and says what it is. It changes nothing on the trainer. */
const tellStage = (running: NonNullable<typeof program>) => {
  const cue = running.cues.update(ride.isPaused || current.hills.isReleased);
  running.cueCard.update(cue);
  const { cue: before } = running;
  running.cue = cue;
  if (cue?.kind === "count" && !(before?.kind === "count" && before.left === cue.left)) player.pop(cue.left);
  if (cue?.kind === "stage" && cue !== before) player.stage(cue.change === "harder" ? "up" : cue.change === "easier" ? "down" : "bell");
};
let partyToTry = (["route", "ride", "test", "week", "collection"] as const).find((kind) => kind === new URLSearchParams(location.search).get("party"));
interface Feat {
  occasion: Occasion;
  name: string;
  trophy?: Trophy | undefined;
  /** Whether it was an FTP test, which has a jury. */
  isTest?: boolean;
}
/** Snacks fall from the sky, and there is a daft prize. The menu would hide that, so it waits for `isOver`. */
const party = ({ occasion, name, trophy, isTest }: Feat, isOver = () => {}) => {
  if (recorder.samples.length === 0) return isOver();
  const snacks = treatsOf(countryOf(route));
  const score = isTest ? juryScore(Math.random) : undefined;
  const special = (["cobbles", "gravel"] as const).find((kind) => shareOf(ride.surfaces, kind, ride.road.lengthM) > SPECIAL_SURFACE);
  const prize = prizeFor({ occasion, name, summary: summaryOf(recorder.samples), surface: special ?? "tarmac", snacks, trophy, score }, Math.random);
  if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) view.celebrate({ occasion, snacks, trophy: trophy?.shape, score });
  player.cheer(PRIZE_MS[occasion] / 1000);
  showPrize(document.body, prize, PRIZE_MS[occasion], () => {
    view.stopParty();
    player.stopCheering();
    isOver();
  });
};
/** Marks the program as done if it is a ride of a collection. Returns something to tell the rider about it, and what to celebrate. */
const tick = (workout: Workout): { text: string; feat: Feat } => {
  const isTest = isFtpTest(workout);
  const found = findRide(TRAINING, workout.id);
  if (!found) return { text: "", feat: { occasion: isTest ? "test" : "ride", name: workout.name, isTest } };
  const completed = completes(found, store.loadDone());
  const feat: Feat = {
    isTest, ...completed, ...(isTest && completed.occasion === "ride" && { occasion: "test" }), ...(completed.occasion === "collection" && { trophy: found.collection.trophy }),
  };
  trySaving(() => store.saveDone([found.ride.id], true));
  showNextRide();
  const rides = ridesOf(found.collection);
  const done = store.loadDone();
  const count = rides.filter((ride) => done.has(ride.id)).length;
  const next = nextRide(found.collection, done);
  const text = count === rides.length ? ` You have done all ${count} rides of ${found.collection.name}!` : ` ${count} of ${rides.length} rides of ${found.collection.name} done.${next ? ` Next time: ${next.name}.` : ""}`;
  return { text, feat };
};
/** Makes the trainer easy, and shows what the test found. */
const endTest = () => {
  if (!program?.test) return;
  const { run, test: { result, hasStarted, what } } = program;
  const isLost = current.trainer.state !== "connected";
  stopProgram();
  if (!isLost) current.hills.release();
  void keepRide(true);
  log.add(`FTP test ended after ${run.elapsedS.toFixed(0)} s: ${what} ${result?.measuredW ?? "-"} W, FTP ${result?.ftpW ?? "-"} W`);
  if (isLost) return controls.setMessage("The connection was lost, so the test has no result. Your FTP is not changed.");
  const easy = "The trainer is easy now. Pedal gently for a few minutes. Click Hills on when you want the hills back.";
  if (!result) {
    const why = !hasStarted ? "The test stopped in the warm-up" : highestFtp(run.workout) ? "There was no whole minute with measured power" : "The 20 minutes were not complete, or your power was not measured";
    return controls.setMessage(`${why}, so there is no result. Your FTP is not changed. ${easy}`);
  }
  const { text, feat } = tick(run.workout);
  controls.setMessage(easy + text);
  workoutMenu.showResult(run.workout, { ...result, what, isAtLeast: run.isDone && highestFtp(run.workout) !== undefined, isPretend: pretend.state === "connected" }, () => {
    controls.show(undefined);
    party(feat, () => controls.show("workouts"));
  });
  controls.show("workouts");
};
const workouts = store.loadWorkouts();
const idBefore = riders.takeProgram();
const chosenBefore = workouts.find(({ id }) => id === idBefore) ?? findWorkout(TRAINING, idBefore);
const ftpBefore = store.loadFtp();
if (chosenBefore && (ftpBefore || !needsFtp(chosenBefore))) planned = { workout: chosenBefore, ftpW: ftpBefore };
const workoutMenu = showWorkoutMenu(controls.workoutMenu, workouts, TRAINING, () => chosenRoute.name, {
  read: async (file) => {
    if (file.size > LARGEST_WORKOUT_BYTES) throw new WorkoutProblem("This file is too large to be a training program.");
    const { name, steps, cues } = readWorkoutFile(new Uint8Array(await file.arrayBuffer()));
    return { id: crypto.randomUUID(), name: cleanWorkoutName(name ?? file.name.replace(/\.\w+$/, "")), steps, cues };
  },
  save: (workout) => {
    store.saveWorkout(workout);
    share();
  },
  remove: (workout) => {
    store.removeWorkout(workout.id);
    share();
    if (program?.run.workout === workout) stopProgram();
    if (planned?.workout === workout) planned = undefined;
  },
  ftpW: () => store.loadFtp(),
  saveFtp: (ftpW) => {
    store.saveFtp(ftpW);
    share();
  },
  done: () => store.loadDone(),
  setDone: (ids, isDone) => {
    store.saveDone(ids, isDone);
    showNextRide();
    share();
  },
  training,
  follow: (of) => {
    store.saveTrainingId(of?.id ?? "");
    showNextRide();
    share();
  },
  riderKg: profile.riderKg,
  isRiding: () => isRiding,
  current: workoutNow,
  start: (workout, ftpW) => {
    if (!isRiding) {
      planned = { workout, ftpW };
      if (ftpW) trySaving(() => store.saveFtp(ftpW));
      return controls.show(undefined);
    }
    startProgram(workout, ftpW);
    controls.show(current.trainer.state === "connected" ? undefined : "settings");
  },
  stop: () => {
    planned = undefined;
    stopProgram();
  },
  chooseRoute: openRoutes,
});
const isBusy = () => hasStarted || [current.trainer, ...Object.values(sensors ?? {})].some(({ state }) => state !== "disconnected");
const showAllRoutes = showRouteMenu(controls.routeMenu, FAMOUS_ROUTES, STANDARD, ownRoutes, COLLECTIONS, () => chosenRoute, {
  read: async (file) => {
    if (file.size > LARGEST_FILE_BYTES) throw new RouteProblem("This file is too large to be a normal ride.");
    const { name, points } = readGpx(await file.text());
    const seed = crypto.getRandomValues(new Uint16Array(1))[0]!;
    const { route, hasHeights } = routeFromTrack(points, name ?? file.name.replace(/\.\w+$/, ""), crypto.randomUUID(), seed);
    return { route: await withCountry(route), hasHeights };
  },
  save: async (made) => {
    await routeStore.save(made);
    share();
  },
  remove: async ({ id }) => {
    await routeStore.remove(id);
    share();
    await forgetMaps([id]).catch((error: unknown) => log.add(`Saved land was not deleted: ${error}`));
  },
  countryOf,
  isRiding: () => isRiding,
  ride: ({ id }) => {
    trySaving(() => {
      store.saveRouteId(id);
      if (isRiding) riders.keepProgram(workoutNow()?.id);
    });
    if (isRiding) return location.reload();
    chosenRoute = summaryWith(id);
    controls.show(undefined);
  },
  isBusy: () => isRiding && isBusy(),
  offline: offlineRoutes(async (id) => ownRoutes.find((own) => own.id === id) ?? loadBuiltIn(id), (id) => [FAMOUS_ROUTES, ...COLLECTIONS.map(({ routes }) => routes)].some((all) => all.some((one) => one.id === id)), isGameKept),
});
const showRides = showRideList(controls.rideMenu, {
  list: async () => {
    const now = rideNow();
    const kept = await rideStore.list().catch((error: unknown) => {
      log.add(`Rides could not be read: ${error}`);
      if (!now) throw error;
      return [];
    });
    return [...(now ? [now] : []), ...kept.filter(({ id }) => id !== recordedId)];
  },
  currentId: recordedId,
  isShared: sync !== undefined,
  save: (saved) => saveFile(rideFileName(saved), saved.fit, "application/vnd.ant.fit"),
  remove: async ({ id }) => {
    const isNow = id === recordedId;
    if (isNow) isDeleted = true;
    try {
      await rideStore.remove(id);
    } catch (error) {
      isDeleted = false;
      throw error;
    }
    share();
    const shared = sync?.rides(slot).catch(notShared);
    if (!isNow) return;
    await shared;
    location.reload();
  },
});
/** Shows the ride that was just done, with the button for its file. */
const showThisRide = () => {
  if (recorder.samples.length < SHORTEST_RIDE_S || controls.isMenuOpen()) return;
  void showRides(recordedId);
  controls.show("rides");
};
/** Tells the rider that it is done. */
const tellDone = async (message: string) => {
  await keepRide(true);
  controls.setMessage(couldNotSave ? `${message} Your ride cannot be kept in this browser, so save its file now.` : `${message} Your ride is saved.`);
};
if (folderView) showFolder(controls.dataMenu, folderView);
if (folderView?.kind === "waiting") controls.setMessage("Your shared folder has to be allowed again: open Profiles and click Allow the shared folder. You can also just ride, and do it later.");
if (folderView && "problem" in folderView && folderView.problem) controls.setMessage(`${folderView.problem} You can ride as usual.`);
const showData = showDataMenu(controls.dataMenu, {
  // Asks for the routes again, so that a problem is told to the rider and no routes are missing without a word.
  save: async () => {
    await keepRide(true);
    if (!store.loadRiderId()) store.saveRiderId(crypto.randomUUID());
    saveFile(`watt-fee-data-${fileNameOf(profile.name)}${new Date().toISOString().slice(0, 10)}.json`, writeBackup({ data: store.loadAll(), routes: await routeStore.list(), rides: await rideStore.list() }), "application/json");
  },
  read: dataReader(riders),
  isBusy,
});
const updateScreenLock = keepScreenOn(() => [current.trainer, ...Object.values(sensors ?? {})].some(({ state }) => state !== "disconnected"), (error) => log.add(`The screen may turn off: ${error}`));
// May not complete while the page closes, so nothing relies on it.
window.addEventListener("pagehide", () => {
  current.load.release();
  void keepRide(true);
});

// Something can be changed in the app while this page is open, or the other way round.
window.addEventListener("focus", () => {
  sync?.data(slot).then((hasChanged) => {
    if (hasChanged && !isBusy()) controls.setMessage("Something was changed in another place. Reload the page to see it (Cmd+R on a Mac, Ctrl+R on Windows).");
    return sync.rides(slot);
  }).catch(notShared);
});

// While the page is hidden the ride waits, and nothing would stop the shaking.
document.addEventListener("visibilitychange", () => document.hidden && current.roadFeel.update("tarmac", 0));

window.addEventListener("keydown", (event) => {
  if (!isRiding || pretend.state !== "connected" || event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) return;
  if (event.key === "ArrowUp") pretend.changeRiderPower(10);
  else if (event.key === "ArrowDown") pretend.changeRiderPower(-10);
  else if (event.key === "ArrowRight") pretend.changeRiderCadence(5);
  else if (event.key === "ArrowLeft") pretend.changeRiderCadence(-5);
  else return;
  event.preventDefault();
  const { powerW, cadenceRpm } = pretend.chosen;
  const isPower = event.key === "ArrowUp" || event.key === "ArrowDown";
  controls.showChoice(isPower && pretend.isHolding ? "Your training program decides the power. To change it, use − and + in the program, or skip the step." : `You set ${powerW} W at ${cadenceRpm} rpm`);
});

const shown = ({ state, name }: Sensor, note?: string) => ({ connection: state, name, ...(note && { note }) });

const NOT_CONNECTED = { connection: "disconnected", name: "" } as const;
/** Tells the panel with the buttons what is connected. `load` is what the trainer does now. */
const showDevices = (load: string, heartRateBpm?: number, estimatedAt?: string) => {
  const { trainer, hills } = current;
  const { simulation: hasHills, targetPower: canHold, roadFeel: hasRoadFeel = false } = trainer.capabilities;
  controls.update({
    devices: {
      main: { connection: trainer.state, name: trainer.name, note: hasHills ? load : "measures your power. You see the hills, but cannot feel them." },
      speed: sensors ? shown(sensors.speed) : NOT_CONNECTED,
      cadence: sensors ? shown(sensors.cadence) : NOT_CONNECTED,
      heartRate: sensors ? shown(sensors.heartRate, heartRateBpm === undefined ? "no clear heartbeat yet. If it is a strap, wet the contacts, tighten it and wait about 10 seconds." : undefined) : NOT_CONNECTED,
    },
    hasHills, hasRoadFeel, canRelease: hasHills || canHold, hasProgram: program !== undefined, isReleased: hills.isReleased, hasStarted, isPaused: isRiding && ride.isPaused, estimatedAt,
  });
};

/** Shows the start page, until the rider goes and the route is there. */
const route = await new Promise<Route>((resolve) => {
  const lobby = showLobby(document.body, profile.name ?? "", {
    openSensors: bluetooth && (() => controls.show("devices")),
    setPretend: (isPretend) => {
      if (!isPretend) return void pretend.disconnect();
      current = pretendSetup;
      void pretend.connect();
    },
    openRoutes,
    openWorkouts: () => {
      workoutMenu.open();
      controls.show("workouts");
    },
    removeWorkout: () => (planned = undefined),
    ride: async () => {
      const { id, name } = chosenRoute;
      const found = ownRoutes.find((own) => own.id === id) ?? await loadBuiltIn(id).catch((error: unknown) => log.add(`The route could not be loaded: ${error}`));
      if (!found) throw new Error(`${name} could not be loaded. Without internet, you can ride the routes that you rode before or saved for offline.`);
      clearInterval(timer);
      controls.setMessage("");
      lobby.close();
      resolve(found);
    },
  });
  const update = () => {
    showDevices("ready", heartRate.get(Date.now()));
    const all: Sensor[] = [...(current === pretendSetup ? [] : [current.trainer]), ...Object.values(sensors ?? {})];
    lobby.update({
      sensors: all.filter(({ state }) => state === "connected").map(({ name }) => name), isPretend: pretend.state === "connected",
      route: chosenRoute, workout: planned?.workout, ftpW: store.loadFtp(), nextRide: training()?.next?.ride.name,
    });
  };
  document.body.classList.add("in-lobby");
  controls.show(undefined);
  update();
  const timer = setInterval(update, 200);
});
const ride = new Ride(route, [{ id: "me", massKg: profile.riderKg + profile.bikeKg }]);
const rider = ride.riders[0]!;
const place = { name: route.name, country: countryOf(route), flag: route.location?.flag };
const loading = showLoading(document.body, ride.road, place);
const LAND = 0.85; // so much of the loading is getting the real land
let ground: Ground | undefined;
if (location.protocol === "watt-fee:") useMapsFrom("maps/"); // the desktop app brings the maps of all routes in the game
if (route.location) {
  try {
    const { location } = route;
    const { drawn } = ride.road;
    const parts = [0, 0, 0];
    const show = (which: number) => (part: number) => {
      parts[which] = part;
      const what = ["hills", "woods and water", "villages and side roads"][parts.findIndex((one) => one < 1)];
      loading.show(`Loading the real ${what ?? "land"}`, (LAND * parts.reduce((a, b) => a + b)) / parts.length);
    };
    // Without the map of woods and water there are still real hills.
    const covers = CoverTiles.around(location, drawn, show(1)).catch((error: unknown) => {
      log.add(`The real woods and water could not be loaded: ${error}`);
      return undefined;
    });
    const streets = streetMapAround(location, drawn, show(2)).catch((error: unknown) => {
      log.add(`The real buildings, side roads and rivers could not be loaded: ${error}`);
      return undefined;
    });
    ground = new Ground(await TerrainTiles.around(location, drawn, show(0)), location, await covers, await streets);
  } catch (error) {
    log.add(`The real land could not be loaded: ${error}`);
  }
}
loading.show("Building the road and the houses", LAND);
await letDraw();
const world = new World(ride.road, route.seed, ground, countryOf(route), route.segments[0]!.surfaces, route.setting.crater);
ride.surfaces = world.surfaces;
loading.show("Planting the trees", 0.93);
await letDraw();
const view = new RideView(document.body, ride, world, route.name, sprintPower(profile.riderKg, store.loadFtp()), profile.look ?? "neutral", timeOfDay, weather, Math.floor(Math.random() * 1000), drawnGraphics);
const updateScreen = showRideScreen(document.body, ride, place, profile.name);
document.body.classList.remove("in-lobby");
isRiding = true;
if (planned) startProgram(planned.workout, planned.ftpW);
controls.show(isBusy() ? undefined : "settings");
if (route.location && !ground) controls.setMessage("The real hills could not be loaded, so the land is made up. Check the internet connection and reload the page to try again.");

let previous = performance.now();
let loggedAt = -Infinity;
let wasFinished = false;
let isFirst = true;
if (guide) controls.setFoundGraphics(guide.level);
/** Goes down as soon as the picture is not smooth. While somebody rides, only the sharpness changes, and the rest waits for a pause. */
const adjustGraphics = (pictureMs: number) => {
  if (!guide) return;
  const standsStill = !hasStarted || ride.isPaused;
  if (guide.add(pictureMs, standsStill)) {
    const { level } = guide;
    if (!standsStill) view.setSharpness(level);
    controls.setFoundGraphics(level);
    log.add(`Graphics: ${level}`);
    trySaving(() => saveFoundGraphics(localStorage, level));
  }
  if (standsStill && drawnGraphics !== guide.level) view.setGraphics((drawnGraphics = guide.level));
};
const frame = (now: number) => {
  adjustGraphics(now - previous);
  const elapsedS = Math.min(LONGEST_FRAME_S, Math.max(0, (now - previous) / 1000));
  previous = now;
  const { trainer, hills, target } = current;
  const time = Date.now();
  const [speedKmh, cadenceRpm] = [sensorSpeed.get(time), sensorCadence.get(time)];
  // Measured power always wins. A trainer that is lost for a moment is not replaced by a guess.
  const estimatedW = trainer.state === "disconnected" ? estimatePower(steadyPowerW, { speedKmh, cadenceRpm }) : undefined;
  rider.powerW = estimatedW ?? power.get(time);
  rider.cadenceRpm = cadenceRpm ?? cadence.get(time);
  hasStarted ||= (rider.powerW ?? 0) > 0; // the clock starts with the first push
  if (hasStarted) ride.advance(elapsedS);
  const heartRateBpm = heartRate.get(time);
  if (hasStarted && !ride.isPaused && !wasFinished) {
    const { east, north, height } = ride.roadAt(rider);
    isPretendRide ||= pretend.state === "connected";
    recorder.add({
      timeS: time / 1000, distanceM: rider.riddenM, speedMps: rider.speedMps, heightM: height, ...(route.location && toDegrees(route.location, east, north)),
      powerW: estimatedW === undefined ? rider.powerW : undefined, // a guess is not a measurement
      cadenceRpm: rider.cadenceRpm, heartRateBpm,
    });
    if (now - savedAt >= SAVE_RIDE_EVERY_MS) {
      savedAt = now;
      void keepRide();
    }
  }
  // Only with `npm run dev`, to look at a party without riding for it: /ride.html?party=collection
  if (import.meta.env.DEV && partyToTry && recorder.samples.length === SHORTEST_RIDE_S) {
    party({ occasion: partyToTry, name: partyToTry === "route" ? route.name : "Test party", isTest: partyToTry === "test", trophy: partyToTry === "collection" ? TRAINING[Math.floor(Math.random() * TRAINING.length)]!.trophy : undefined });
    partyToTry = undefined;
  }
  if (ride.isFinished && !wasFinished) {
    party({ occasion: "route", name: route.name }, showThisRide);
    void tellDone(rider.position.isBack ? "You are back at the start. Well done!" : "You made it to the finish. Well done!");
  }
  wasFinished = ride.isFinished; // a program that starts after the finish goes on from there
  if (program && !ride.isPaused && !hills.isReleased) {
    const { run } = program;
    // The trainer's own cadence, because that is what decides when it lets go.
    run.advance(elapsedS, { powerW: rider.powerW, cadenceRpm: cadence.get(time) ?? rider.cadenceRpm });
    program.test?.add(elapsedS, estimatedW === undefined ? rider.powerW : undefined);
    if (run.isDone && !program.test) {
      const { text, feat } = tick(run.workout);
      stopProgram();
      party(feat, showThisRide);
      void tellDone(`Training program finished. Well done!${text} The hills are back, and if you ride on, that is added to your ride.`);
    }
  }
  if (program?.test?.isOver) endTest();
  const { gradientPercent } = ride.roadAt(rider);
  const hasHills = trainer.capabilities.simulation;
  const canHold = trainer.capabilities.targetPower;
  const isWaiting = ride.isPaused || program?.run.isWaiting;
  const targetW = isWaiting || hills.isReleased || !canHold ? undefined : program?.run.targetW;
  if (hasStarted && trainer.state === "connected") {
    if (targetW !== undefined) target.hold(targetW);
    else {
      target.letGo();
      // In a 20-minute test every rider gets the same easy slope, however strong they want to feel the hills.
      const isSteady = !isWaiting && program?.run.step.step.isSteady;
      if (hasHills) hills.update(isWaiting || ride.isFinished ? 0 : isSteady ? STEADY_PERCENT : gradientPercent, now, isSteady ? 1 : undefined);
    }
    // Never while the trainer holds a power, and never while the rider asked for easy pedalling.
    current.roadFeel.update(targetW !== undefined || program?.test || isWaiting || hills.isReleased || ride.isFinished ? "tarmac" : ride.surfaceAt(rider), rider.speedMps);
  }
  if (hasStarted && now - loggedAt >= LOG_RIDE_EVERY_MS) {
    loggedAt = now;
    log.add(`Ride: ${rider.riddenM.toFixed(0)} m, ${(rider.speedMps * 3.6).toFixed(1)} km/h, road ${gradientPercent.toFixed(1)} %, trainer ${targetW === undefined ? `${hills.trainerPercent} %` : `target ${targetW} W`}, power ${rider.powerW?.toFixed(0) ?? "-"} W${estimatedW === undefined ? "" : " (estimated)"}`);
  }
  view.draw(ride.isPaused ? 0 : elapsedS, elapsedS);
  if (isFirst) loading.close();
  isFirst = false;
  const moves = !ride.isPaused && !ride.isFinished;
  player.update(rideSounds({ speedMps: moves ? rider.speedMps : 0, powerW: rider.powerW, cadenceRpm: rider.cadenceRpm, birds: world.birdsAt(rider.position.distanceM) * birdsAwake(view.sunNow) * (1 - view.falling), rain: view.rain, surface: ride.surfaceAt(rider) }), elapsedS);
  // A real rider's power jumps, so an average is shown. A pretend rider does what was chosen, at once.
  const steadyW = estimatedW ?? (current === pretendSetup ? power : shownPower).get(time);
  updateScreen({ powerW: steadyW, heartRateBpm, isEstimated: estimatedW !== undefined });
  if (program) tellStage(program);
  program?.panel.update({ powerW: steadyW, isPaused: ride.isPaused, note: program.test?.note });
  const load = targetW !== undefined ? `holds ${targetW} W for your training program` : hills.isReleased ? "released, easy pedalling" : `hill on the trainer ${hills.trainerPercent.toFixed(1)} %`;
  showDevices(load, heartRateBpm, estimatedW === undefined ? undefined : speedKmh !== undefined ? `${STEADY.speedKmh} km/h` : `${STEADY.cadenceRpm} rpm`);
  requestAnimationFrame(frame);
};
loading.show("Drawing the first picture", 0.97);
await letDraw();
requestAnimationFrame(frame);
