// SPDX-License-Identifier: AGPL-3.0-or-later
import type { RiderProfile } from "../core/profile.ts";
import { WEATHERS, type WeatherChoice } from "../core/ride/weather.ts";
import { TIMES_OF_DAY, type TimeOfDay } from "../core/ride/day.ts";
import { describeConnectError, NOTHING_CHOSEN } from "./connect-error.ts";
import { CREDITS } from "./credits.ts";
import { faq, works } from "./faq.ts";
import { nameOf } from "./rider-list.ts";

/** What a rider can connect, in the order of the buttons. */
export const DEVICES = {
  main: "trainer or power meter",
  speed: "speed sensor",
  cadence: "cadence sensor",
  heartRate: "heart rate",
};
export type DeviceKind = keyof typeof DEVICES;
const WEATHER_NAMES: Record<WeatherChoice, string> = { changes: "Changes while you ride", dry: "Always dry", rain: "Always rain", snow: "Always snow" };
const TIME_NAMES: Record<TimeOfDay, string> = { changes: "Changes while you ride", day: "Always day", sunset: "Always sunset", night: "Always night" };
const KINDS = Object.keys(DEVICES) as DeviceKind[];

interface Actions {
  /** Absent if this browser has no Bluetooth. */
  connect: ((kind: DeviceKind) => Promise<void>) | undefined;
  disconnect(kind: DeviceKind): Promise<void>;
  pretend(): Promise<void>;
  /** Shows the questions about the rider again. */
  changeRider(): void;
  /** Asks who is riding. */
  switchRider(): void;
  setPaused(isPaused: boolean): void;
  release(): void;
  resume(): void;
  setHillFeel(feel: number): void;
  setRoadFeel(feel: number): void;
  /** From 0 to 1. */
  setVolume(volume: number): void;
  setTimeOfDay(time: TimeOfDay): void;
  setWeather(weather: WeatherChoice): void;
  setSteadyPower(watts: number): void;
  saveLog(): void;
  /** Called each time the rider opens the menu with routes. */
  openRoutes(): void;
  /** The same for the menu with training programs. */
  openWorkouts(): void;
  openRides(): void;
  /** And for the menu about the rider. */
  openData(): void;
}

export interface ControlsState {
  devices: Record<DeviceKind, { connection: "disconnected" | "connecting" | "connected" | "reconnecting"; name: string; note?: string }>;
  hasHills: boolean;
  /** Whether the trainer can imitate cobbles and gravel. */
  hasRoadFeel: boolean;
  /** Whether the trainer can be made easy. */
  canRelease: boolean;
  /** Whether a training program is going on. */
  hasProgram: boolean;
  isReleased: boolean;
  /** What the power is estimated from, such as "90 rpm". Absent if it is measured or unknown. */
  estimatedAt: string | undefined;
  hasStarted: boolean;
  isPaused: boolean;
}

