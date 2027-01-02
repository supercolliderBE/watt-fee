// SPDX-License-Identifier: AGPL-3.0-or-later
/// <reference types="vite/client" />
import { readFitRide } from "../adapters/files/fit-ride.ts";
import { SoundPlayer } from "../adapters/sound/sound-player.ts";
import { writeBackup } from "../adapters/storage/backup.ts";
import { Riders } from "../adapters/storage/riders.ts";
import { STEADY_POWER } from "../core/estimated-power.ts";
import { DEFAULT_HILL_FEEL } from "../core/ride/hill-control.ts";
import { DEFAULT_ROAD_FEEL } from "../core/ride/road-feel.ts";
import { sprintPower } from "../core/ride/posture.ts";
import { birdsAwake } from "../core/ride/day.ts";
import { DEFAULT_VOLUME, rideSounds } from "../core/ride/ride-sounds.ts";
import { factsOf, type RideFacts } from "../core/ride/history.ts";
import { Ride } from "../core/ride/ride.ts";
import { toDegrees } from "../core/route/location.ts";
import { TRAINING } from "../core/workout/collections/all.ts";
import { loadCloseUp, PHOTO_SHARPNESS } from "../render/close-up.ts";
import { RideView } from "../render/ride-view.ts";
import { loadRiderBody } from "../render/rider-body.ts";
import { showDataMenu } from "../ui/data-menu.ts";
import { keepScreenOn } from "../ui/keep-screen-on.ts";
import { askProfile } from "../ui/profile-form.ts";
import { showRideControls } from "../ui/ride-controls.ts";
import { rideFileName, showRideList } from "../ui/ride-list.ts";
import { letDraw, showLoading } from "../ui/loading-screen.ts";
import { showRideMap } from "../ui/ride-map.ts";
import { addPart, showRideScreen } from "../ui/ride-screen.ts";
import { showFolder } from "../ui/folder-menu.ts";
import { fileNameOf, saveFile } from "../ui/save-file.ts";
import { SessionLog } from "../ui/session-log.ts";
import { keepsLeft } from "../world/driving-side.ts";
import { World } from "../world/generate.ts";
import { treatsOf } from "../world/roadside.ts";
import { beforeRide } from "./before-ride.ts";
import { Devices } from "./devices.ts";
import { openFolder } from "./folder.ts";
import { dataReader, findRider } from "./find-rider.ts";
import { GraphicsLevel } from "./graphics-level.ts";
import { keepGame } from "./offline.ts";
import { type Feat, party } from "./party.ts";
import { RideKeeper, SHORTEST_RIDE_S } from "./ride-keeper.ts";
import { countryOf, Routes } from "./routes.ts";
import { describeLoad, setLoad } from "./trainer-load.ts";
import { Training } from "./training.ts";

// The page of the game. It connects the parts, in this order: who rides, the sensors and the menus, the page before the
// ride, the land and the view, and then the ride itself, picture by picture.

const LONGEST_FRAME_S = 1; // while the page is hidden nothing is drawn, and the ride waits
const LOG_RIDE_EVERY_MS = 5000;
const SHARE_AFTER_MS = 1000; // so that moving a slider is one change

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
const addLog = (line: string) => log.add(line);
const { sync, view: folderView } = await openFolder(riders, addLog);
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
const rideStore = riders.rides(slot);
/** The FTP can change during a ride, when a training program starts. */
const riderNow = () => store.load() ?? profile;
document.body.replaceChildren();
document.body.style.cssText = "margin: 0; overflow: hidden";

/** There is none before the rider goes. */
let riding: { ride: Ride; view: RideView } | undefined;
let hasStarted = false;
const isRiding = () => riding !== undefined;
const isBusy = () => hasStarted || devices.isInUse;
const say = (message: string) => controls.setMessage(message);

const routes = await Routes.load({ table: riders.routes(slot), isGameKept, log: addLog, share }, store.loadRouteId());
const keeper = new RideKeeper({
  save: (ride) => rideStore.save(ride),
  share: sync && ((ride) => sync.ride(slot, ride).then(() => {}, notShared)),
  failed: (error) => {
    log.add(`The ride could not be kept: ${error}`);
    say("Your ride cannot be kept in this browser. You can still save it as a file under My rides, before you close this page.");
  },
});
const devices = new Devices(navigator.bluetooth, profile, { log: addLog, say, letGo: () => training.wait(), changed: () => updateScreenLock() });
const hillFeel = store.loadHillFeel() ?? DEFAULT_HILL_FEEL;
const roadFeel = store.loadRoadFeel() ?? DEFAULT_ROAD_FEEL;
devices.setHillFeel(hillFeel);
devices.setRoadFeel(roadFeel);
devices.steadyPowerW = store.loadSteadyPower() ?? STEADY_POWER.usual;
const volume = store.loadVolume() ?? DEFAULT_VOLUME;
const player = new SoundPlayer(volume, (error) => log.add(`No sound: ${error}`));
const graphics = new GraphicsLevel(trySaving, (level) => controls.setFoundGraphics(level));
let timeOfDay = store.loadTimeOfDay() ?? "changes";
let weather = store.loadWeather() ?? "changes";

