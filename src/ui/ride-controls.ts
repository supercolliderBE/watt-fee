// SPDX-License-Identifier: AGPL-3.0-or-later
import { describeConnectError, NO_TRAINER_CHOSEN } from "./connect-error.ts";

interface Actions {
  /** Absent if this browser has no Bluetooth. */
  connect: (() => Promise<void>) | undefined;
  pretend(): Promise<void>;
  disconnect(): Promise<void>;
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
}

/** The buttons of a ride. Returns functions that update them and show a message. */
export function showRideControls(root: HTMLElement, hillFeel: number, actions: Actions) {
  const panel = document.createElement("div");
  panel.style.cssText = "position: fixed; top: 0; right: 0; width: 20rem; padding: 0.5rem 1rem; background: rgb(255 255 255 / 80%); font: 1rem sans-serif";
  panel.innerHTML = `
    <button id="release" style="font-size: 2rem; width: 100%; padding: 0.5rem">Release</button>
    <p><span id="state"></span></p>
    <p>
      <button id="connect">Connect trainer</button>
      <button id="pretend">Try without a trainer</button>
      <button id="disconnect">Disconnect</button>
    </p>
    <p><label>Hill feel <input id="feel" type="range" min="0" max="100" step="10" style="vertical-align: middle" /> <span id="feel-value"></span></label></p>
    <p id="message" role="alert"></p>
    <p><button id="save-log">Save the log</button></p>`;
  root.append(panel);
  const find = <T extends HTMLElement>(selector: string) => panel.querySelector<T>(selector)!;
  const [release, connect, pretend, disconnect] = ["#release", "#connect", "#pretend", "#disconnect"].map((id) => find<HTMLButtonElement>(id)) as
    [HTMLButtonElement, HTMLButtonElement, HTMLButtonElement, HTMLButtonElement];
  const feel = find<HTMLInputElement>("#feel");
  const showFeel = () => (find("#feel-value").textContent = `${feel.value} %`);
  const setMessage = (text: string) => (find("#message").textContent = text);
  let isReleased = false;

  feel.value = String(Math.round(hillFeel * 100));
  showFeel();
  feel.addEventListener("input", () => {
    showFeel();
    actions.setHillFeel(feel.valueAsNumber / 100);
  });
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
    setMessage("Up and down arrows: power. Left and right arrows: cadence.");
    void actions.pretend();
  });
  disconnect.addEventListener("click", () => {
    setMessage("");
    void actions.disconnect();
  });
  find("#save-log").addEventListener("click", actions.saveLog);

  return {
    setMessage,
    update(state: ControlsState): void {
      const { connection, name, hasHills } = state;
      isReleased = state.isReleased;
      const isOff = connection === "disconnected";
      release.textContent = isReleased ? "Hills on again" : "Release";
      release.disabled = connection !== "connected" || !hasHills;
      connect.hidden = !(isOff || connection === "reconnecting");
      connect.disabled = !actions.connect;
      pretend.hidden = !isOff;
      disconnect.hidden = isOff;
      const load = !hasHills ? "it cannot simulate hills" : isReleased ? "released, easy pedalling" : `hill on the trainer: ${state.trainerPercent.toFixed(1)} %`;
      find("#state").textContent = isOff ? "Not connected" : connection === "connected" ? `${name}, ${load}` : `${name}: ${connection}`;
    },
  };
}