/** The buttons of a ride. Returns functions that update them and show a message. */
export function showRideControls(
  root: HTMLElement, start: { rider: () => RiderProfile; hillFeel: number; roadFeel: number; volume: number; timeOfDay: TimeOfDay; weather: WeatherChoice; steadyPowerW: number; steadyPower: { min: number; max: number } }, actions: Actions,
) {
  const panel = document.createElement("div");
  panel.className = "controls";
  panel.innerHTML = `
    <div class="big"><button id="pause">Pause</button><button id="release">Release</button><button id="menu" aria-controls="settings">Menu</button></div>
    <p id="message" class="card" role="alert"></p>
    <div id="devices" class="card" hidden>
      <div class="heading"><button id="back">‹ Back</button><b>Sensors</b></div>
      <p id="no-bluetooth"><b>This browser cannot connect to sensors.</b> Safari and Firefox do not let web pages use Bluetooth. Open this page in Chrome or Edge on a computer to ride with your trainer, or get the app for Mac or Windows from the <a href="./#app">start page</a>. Everything else works here too.</p>
      <div class="stack">
        ${KINDS.map((kind) => `
        <button id="connect-${kind}">Connect ${DEVICES[kind]}</button>
        <div id="device-${kind}" class="device"><span></span><button aria-label="Disconnect ${DEVICES[kind]}">Disconnect</button></div>`).join("")}
      </div>
      <details>
        <summary>Which ones do I need?</summary>
        <ul>
          <li><b>Smart trainer or smart bike:</b> connect it as trainer. You feel the hills.</li>
          <li><b>Rollers or a simple trainer, with a power meter</b> in the pedals or cranks: connect the power meter.</li>
          <li><b>Rollers or a simple trainer, without a power meter:</b> connect a speed sensor, a cadence sensor, or both. Your power is then estimated, best with a speed sensor on the wheel that turns.</li>
          <li><b>Heart rate</b> is always optional: a strap, armband or watch.</li>
        </ul>
      </details>
    </div>
    <div id="routes" class="card" hidden>
      <div class="heading"><button id="back-from-routes">‹ Back</button><b>Routes</b></div>
    </div>
    <div id="workouts" class="card" hidden>
      <div class="heading"><button id="back-from-workouts">‹ Back</button><b>Training programs</b></div>
    </div>
    <div id="rides" class="card" hidden>
      <div class="heading"><button id="back-from-rides">‹ Back</button><b>My rides</b></div>
    </div>
    <div id="data" class="card" hidden>
      <div class="heading"><button id="back-from-data">‹ Back</button><b>Profiles</b></div>
      <div class="me"><b></b><span></span></div>
      <div class="stack">
        <button id="change-rider">User settings</button>
        <button id="switch-rider">Change rider</button>
      </div>
    </div>
    <div id="answers" class="card" role="dialog" aria-label="Questions and answers" hidden>
      <div class="heading"><button id="back-from-faq">‹ Back to the game</button><b>Questions and answers</b></div>
      <div class="groups">${faq("b")}</div>
      <div class="questions"><b>What was tested?</b>${works("b")}</div>
    </div>
    <div id="credits" class="card" hidden>
      <div class="heading"><button id="back-from-credits">‹ Back</button><b>Credits</b></div>
      ${CREDITS}
    </div>
    <div id="settings" class="card">
      <div class="stack">
        <button id="open-devices"></button>
        <button id="pretend">Try without any sensors</button>
        <button id="open-routes">Routes</button>
        <button id="open-workouts">Training programs<span id="next-ride"></span></button>
      </div>
      <p id="feel-part"><label class="slider">Hill feel <input id="feel" type="range" min="0" max="100" step="10" /> <span id="feel-value"></span></label></p>
      <p id="road-part"><label class="slider">Road feel <input id="road" type="range" min="0" max="100" step="10" /> <span id="road-value"></span></label></p>
      <p><label class="slider">Sound <input id="volume" type="range" min="0" max="100" step="10" /> <span id="volume-value"></span></label></p>
      <p><label class="choice">Time of day <select id="time-of-day">${TIMES_OF_DAY.map((time) => `<option value="${time}">${TIME_NAMES[time]}</option>`).join("")}</select></label></p>
      <p><label class="choice">Weather <select id="weather">${WEATHERS.map((weather) => `<option value="${weather}">${WEATHER_NAMES[weather]}</option>`).join("")}</select></label></p>
      <p id="steady-part"><label class="slider"><span>Your power at <span id="steady-at"></span></span> <input id="steady" type="range" min="${start.steadyPower.min}" max="${start.steadyPower.max}" step="10" /> <span id="steady-value"></span></label></p>
      <div class="stack">
        <button id="open-rides">My rides</button>
        <button id="open-data">Profiles</button>
        <button id="open-faq">Questions and answers</button>
        <button id="save-log">Save the log</button>
        <button id="open-credits">Credits</button>
      </div>
    </div>`;
  root.append(panel);
  const find = <T extends HTMLElement = HTMLElement>(selector: string) => panel.querySelector<T>(selector)!;
  const button = (id: string) => find<HTMLButtonElement>(id);
  const [release, pretend, pause, changeRider, menu] = [button("#release"), button("#pretend"), button("#pause"), button("#change-rider"), button("#menu")];
  const setMessage = (text: string) => (find("#message").textContent = text);
  let isReleased = false;
  let isPaused = false;
  let hadStarted = false;
  const settings = find("#settings");
  const deviceMenu = find("#devices");
  const openDevices = button("#open-devices");
  const routeMenu = find("#routes");
  const workoutMenu = find("#workouts");
  const rideMenu = find("#rides");
  const dataMenu = find("#data");
  const credits = find("#credits");
  const questions = find("#answers");
  const showRider = () => {
    const rider = start.rider();
    find(".me b").textContent = nameOf(rider);
    find(".me span").textContent = `${rider.riderKg} kg · bike ${rider.bikeKg} kg · FTP ${rider.ftpW ? `${rider.ftpW} W` : "not set"}`;
  };
  /** Shows one of the menus, or none. */
  const show = (open: "settings" | "devices" | "routes" | "workouts" | "rides" | "data" | "faq" | "credits" | undefined) => {
    questions.hidden = open !== "faq";
    credits.hidden = open !== "credits";
    rideMenu.hidden = open !== "rides";
    dataMenu.hidden = open !== "data";
    routeMenu.hidden = open !== "routes";
    workoutMenu.hidden = open !== "workouts";
    settings.hidden = open !== "settings";
    deviceMenu.hidden = open !== "devices";
    menu.setAttribute("aria-expanded", String(open !== undefined));
  };
  show("settings");
  menu.addEventListener("click", () => show(settings.hidden && deviceMenu.hidden && routeMenu.hidden && workoutMenu.hidden && rideMenu.hidden && dataMenu.hidden && questions.hidden && credits.hidden ? "settings" : undefined));
  for (const [menuName, openMenu, back] of [["devices", openDevices, button("#back")], ["routes", button("#open-routes"), button("#back-from-routes")], ["workouts", button("#open-workouts"), button("#back-from-workouts")], ["rides", button("#open-rides"), button("#back-from-rides")], ["data", button("#open-data"), button("#back-from-data")], ["faq", button("#open-faq"), button("#back-from-faq")], ["credits", button("#open-credits"), button("#back-from-credits")]] as const) {
    openMenu.addEventListener("click", () => {
      if (menuName === "routes") actions.openRoutes();
      if (menuName === "workouts") actions.openWorkouts();
      if (menuName === "rides") actions.openRides();
      if (menuName === "data") {
        showRider();
        actions.openData();
      }
      show(menuName);
      back.focus();
    });
    back.addEventListener("click", () => {
      show(menuName === "faq" ? undefined : "settings"); // the questions lie over the game itself
      (menuName === "faq" ? menu : openMenu).focus();
    });
  }
  questions.addEventListener("keydown", (event) => {
    event.stopPropagation(); // here the arrow keys scroll, and do not change the power of a pretend ride
    if (event.key === "Escape") show(undefined);
  });
  let connectedBefore: DeviceKind[] = [];

  const slider = (id: string, value: number, unit: string, onChange: (value: number) => void) => {
    const input = find<HTMLInputElement>(id);
    const showValue = () => (find(`${id}-value`).textContent = `${input.value} ${unit}`);
    input.value = String(value);
    showValue();
    input.addEventListener("input", () => {
      showValue();
      onChange(input.valueAsNumber);
    });
  };
  slider("#feel", Math.round(start.hillFeel * 100), "%", (percent) => actions.setHillFeel(percent / 100));
  slider("#road", Math.round(start.roadFeel * 100), "%", (percent) => actions.setRoadFeel(percent / 100));
  slider("#volume", Math.round(start.volume * 100), "%", (percent) => actions.setVolume(percent / 100));
  const weather = find<HTMLSelectElement>("#weather");
  weather.value = start.weather;
  weather.addEventListener("change", () => actions.setWeather(weather.value as WeatherChoice));
  const timeOfDay = find<HTMLSelectElement>("#time-of-day");
  timeOfDay.value = start.timeOfDay;
  timeOfDay.addEventListener("change", () => actions.setTimeOfDay(timeOfDay.value as TimeOfDay));
  slider("#steady", start.steadyPowerW, "W", actions.setSteadyPower);

  pause.addEventListener("click", () => actions.setPaused(!isPaused));
  release.addEventListener("click", () => {
    setMessage("");
    if (isReleased) actions.resume();
    else actions.release();
  });
  // Without Bluetooth there is still a lot to see, so the menu leads there.
  find("#no-bluetooth").hidden = actions.connect !== undefined;
  pretend.classList.toggle("primary", !actions.connect);
  for (const kind of KINDS) {
    button(`#connect-${kind}`).addEventListener("click", () => {
      setMessage("");
      actions.connect!(kind).catch((error: unknown) => setMessage(describeConnectError(error, NOTHING_CHOSEN[kind])));
    });
    button(`#device-${kind} button`).addEventListener("click", () => {
      setMessage("");
      void actions.disconnect(kind);
    });
  }
  pretend.addEventListener("click", () => {
    const hint = "Up and down arrows: power. Left and right arrows: cadence.";
    setMessage(hint);
    setTimeout(() => find("#message").textContent === hint && setMessage(""), 8000);
    void actions.pretend();
  });
  changeRider.addEventListener("click", actions.changeRider);
  find("#switch-rider").addEventListener("click", actions.switchRider);
  find("#save-log").addEventListener("click", actions.saveLog);

  return {
    setMessage,
    /** What comes next in the training that the rider follows, or nothing. */
    setNextRide: (text: string) => (find("#next-ride").textContent = text),
    /** Where the routes are shown. */
    routeMenu,
    /** Where the training programs are shown. */
    workoutMenu,
    /** Where the rides are shown. */
    rideMenu,
    /** Where everything is saved and loaded. */
    dataMenu,
    show,
    update(state: ControlsState): void {
      const { devices, hasHills, estimatedAt, hasStarted } = state;
      isReleased = state.isReleased;
      isPaused = state.isPaused;
      pause.textContent = isPaused ? "Continue" : "Pause";
      pause.classList.toggle("primary", isPaused);
      pause.disabled = !hasStarted;
      release.classList.toggle("primary", isReleased);
      release.textContent = !isReleased ? "Release" : state.hasProgram ? "Program on" : "Hills on";
      release.disabled = devices.main.connection !== "connected" || !state.canRelease;

      // Out of the way when the ride starts, and back when a lost device must be connected again.
      const connected = KINDS.filter((kind) => devices[kind].connection === "connected");
      if (hasStarted && !hadStarted) show(undefined);
      else if (connectedBefore.some((kind) => !connected.includes(kind))) show("devices");
      const count = connected.length === 0 ? "Connect sensors" : connected.length === 1 ? "1 sensor connected" : `${connected.length} sensors connected`;
      if (openDevices.textContent !== count) openDevices.textContent = count;
      openDevices.classList.toggle("primary", connected.length === 0 && actions.connect !== undefined);
      hadStarted = hasStarted;
      connectedBefore = connected;

      for (const kind of KINDS) {
        const { connection, name, note } = devices[kind];
        const connect = button(`#connect-${kind}`);
        connect.hidden = !actions.connect || !(connection === "disconnected" || connection === "reconnecting");
        connect.classList.toggle("primary", kind === "main" && connected.length === 0);
        const row = find(`#device-${kind}`);
        row.hidden = connection === "disconnected";
        const text = connection !== "connected" ? `${name}: ${connection}` : note ? `${name}: ${note}` : name;
        if (row.firstElementChild!.textContent !== text) row.firstElementChild!.textContent = text;
      }
      const isIdle = KINDS.every((kind) => kind === "heartRate" || devices[kind].connection === "disconnected");
      pretend.hidden = !isIdle;
      changeRider.hidden = find("#switch-rider").hidden = !isIdle || hasStarted; // it starts the page again
      // Only what makes a difference with these devices.
      find("#feel-part").hidden = !(isIdle || (devices.main.connection !== "disconnected" && hasHills));
      find("#road-part").hidden = !state.hasRoadFeel;
      find("#steady-part").hidden = estimatedAt === undefined;
      if (estimatedAt) find("#steady-at").textContent = estimatedAt;
    },
  };
}