/** The place of the picture and the numbers. Below the buttons, which are there before them. */
const scene = document.createElement("div");
document.body.append(scene);
const controls = showRideControls(document.body, { rider: riderNow, hillFeel, roadFeel, volume, timeOfDay, weather, graphics: graphics.choice, steadyPowerW: devices.steadyPowerW, steadyPower: STEADY_POWER }, {
  connect: devices.hasBluetooth ? (kind) => devices.connect(kind) : undefined,
  disconnect: (kind) => devices.disconnect(kind),
  pretend: () => devices.startPretending(),
  changeRider: () => {
    void keeper.keep(true);
    if (riding) riding.ride.isPaused = true;
    trySaving(() => riders.keepProgram(training.workout?.id));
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
    await keeper.keep(true);
    trySaving(() => riders.askAgain());
    location.reload();
  },
  setPaused: (isPaused) => {
    void keeper.keep(true);
    if (riding) riding.ride.isPaused = isPaused;
    training.wait();
    log.add(isPaused ? "Paused" : "Continued");
  },
  release: () => {
    training.wait();
    devices.current.hills.release();
  },
  resume: () => devices.current.hills.resume(),
  setHillFeel: (feel) => {
    devices.setHillFeel(feel);
    trySaving(() => store.saveHillFeel(feel));
  },
  setRoadFeel: (feel) => {
    devices.setRoadFeel(feel);
    trySaving(() => store.saveRoadFeel(feel));
  },
  setTimeOfDay: (time) => {
    timeOfDay = time;
    riding?.view.setTimeOfDay(time);
    trySaving(() => store.saveTimeOfDay(time));
  },
  setWeather: (choice) => {
    weather = choice;
    riding?.view.setWeather(choice);
    trySaving(() => store.saveWeather(choice));
  },
  setGraphics: (choice) => graphics.choose(choice),
  setVolume: (value) => {
    player.setVolume(value);
    trySaving(() => store.saveVolume(value));
  },
  setSteadyPower: (watts) => {
    devices.steadyPowerW = watts;
    trySaving(() => store.saveSteadyPower(watts));
  },
  saveLog: () => log.save(),
  openRoutes: () => showAllRoutes(),
  openWorkouts: () => training.openMenu(),
  openRides: () => void showRides(),
  openData: () => showData(),
});
const openRoutes = () => {
  showAllRoutes();
  controls.show("routes");
};
const training = new Training({ controls, devices, keeper, player, store, riderKg: profile.riderKg, log: addLog, trySaving, share, openRoutes, routeName: () => routes.chosen.name }, riders.takeProgram());
const showAllRoutes = routes.showMenu(controls.routeMenu, {
  isRiding,
  isBusy: () => isRiding() && isBusy(),
  ride: (id) => {
    trySaving(() => {
      store.saveRouteId(id);
      if (isRiding()) riders.keepProgram(training.workout?.id);
    });
    if (isRiding()) return location.reload();
    routes.choose(id);
    controls.show(undefined);
  },
});
const factsOfRides = new Map<string, RideFacts>();
const showRides = showRideList(controls.rideMenu, {
  list: async () => {
    const { ride: now } = keeper;
    const kept = await rideStore.list().catch((error: unknown) => {
      log.add(`Rides could not be read: ${error}`);
      if (!now) throw error;
      return [];
    });
    return [...(now ? [now] : []), ...kept.filter(({ id }) => id !== keeper.id)];
  },
  currentId: keeper.id,
  factsOf: (saved) => {
    const known = factsOfRides.get(saved.id);
    if (known?.ride.summary.endS === saved.summary.endS) return { ...known, ride: saved };
    const facts = factsOf(saved, readFitRide(saved.fit), routes.lengthOf(saved.routeName));
    factsOfRides.set(saved.id, facts);
    return facts;
  },
  isShared: sync !== undefined,
  save: (saved) => saveFile(rideFileName(saved), saved.fit, "application/vnd.ant.fit"),
  remove: async ({ id }) => {
    const isNow = id === keeper.id;
    if (isNow) keeper.isDeleted = true;
    try {
      await rideStore.remove(id);
    } catch (error) {
      if (isNow) keeper.isDeleted = false;
      throw error;
    }
    share();
    const shared = sync?.rides(slot).catch(notShared);
    if (!isNow) return;
    await shared;
    location.reload();
  },
});
if (folderView) showFolder(controls.dataMenu, folderView);
if (folderView?.kind === "waiting") say("Your shared folder has to be allowed again: open Profiles and click Allow the shared folder. You can also just ride, and do it later.");
if (folderView && "problem" in folderView && folderView.problem) say(`${folderView.problem} You can ride as usual.`);
const showData = showDataMenu(controls.dataMenu, {
  // Asks for the routes again, so that a problem is told to the rider and no routes are missing without a word.
  save: async () => {
    await keeper.keep(true);
    if (!store.loadRiderId()) store.saveRiderId(crypto.randomUUID());
    saveFile(`watt-fee-data-${fileNameOf(profile.name)}${new Date().toISOString().slice(0, 10)}.json`, writeBackup({ data: store.loadAll(), routes: await riders.routes(slot).list(), rides: await rideStore.list() }), "application/json");
  },
  read: dataReader(riders),
  isBusy,
});

