// SPDX-License-Identifier: AGPL-3.0-or-later
import type { RiderProfile } from "../core/profile.ts";
import { GRAPHICS_CHOICES, type Graphics, type GraphicsChoice } from "../core/graphics.ts";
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
const GRAPHICS_NAMES: Record<GraphicsChoice, string> = { automatic: "Automatic", simple: "Simple, for older computers", normal: "Normal", beautiful: "Beautiful, for fast computers" };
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
  setGraphics(graphics: GraphicsChoice): void;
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

/** What is in the menu, which lies over the ride. What a rider needs while riding is in the small panel instead. */
const SECTIONS = { routes: "Routes", workouts: "Training programs", rides: "My rides", data: "Profiles", answers: "Questions and answers", credits: "Credits" };
type Section = keyof typeof SECTIONS;

/** The buttons of a ride. Returns functions that update them and show a message. */
export function showRideControls(
  root: HTMLElement, start: { rider: () => RiderProfile; hillFeel: number; roadFeel: number; volume: number; timeOfDay: TimeOfDay; weather: WeatherChoice; graphics: GraphicsChoice; steadyPowerW: number; steadyPower: { min: number; max: number } }, actions: Actions,
) {
  const panel = document.createElement("div");
  panel.className = "controls";
  panel.innerHTML = `
    <div class="big"><button id="pause">Pause</button><button id="release">Release</button><button id="menu" aria-controls="menus">Menu</button><button id="adjust" aria-controls="settings" aria-label="Ride settings" title="Ride settings: sensors, hill feel, sound, time of day and weather"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h8M17 7h4M3 17h4M13 17h8" /><circle cx="14" cy="7" r="3" /><circle cx="10" cy="17" r="3" /></svg></button></div>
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
    <div id="settings" class="card">
      <div class="stack">
        <button id="open-devices"></button>
        <button id="pretend">Try without any sensors</button>
      </div>
      <p id="feel-part"><label class="slider"><span>Hill feel</span> <input id="feel" type="range" min="0" max="100" step="10" /> <span id="feel-value"></span></label></p>
      <p id="road-part"><label class="slider"><span>Road feel</span> <input id="road" type="range" min="0" max="100" step="10" /> <span id="road-value"></span></label></p>
      <p><label class="slider"><span>Sound</span> <input id="volume" type="range" min="0" max="100" step="10" /> <span id="volume-value"></span></label></p>
      <p><label class="choice">Time of day <select id="time-of-day">${TIMES_OF_DAY.map((time) => `<option value="${time}">${TIME_NAMES[time]}</option>`).join("")}</select></label></p>
      <p><label class="choice">Weather <select id="weather">${WEATHERS.map((weather) => `<option value="${weather}">${WEATHER_NAMES[weather]}</option>`).join("")}</select></label></p>
      <p><label class="choice">Graphics <select id="graphics">${GRAPHICS_CHOICES.map((graphics) => `<option value="${graphics}">${GRAPHICS_NAMES[graphics]}</option>`).join("")}</select></label></p>
      <p id="steady-part"><label class="slider"><span>Your power at <span id="steady-at"></span></span> <input id="steady" type="range" min="${start.steadyPower.min}" max="${start.steadyPower.max}" step="10" /> <span id="steady-value"></span></label></p>
    </div>
    <div id="menus" class="card" role="dialog" aria-label="Menu" hidden>
      <nav>
        ${(Object.keys(SECTIONS) as Section[]).map((name) => `<button id="open-${name}">${SECTIONS[name]}${name === "workouts" ? `<span id="next-ride"></span>` : ""}</button>`).join("")}
        <button id="save-log">Save the log</button>
      </nav>
      <button id="close-menus" aria-label="Close the menu" title="Close the menu">×</button>
      <div class="sections">
        <div id="routes"><h2>${SECTIONS.routes}</h2></div>
        <div id="workouts"><h2>${SECTIONS.workouts}</h2></div>
        <div id="rides"><h2>${SECTIONS.rides}</h2></div>
        <div id="data"><h2>${SECTIONS.data}</h2>
          <div class="me"><b></b><span></span></div>
          <div class="stack">
            <button id="change-rider">User settings</button>
            <button id="switch-rider">Switch or remove a rider</button>
          </div>
          <div id="leave" class="stack" hidden>
            <p></p>
            <button id="leave-yes"></button>
            <button id="leave-no"></button>
          </div>
        </div>
        <div id="answers"><h2>${SECTIONS.answers}</h2>
          ${faq("b")}
          <div class="questions"><b>What was tested?</b>${works("b")}</div>
        </div>
        <div id="credits"><h2>${SECTIONS.credits}</h2>${CREDITS}</div>
      </div>
    </div>`;
  root.append(panel);
  const find = <T extends HTMLElement = HTMLElement>(selector: string) => panel.querySelector<T>(selector)!;
  const button = (id: string) => find<HTMLButtonElement>(id);
  const [release, pretend, pause, menu] = [button("#release"), button("#pretend"), button("#pause"), button("#menu")];
  const setMessage = (text: string): void => void (find("#message").textContent = text);
  let isReleased = false;
  let isPaused = false;
  let hadStarted = false;
  const settings = find("#settings");
  const deviceMenu = find("#devices");
  const openDevices = button("#open-devices");
  const menus = find("#menus");
  const adjust = button("#adjust");
  const showRider = () => {
    const rider = start.rider();
    find(".me b").textContent = nameOf(rider);
    find(".me span").textContent = `${rider.riderKg} kg · bike ${rider.bikeKg} kg · FTP ${rider.ftpW ? `${rider.ftpW} W` : "not set"}`;
  };
  let section: Section = "routes";
  /** Shows a part of the menu, and leaves the small panel as it is. Or closes the menu, and shows the ride settings, the sensors or nothing in the small panel. */
  const show = (open: "settings" | "devices" | Section | undefined) => {
    const isMenu = open !== undefined && open !== "settings" && open !== "devices";
    if (isMenu) section = open;
    for (const name of Object.keys(SECTIONS) as Section[]) {
      find(`#${name}`).hidden = name !== section;
      button(`#open-${name}`).setAttribute("aria-current", String(name === section));
    }
    menus.hidden = !isMenu;
    menu.setAttribute("aria-expanded", String(isMenu));
    if (isMenu) return;
    settings.hidden = open !== "settings";
    deviceMenu.hidden = open !== "devices";
    adjust.setAttribute("aria-expanded", String(open === "settings" || open === "devices"));
  };
  const openSection = (name: Section) => {
    if (name === "routes") actions.openRoutes();
    if (name === "workouts") actions.openWorkouts();
    if (name === "rides") actions.openRides();
    if (name === "data") {
      showRider();
      find("#leave").hidden = true;
      actions.openData();
    }
    show(name);
    find(".sections").scrollTop = 0;
    button(`#open-${name}`).focus();
  };
  const smallPanel = () => (!settings.hidden ? "settings" : !deviceMenu.hidden ? "devices" : undefined);
  const closeMenus = () => {
    show(smallPanel());
    menu.focus();
  };
  show("settings");
  menu.addEventListener("click", () => (menus.hidden ? openSection(section) : closeMenus()));
  button("#close-menus").addEventListener("click", closeMenus);
  for (const name of Object.keys(SECTIONS) as Section[]) button(`#open-${name}`).addEventListener("click", () => openSection(name));
  adjust.addEventListener("click", () => {
    const wasOpen = !menus.hidden;
    // The same width as in ride.css: in a narrow window the menu lies over the small panel.
    if (wasOpen && window.matchMedia("(max-width: 1180px)").matches) return show("settings");
    show(smallPanel() ? undefined : "settings");
    if (wasOpen) show(section);
  });
  openDevices.addEventListener("click", () => {
    show("devices");
    button("#back").focus();
  });
  button("#back").addEventListener("click", () => {
    show("settings");
    openDevices.focus();
  });
  menus.addEventListener("keydown", (event) => {
    event.stopPropagation(); // here the arrow keys scroll, and do not change the power of a pretend ride
    if (event.key === "Escape") closeMenus();
  });
  // After the mouse moved a slider or chose something, the arrow keys are for the pretend rider again. With the keyboard they stay.
  let isByMouse = false;
  settings.addEventListener("pointerdown", () => (isByMouse = true));
  settings.addEventListener("keydown", () => (isByMouse = false));
  for (const kind of ["change", "pointerup"]) {
    settings.addEventListener(kind, ({ target }) => {
      if (isByMouse && (target instanceof HTMLInputElement || (kind === "change" && target instanceof HTMLSelectElement))) target.blur();
    });
  }
  let connectedBefore: DeviceKind[] = [];
  let choiceTimer: ReturnType<typeof setTimeout> | undefined;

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
  const graphics = find<HTMLSelectElement>("#graphics");
  graphics.value = start.graphics;
  graphics.addEventListener("change", () => actions.setGraphics(graphics.value as GraphicsChoice));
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
  /** Both start the page again, so during a ride they ask first. */
  let isBusy = false;
  let leave = () => {};
  for (const [id, act] of [["#change-rider", actions.changeRider], ["#switch-rider", actions.switchRider]] as const) {
    button(id).addEventListener("click", () => {
      if (!isBusy) return act();
      leave = act;
      find("#leave p").textContent = hadStarted ? "This ends your ride. What you rode so far is saved, and you will have to connect your sensors again." : "You will have to connect your sensors again.";
      button("#leave-yes").textContent = hadStarted ? "Yes, end my ride" : "Yes, that is fine";
      button("#leave-no").textContent = hadStarted ? "No, keep riding" : "No, stay here";
      find("#leave").hidden = false;
      button("#leave-no").focus();
    });
  }
  button("#leave-yes").addEventListener("click", () => leave());
  button("#leave-no").addEventListener("click", () => (find("#leave").hidden = true));
  find("#save-log").addEventListener("click", actions.saveLog);

  return {
    panel,
    setMessage,
    /** Shows for a moment what the pretend rider was told to do. */
    showChoice: (text: string) => {
      setMessage(text);
      clearTimeout(choiceTimer);
      choiceTimer = setTimeout(() => find("#message").textContent === text && setMessage(""), 4000);
    },
    /** What comes next in the training that the rider follows, or nothing. */
    setNextRide: (text: string) => (find("#next-ride").textContent = text),
    /** Where the routes are shown. */
    routeMenu: find("#routes"),
    /** Where the training programs are shown. */
    workoutMenu: find("#workouts"),
    /** Where the rides are shown. */
    rideMenu: find("#rides"),
    /** Where everything is saved and loaded. */
    dataMenu: find("#data"),
    show,
    /** Which level is drawn, when the game chooses it. */
    setFoundGraphics: (level: Graphics) => (graphics.options[0]!.text = `Automatic (now ${level[0]!.toUpperCase()}${level.slice(1)})`),
    /** Whether the menu lies over the ride. */
    isMenuOpen: () => !menus.hidden,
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
      isBusy = hasStarted || KINDS.some((kind) => devices[kind].connection !== "disconnected");
      // Only what makes a difference with these devices.
      find("#feel-part").hidden = !(isIdle || (devices.main.connection !== "disconnected" && hasHills));
      find("#road-part").hidden = !state.hasRoadFeel;
      find("#steady-part").hidden = estimatedAt === undefined;
      if (estimatedAt) find("#steady-at").textContent = estimatedAt;
    },
  };
}
