// SPDX-License-Identifier: AGPL-3.0-or-later
import type { BrowserStorage } from "../adapters/storage/browser-storage.ts";
import { showLobby } from "../ui/lobby.ts";
import type { showRideControls } from "../ui/ride-controls.ts";
import type { Devices } from "./devices.ts";
import type { Land } from "./land.ts";
import type { Routes } from "./routes.ts";
import type { Training } from "./training.ts";

const UPDATE_MS = 200;
const TRY_LAND_AGAIN_MS = 10_000;

interface Deps {
  name: string;
  controls: ReturnType<typeof showRideControls>;
  devices: Devices;
  routes: Routes;
  training: Training;
  store: BrowserStorage;
  /** Tells the panel with the buttons what is connected. */
  showDevices(): void;
  openRoutes(): void;
}

/** Shows the page before the ride, until the rider goes. Gives the route, with its land that may still be loading. */
export function beforeRide({ name, controls, devices, routes, training, store, showDevices, openRoutes }: Deps): Promise<Land> {
  const { ahead } = routes;
  return new Promise((resolve) => {
    const lobby = showLobby(document.body, name, {
      openSensors: devices.hasBluetooth ? () => controls.show("devices") : undefined,
      setPretend: (isPretend) => void (isPretend ? devices.startPretending() : devices.pretend.disconnect()),
      openRoutes,
      openWorkouts: () => {
        training.openMenu();
        controls.show("workouts");
      },
      removeWorkout: () => training.forget(),
      ride: async () => {
        const land = await ahead.load(routes.chosen.id);
        if (!land) throw new Error(`${routes.chosen.name} could not be loaded. Without internet, you can ride the routes that you rode before or saved for offline.`);
        clearInterval(timer);
        controls.setMessage("");
        lobby.close();
        resolve(land);
      },
    });
    let triedAt = performance.now();
    const update = () => {
      if (ahead.land?.hasFailed && ahead.land.part === 1 && performance.now() - triedAt > TRY_LAND_AGAIN_MS) {
        triedAt = performance.now();
        void ahead.load(routes.chosen.id);
      }
      showDevices();
      lobby.update({
        sensors: devices.connectedNames, isPretend: devices.isPretending,
        route: routes.chosen, workout: training.workout, ftpW: store.loadFtp(), nextRide: training.now()?.next?.ride.name,
        landPart: ahead.land?.part, isLandMissing: ahead.land?.hasFailed ?? false,
      });
    };
    document.body.classList.add("in-lobby");
    void ahead.load(routes.chosen.id);
    controls.show(undefined);
    update();
    const timer = setInterval(update, UPDATE_MS);
  });
}
