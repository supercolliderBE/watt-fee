// SPDX-License-Identifier: AGPL-3.0-or-later
import { describeConnectError, NO_STRAP_CHOSEN, NO_TRAINER_CHOSEN } from "./connect-error.ts";

interface Actions {
  /** Absent if this browser has no Bluetooth. */
  connect: (() => Promise<void>) | undefined;
  pretend(): Promise<void>;
  disconnect(): Promise<void>;
  /** Absent if this browser has no Bluetooth. */
  connectStrap: (() => Promise<void>) | undefined;
  disconnectStrap(): void;
  /** Shows the questions about the rider again. */
  changeRider(): void;
  setPaused(isPaused: boolean): void;
  release(): void;
  resume(): void;
  setHillFeel(feel: number): void;
  saveLog(): void;
}

export interface ControlsState {
  connection: "disconnected" | "connecting" | "connected" | "reconnecting";
  name: string;
  hasHills: boolean;
  isReleased: boolean;
  trainerPercent: number;
  hasStarted: boolean;
  isPaused: boolean;
  strap: { connection: ControlsState["connection"]; name: string; hasHeartbeat: boolean } | undefined;
}

/** The buttons of a ride. Returns functions that update them and show a message. */
export function showRideControls(root: HTMLElement, hillFeel: number, actions: Actions) {
  const panel = document.createElement("div");
  panel.className = "controls";
  panel.innerHTML = `
    <div class="big"><button id="pause">Pause</button><button id="release">Release</button><button id="menu" aria-controls="settings">Menu</button></div>
    <p id="message" class="card" role="alert"></p>
    <div id="settings" class="card">
      <p id="state"></p>
      <div class="stack">
        <button id="connect" class="primary">Connect trainer</button>
        <button id="pretend">Try without a trainer</button>
        <button id="disconnect">Disconnect trainer</button>
        <button id="connect-strap">Connect heart rate strap</button>
        <button id="disconnect-strap">Disconnect strap</button>
      </div>
      <p id="strap-state"></p>
      <p><label class="feel">Hill feel <input id="feel" type="range" min="0" max="100" step="10" /> <span id="feel-value"></span></label></p>
      <div class="stack">
        <button id="change-rider">Change name or weight</button>
        <button id="save-log">Save the log</button>
      </div>
    </div>`;
  root.append(panel);
  const find = <T extends HTMLElement>(selector: string) => panel.querySelector<T>(selector)!;
  const [release, connect, pretend, disconnect] = ["#release", "#connect", "#pretend", "#disconnect"].map((id) => find<HTMLButtonElement>(id)) as
    [HTMLButtonElement, HTMLButtonElement, HTMLButtonElement, HTMLButtonElement];
  const feel = find<HTMLInputElement>("#feel");
  const showFeel = () => (find("#feel-value").textContent = `${feel.value} %`);
  const setMessage = (text: string) => (find("#message").textContent = text);
  const [pause, connectStrap, disconnectStrap, changeRider] = ["#pause", "#connect-strap", "#disconnect-strap", "#change-rider"].map((id) => find<HTMLButtonElement>(id)) as
    [HTMLButtonElement, HTMLButtonElement, HTMLButtonElement, HTMLButtonElement];
  let isReleased = false;
  let isPaused = false;
  let hadStarted = false;
  const settings = find("#settings");
  const menu = find<HTMLButtonElement>("#menu");
  const showSettings = (isOpen: boolean) => {
    settings.hidden = !isOpen;
    menu.setAttribute("aria-expanded", String(isOpen));
  };
  showSettings(true);
  menu.addEventListener("click", () => showSettings(settings.hidden !== false));
  let previousDevices = "";

  feel.value = String(Math.round(hillFeel * 100));
  showFeel();
  feel.addEventListener("input", () => {
    showFeel();
    actions.setHillFeel(feel.valueAsNumber / 100);
  });
  pause.addEventListener("click", () => actions.setPaused(!isPaused));
  release.addEventListener("click", () => {
    setMessage("");
    if (isReleased) actions.resume();
    else actions.release();
  });
  if (!actions.connect) setMessage("This browser cannot use Bluetooth. Open this page in Chrome or Edge on a computer.");
  connect.addEventListener("click", () => {
    setMessage("");
    actions.connect!().catch((error: unknown) => setMessage(describeConnectError(error, NO_TRAINER_CHOSEN)));
  });
  pretend.addEventListener("click", () => {
    const hint = "Up and down arrows: power. Left and right arrows: cadence.";
    setMessage(hint);
    setTimeout(() => find("#message").textContent === hint && setMessage(""), 8000);
    void actions.pretend();
  });
  disconnect.addEventListener("click", () => {
    setMessage("");
    void actions.disconnect();
  });
  connectStrap.addEventListener("click", () => {
    setMessage("");
    actions.connectStrap!().catch((error: unknown) => setMessage(describeConnectError(error, NO_STRAP_CHOSEN)));
  });
  disconnectStrap.addEventListener("click", () => {
    actions.disconnectStrap();
    setMessage("");
  });
  changeRider.addEventListener("click", actions.changeRider);
  find("#save-log").addEventListener("click", actions.saveLog);

  return {
    setMessage,
    update(state: ControlsState): void {
      const { connection, name, hasHills, strap } = state;
      isReleased = state.isReleased;
      isPaused = state.isPaused;
      pause.textContent = isPaused ? "Continue" : "Pause";
      pause.classList.toggle("primary", isPaused);
      release.classList.toggle("primary", isReleased);
      // Out of the way when the ride starts, and back when a lost device must be connected again.
      const devices = `${connection === "connected"} ${strap?.connection === "connected"}`;
      if (state.hasStarted && !hadStarted) showSettings(false);
      else if (devices !== previousDevices && devices.includes("false") && previousDevices.includes("true")) showSettings(true);
      hadStarted = state.hasStarted;
      previousDevices = devices;
      pause.disabled = !state.hasStarted;
      const isOff = connection === "disconnected";
      release.textContent = isReleased ? "Hills on" : "Release";
      release.disabled = connection !== "connected" || !hasHills;
      connect.hidden = !(isOff || connection === "reconnecting");
      connect.disabled = !actions.connect;
      pretend.hidden = !isOff;
      disconnect.hidden = isOff;
      changeRider.hidden = !isOff || state.hasStarted; // it starts the page again
      const strapIsOff = !strap || strap.connection === "disconnected";
      connectStrap.hidden = !strapIsOff;
      connectStrap.disabled = !actions.connectStrap;
      disconnectStrap.hidden = strapIsOff;
      find("#strap-state").hidden = strapIsOff;
      find("#strap-state").textContent = strapIsOff ? "" : strap.connection !== "connected" ? `${strap.name}: ${strap.connection}`
        : strap.hasHeartbeat ? strap.name : `${strap.name}: no clear heartbeat. Wet the contacts, tighten the strap and wait about 10 seconds.`;
      const load = !hasHills ? "it cannot simulate hills" : isReleased ? "released, easy pedalling" : `hill on the trainer: ${state.trainerPercent.toFixed(1)} %`;
      find("#state").textContent = isOff ? "Not connected" : connection === "connected" ? `${name}, ${load}` : `${name}: ${connection}`;
    },
  };
}