const updateScreenLock = keepScreenOn(() => devices.isInUse, (error) => log.add(`The screen may turn off: ${error}`));
// May not complete while the page closes, so nothing relies on it.
window.addEventListener("pagehide", () => {
  devices.current.load.release();
  void keeper.keep(true);
});

// Something can be changed in the app while this page is open, or the other way round.
window.addEventListener("focus", () => {
  sync?.data(slot).then((hasChanged) => {
    if (hasChanged && !isBusy()) say("Something was changed in another place. Reload the page to see it (Cmd+R on a Mac, Ctrl+R on Windows).");
    return sync.rides(slot);
  }).catch(notShared);
});

// While the page is hidden the ride waits, and nothing would stop the shaking.
document.addEventListener("visibilitychange", () => document.hidden && devices.current.roadFeel.update("tarmac", 0));

window.addEventListener("keydown", (event) => {
  const { pretend } = devices;
  if (!isRiding() || !devices.isPretending || event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) return;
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

const showDevices = (load: string, heartRateBpm: number | undefined, estimatedAt?: string) =>
  controls.update({ ...devices.shown(load, heartRateBpm), hasProgram: training.isRunning, hasStarted, isPaused: riding?.ride.isPaused ?? false, estimatedAt });

const land = await beforeRide({
  name: profile.name ?? "", controls, devices, routes, training, store, openRoutes, showDevices: () => showDevices("ready", devices.effortAt(Date.now()).heartRateBpm),
});

const { route } = land;
keeper.routeName = route.name;
const ride = new Ride(route, [{ id: "me", massKg: profile.riderKg + profile.bikeKg }], keepsLeft(countryOf(route)));
const rider = ride.riders[0]!;
const place = { name: route.name, country: countryOf(route), flag: route.location?.flag };
const loading = showLoading(document.body, ride.road, place);
const LAND = 0.85; // so much of the loading is getting the real land
const showLand = setInterval(() => loading.show(`Loading the real ${land.what}`, LAND * land.part), 100);
const ground = await land.ground();
clearInterval(showLand);
loading.show("Building the road and the houses", LAND);
await letDraw();
const world = new World(ride.road, route.seed, ground, countryOf(route), route.segments[0]!.surfaces, route.setting.crater, route.segments[0]!.streetM, route.segments[0]!.widths);
ride.surfaces = world.surfaces;
loading.show("Planting the trees", 0.93);
await letDraw();
// "Automatic" starts at "normal", and often goes up when the ride has begun.
const hasCloseUp = graphics.drawn === "beautiful" || (graphics.choice === "automatic" && graphics.drawn !== "simple");
const look = profile.look ?? "neutral";
const [closeUp, body] = hasCloseUp ? await Promise.all([loadCloseUp(PHOTO_SHARPNESS, world.houses), loadRiderBody(look)]).catch((error: unknown) => {
  console.warn("Riding without photographs", error); // without internet, for example
  return [];
}) : [];
const view = new RideView(scene, ride, world, route.name, sprintPower(profile.riderKg, store.loadFtp()), look, timeOfDay, weather, Math.floor(Math.random() * 1000), graphics.drawn, closeUp, body);
const updateScreen = showRideScreen(scene, ride, place, profile.name);
const updateMap = showRideMap(controls.panel, ride.road, ground && {
  coverAt: (east, north) => world.land.coverAt(east, north), heightAt: (east, north) => ground.heightAt(east, north), ways: ground.ways ?? [],
});
document.body.classList.remove("in-lobby");
riding = { ride, view };
graphics.view = view;
graphics.tell();
const snacks = treatsOf(countryOf(route));
const celebrate = (feat: Feat, isOver = () => {}) => party(feat, { ride, view, samples: keeper.samples, player, snacks }, isOver);
training.begin({ ride, snacks, party: celebrate });
controls.show(isBusy() ? undefined : "settings");
if (route.location && !ground) say("The real hills could not be loaded, so the land is made up. Check the internet connection and reload the page to try again.");

/** Shows the ride that was just done, with the button for its file. */
const showThisRide = () => {
  if (!keeper.ride || controls.isMenuOpen()) return;
  void showRides(keeper.id);
  controls.show("rides");
};
/** Celebrates, and tells the rider that it is done. */
const finish = async (feat: Feat, message: string) => {
  celebrate(feat, showThisRide);
  await keeper.keep(true);
  say(keeper.couldNotSave ? `${message} Your ride cannot be kept in this browser, so save its file now.` : `${message} Your ride is saved.`);
};
let partyToTry = (["route", "ride", "test", "week", "collection"] as const).find((kind) => kind === new URLSearchParams(location.search).get("party"));

let previous = performance.now();
let loggedAt = -Infinity;
let wasFinished = false;
let isFirst = true;
const frame = (now: number) => {
  graphics.addPicture(now - previous, !hasStarted || ride.isPaused, addLog);
  const elapsedS = Math.min(LONGEST_FRAME_S, Math.max(0, (now - previous) / 1000));
  previous = now;
  const { current } = devices;
  const time = Date.now();
  const effort = devices.effortAt(time);
  const { heartRateBpm, measuredW } = effort;
  rider.powerW = effort.powerW;
  rider.cadenceRpm = effort.cadenceRpm;
  hasStarted ||= (rider.powerW ?? 0) > 0; // the clock starts with the first push
  if (hasStarted) ride.advance(elapsedS);
  if (hasStarted && !ride.isPaused) {
    const { east, north, height } = ride.roadAt(rider);
    keeper.isPretend ||= devices.isPretending;
    keeper.add({
      timeS: time / 1000, distanceM: rider.riddenM, speedMps: rider.speedMps, heightM: height, ...(route.location && toDegrees(route.location, east, north)),
      powerW: measuredW, cadenceRpm: rider.cadenceRpm, heartRateBpm, // a guess is not a measurement
    }, now);
  }
  // Only with `npm run dev`, to look at a party without riding for it: /ride.html?party=collection
  if (import.meta.env.DEV && partyToTry && keeper.samples.length === SHORTEST_RIDE_S) {
    celebrate({ occasion: partyToTry, name: partyToTry === "route" ? route.name : "Test party", isTest: partyToTry === "test", trophy: partyToTry === "collection" ? TRAINING[Math.floor(Math.random() * TRAINING.length)]!.trophy : undefined });
    partyToTry = undefined;
  }
  if (ride.isFinished && !wasFinished) {
    void finish({ occasion: "route", name: route.name }, rider.position.isBack ? "You are back at the start. Well done!" : "You made it to the finish. Well done!");
  }
  wasFinished = ride.isFinished;
  const done = ride.isPaused || current.hills.isReleased ? undefined : training.advance(elapsedS, effort);
  if (done) void finish(done.feat, `Training program finished. Well done!${done.text} The hills are back, and if you ride on, that is added to your ride.`);
  training.endTestIfOver();

  const { gradientPercent } = ride.roadAt(rider);
  const surface = ride.surfaceAt(rider);
  const targetW = setLoad(current, { hasStarted, isWaiting: ride.isPaused || training.isWaiting, gradientPercent, surface, speedMps: rider.speedMps, program: training.asks }, now);
  if (hasStarted && now - loggedAt >= LOG_RIDE_EVERY_MS) {
    loggedAt = now;
    log.add(`Ride: ${rider.riddenM.toFixed(0)} m, ${(rider.speedMps * 3.6).toFixed(1)} km/h, road ${gradientPercent.toFixed(1)} %, trainer ${targetW === undefined ? `${current.hills.trainerPercent} %` : `target ${targetW} W`}, power ${rider.powerW?.toFixed(0) ?? "-"} W${effort.estimatedAt ? " (estimated)" : ""}`);
  }

  view.draw(ride.isPaused ? 0 : elapsedS, elapsedS);
  if (isFirst) loading.close();
  isFirst = false;
  const moves = !ride.isPaused;
  player.update(rideSounds({ speedMps: moves ? rider.speedMps : 0, powerW: rider.powerW, cadenceRpm: rider.cadenceRpm, place: world.soundsAt(rider.position.distanceM), awake: birdsAwake(view.sunNow), falling: view.falling, rain: view.rain, surface }), elapsedS);
  updateMap(ride.riders[0]!.position.distanceM, ride.riders[0]!.position.isBack);
  updateScreen({ powerW: effort.shownW, heartRateBpm, isEstimated: effort.estimatedAt !== undefined });
  training.show(effort.shownW, ride.isPaused);
  showDevices(describeLoad(current, targetW), heartRateBpm, effort.estimatedAt);
  requestAnimationFrame(frame);
};
loading.show("Drawing the first picture", 0.97);
await letDraw();
requestAnimationFrame(frame);
