// SPDX-License-Identifier: AGPL-3.0-or-later
import { DISPLAY_NAME } from "../core/name.ts";
import type { Trainer } from "../core/trainer.ts";
import { LatestValue } from "./latest-value.ts";

const MAX_LOG_LINES = 2000;

type ShownTrainer =
  Pick<Trainer, "name" | "state" | "connect" | "disconnect" | "onReading" | "onStateChange"> & {
    readonly firmware: string | undefined;
    onLog(cb: (line: string) => void): () => void;
  };

/** Builds the page. Without a trainer, it explains that this browser has no Bluetooth. */
export function showTrainerPage(root: HTMLElement, trainer: ShownTrainer | undefined): void {
  document.title = DISPLAY_NAME;
  root.innerHTML = `
    <h1></h1>
    <p>
      <button id="connect">Connect trainer</button>
      <button id="disconnect" disabled>Disconnect</button>
      <span id="state">disconnected</span>
    </p>
    <p id="message" role="alert"></p>
    <p style="font-size: 3rem"><span id="power">–</span> W</p>
    <p style="font-size: 3rem"><span id="cadence">–</span> rpm</p>
    <p>Firmware: <span id="firmware">–</span></p>
    <h2>Log (newest first)</h2>
    <pre id="log"></pre>`;
  const find = <T extends HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const connect = find<HTMLButtonElement>("#connect");
  const disconnect = find<HTMLButtonElement>("#disconnect");
  const message = find("#message");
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

  trainer.onStateChange((state) => {
    find("#state").textContent = state === "disconnected" ? state : `${state}: ${trainer.name}`;
    find("#firmware").textContent = trainer.firmware ?? "–";
    connect.disabled = state !== "disconnected";
    disconnect.disabled = state === "disconnected";
    if (state === "disconnected") {
      power.clear();
      cadence.clear();
    }
  });
  trainer.onReading((reading) => {
    power.update(reading.powerW, reading.timestamp);
    cadence.update(reading.cadenceRpm, reading.timestamp);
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
