// SPDX-License-Identifier: AGPL-3.0-or-later
import { DISPLAY_NAME } from "../core/name.ts";
import { clamp, LIMITS, type CommandStatus, type Trainer } from "../core/trainer.ts";
import { LatestValue } from "./latest-value.ts";

const MAX_LOG_LINES = 2000;

type ShownTrainer =
  Omit<Trainer, "capabilities" | "setTargetPower" | "setResistance"> & {
    readonly firmware: string | undefined;
    onLog(cb: (line: string) => void): () => void;
    onCommandStatus(cb: (s: CommandStatus) => void): () => void;
  };

/** Builds the page. Without a trainer, it explains that this browser has no Bluetooth. */
export function showTrainerPage(root: HTMLElement, trainer: ShownTrainer | undefined): void {
  document.title = DISPLAY_NAME;
  root.innerHTML = `
    <h1></h1>
    <div style="position: sticky; top: 0; background: white; padding: 0.5rem 0">
      <button id="release" disabled style="font-size: 2rem; padding: 1rem 3rem">Release</button>
      <p>
        <label for="gradient">Gradient</label>
        <input id="slider" type="range" aria-label="Gradient slider" step="0.5" value="0" disabled style="width: 20rem" />
        <input id="gradient" type="number" step="0.5" value="0" disabled style="width: 5rem" /> %
      </p>
      <p>Trainer confirms: <span id="confirmed">–</span></p>
      <p id="message" role="alert"></p>
    </div>
    <p>
      <button id="connect">Connect trainer</button>
      <button id="disconnect" disabled>Disconnect</button>
      <span id="state">disconnected</span>
    </p>
    <p style="font-size: 3rem"><span id="power">–</span> W</p>
    <p style="font-size: 3rem"><span id="cadence">–</span> rpm</p>
    <p>Firmware: <span id="firmware">–</span></p>
    <h2>Log (newest first)</h2>
    <pre id="log"></pre>`;
  const find = <T extends HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const connect = find<HTMLButtonElement>("#connect");
  const disconnect = find<HTMLButtonElement>("#disconnect");
  const message = find("#message");
  const release = find<HTMLButtonElement>("#release");
  const slider = find<HTMLInputElement>("#slider");
  const gradient = find<HTMLInputElement>("#gradient");
  for (const input of [slider, gradient]) {
    input.min = String(LIMITS.gradientPercent.min);
    input.max = String(LIMITS.gradientPercent.max);
  }
  find("h1").textContent = DISPLAY_NAME;

  if (!trainer) {
    connect.disabled = true;
    message.textContent = "This browser cannot use Bluetooth. Open this page in Chrome or Edge on a computer.";
    return;
  }

  const power = new LatestValue();
  const cadence = new LatestValue();
  const lines: string[] = [];
  let logChanged = false;

  connect.addEventListener("click", async () => {
    message.textContent = "";
    connect.disabled = true;
    try {
      await trainer.connect();
    } catch (error) {
      const nothingChosen = error instanceof DOMException && error.name === "NotFoundError";
      message.textContent = nothingChosen
        ? "No trainer was chosen. If yours was not listed, check that it is on, that Bluetooth is on, and that no other cycling app is using it."
        : `Could not connect: ${error instanceof Error ? error.message : error}`;
      connect.disabled = false;
    }
  });
  disconnect.addEventListener("click", () => trainer.disconnect());

  const showGradient = (percent: number) => {
    slider.value = String(percent);
    gradient.value = String(percent);
  };
  const setGradient = async (value: number) => {
    if (Number.isNaN(value)) return showGradient(slider.valueAsNumber); // an empty box changes nothing
    const percent = clamp(value, LIMITS.gradientPercent);
    showGradient(percent);
    message.textContent = "";
    try {
      await trainer.setGradient(percent);
    } catch (error) {
      message.textContent = `The gradient was not set: ${error instanceof Error ? error.message : error}`;
    }
  };
  slider.addEventListener("input", () => setGradient(slider.valueAsNumber));
  gradient.addEventListener("change", () => setGradient(gradient.valueAsNumber));
  release.addEventListener("click", async () => {
    showGradient(0);
    message.textContent = "";
    try {
      await trainer.release();
    } catch (error) {
      message.textContent = `Release failed. Stop pedalling, and unplug the trainer if it stays heavy. Reason: ${error instanceof Error ? error.message : error}`;
    }
  });
  // May not complete while the page closes, so nothing relies on it.
  window.addEventListener("pagehide", () => trainer.release().catch(() => {}));

  trainer.onStateChange((state) => {
    find("#state").textContent = state === "disconnected" ? state : `${state}: ${trainer.name}`;
    find("#firmware").textContent = trainer.firmware ?? "–";
    connect.disabled = state !== "disconnected";
    disconnect.disabled = state === "disconnected";
    release.disabled = state !== "connected";
    slider.disabled = gradient.disabled = true; // until data arrives
    showGradient(0);
    find("#confirmed").textContent = "–";
    if (state === "disconnected") {
      power.clear();
      cadence.clear();
    }
  });
  trainer.onReading((reading) => {
    power.update(reading.powerW, reading.timestamp);
    cadence.update(reading.cadenceRpm, reading.timestamp);
    if (trainer.state === "connected") slider.disabled = gradient.disabled = false;
  });
  trainer.onCommandStatus(({ accepted, gradientPercent }) => {
    if (!accepted) message.textContent = "The trainer refused the last command. See the log.";
    else if (gradientPercent !== undefined) find("#confirmed").textContent = `gradient ${gradientPercent} %`;
  });
  trainer.onLog((line) => {
    lines.unshift(`${new Date().toISOString().slice(11, 23)} ${line}`);
    lines.length = Math.min(lines.length, MAX_LOG_LINES);
    logChanged = true;
  });

  setInterval(() => {
    find("#power").textContent = power.show(Date.now());
    find("#cadence").textContent = cadence.show(Date.now());
    if (logChanged) find("#log").textContent = lines.join("\n");
    logChanged = false;
  }, 250);
}
