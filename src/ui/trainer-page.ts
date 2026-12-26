// SPDX-License-Identifier: AGPL-3.0-or-later
import { DISPLAY_NAME } from "../core/name.ts";
import type { RiderProfile } from "../core/profile.ts";
import type { LoadControl, LoadEvent } from "../core/load-control.ts";
import { clamp, LIMITS, type CommandStatus, type HeartRateSensor, type Trainer } from "../core/trainer.ts";
import { keepScreenOn } from "./keep-screen-on.ts";
import { LatestValue } from "./latest-value.ts";
import { showProfileForm } from "./profile-form.ts";

const MAX_LOG_LINES = 100_000; // more than 2 hours
const SHOWN_LOG_LINES = 200;

type ShownTrainer = Pick<Trainer, "name" | "state" | "capabilities" | "connect" | "disconnect" | "onReading" | "onStateChange"> & {
  cadenceSource: "trainer" | "cadence-service" | "power-service";
  readonly firmware: string | undefined;
  readonly protocolName: string;
  onLog(cb: (line: string) => void): () => void;
  onCommandStatus(cb: (s: CommandStatus) => void): () => void;
};

type ShownStrap = HeartRateSensor & { onLog(cb: (line: string) => void): () => void };

interface ShownRider {
  get(): RiderProfile & { isSaved: boolean };
  change(profile: RiderProfile): Promise<void>;
}

const MODES = {
  gradient: { needs: "simulation", unit: "%", step: 0.5, limits: LIMITS.gradientPercent },
  power: { needs: "targetPower", unit: "W", step: 5, limits: LIMITS.powerW },
  resistance: { needs: "resistance", unit: "%", step: 0.5, limits: LIMITS.resistancePercent },
} as const;

const RELEASE_REASONS = {
  "low-cadence": "cadence stayed below 40 rpm",
  "low-power": "power stayed far below the target",
  "no-data": "the trainer stopped sending data",
};

const reasonOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

function describe(event: LoadEvent): string {
  switch (event.type) {
    case "released":
      return `Load released, because ${RELEASE_REASONS[event.reason]}. Start pedalling, then set the target again.`;
    case "release-failed":
      return `Release failed. Stop pedalling, and unplug the trainer if it stays heavy. Reason: ${reasonOf(event.error)}`;
    case "not-set":
      return `The load was not set: ${reasonOf(event.error)}`;
  }
}

/** Builds the page. Without a trainer, it explains that this browser has no Bluetooth. */
export function showTrainerPage(
  root: HTMLElement, connection: { trainer: ShownTrainer; load: LoadControl; strap: ShownStrap; rider: ShownRider } | undefined,
): void {
  document.title = DISPLAY_NAME;
  root.innerHTML = `
    <h1></h1>
    <div style="position: sticky; top: 0; background: white; padding: 0.5rem 0">
      <button id="release" disabled style="font-size: 2rem; padding: 1rem 3rem">Release</button>
      <p>
        <select id="mode" aria-label="Kind of load" disabled>
          <option value="gradient">Gradient</option>
          <option value="power">Target power</option>
          <option value="resistance">Resistance</option>
        </select>
        <input id="slider" type="range" aria-label="Load slider" value="0" disabled style="width: 20rem" />
        <input id="value" type="number" aria-label="Load" value="0" disabled style="width: 5rem" />
        <span id="unit"></span>
      </p>
      <p>Trainer confirms: <span id="confirmed">–</span></p>
      <p id="message" role="alert"></p>
    </div>
    <div id="rider"></div>
    <p>
      <button id="connect">Connect trainer</button>
      <button id="disconnect" disabled>Disconnect</button>
      <span id="state">disconnected</span>
    </p>
    <p>
      <button id="connect-strap">Connect heart rate strap</button>
      <button id="disconnect-strap" disabled>Disconnect</button>
      <span id="strap-state">disconnected</span><span id="strap-hint" hidden>, but no clear heartbeat. Wet the contacts, tighten the strap and wait about 10 seconds.</span>
    </p>
    <p style="font-size: 3rem"><span id="power">–</span> W &nbsp; <span id="heart-rate">–</span> bpm</p>
    <p style="font-size: 3rem"><span id="cadence">–</span> rpm</p>
    <p>
      <label for="source">Cadence from</label>
      <select id="source" disabled>
        <option value="trainer">Trainer</option>
        <option value="cadence-service">Bluetooth cadence service</option>
        <option value="power-service">Bluetooth power service</option>
      </select>
    </p>
    <p>Firmware: <span id="firmware">–</span> &nbsp; Protocol: <span id="protocol">–</span></p>
    <h2>Log (newest first)</h2>
    <p><button id="export" disabled>Save the full log</button></p>
    <pre id="log"></pre>`;
  const find = <T extends HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const connect = find<HTMLButtonElement>("#connect");
  const source = find<HTMLSelectElement>("#source");
  const saveLog = find<HTMLButtonElement>("#export");
  const disconnect = find<HTMLButtonElement>("#disconnect");
  const connectStrap = find<HTMLButtonElement>("#connect-strap");
  const disconnectStrap = find<HTMLButtonElement>("#disconnect-strap");
  const message = find("#message");
  const releaseButton = find<HTMLButtonElement>("#release");
  const slider = find<HTMLInputElement>("#slider");
  const box = find<HTMLInputElement>("#value");
  const modeChoice = find<HTMLSelectElement>("#mode");
  find("h1").textContent = DISPLAY_NAME;

  if (!connection) {
    connect.disabled = connectStrap.disabled = true;
    message.textContent = "This browser cannot use Bluetooth. Open this page in Chrome or Edge on a computer.";
    return;
  }
  const { trainer, load, strap, rider } = connection;

  const showRider = () => {
    const { riderKg, bikeKg, isSaved } = rider.get();
    const line = document.createElement("p");
    line.textContent = `Rider ${riderKg} kg, bike ${bikeKg} kg${isSaved ? "" : " (this browser did not allow saving it, so you will be asked again)"} `;
    const change = document.createElement("button");
    change.textContent = "Change";
    change.addEventListener("click", () => showProfileForm(find("#rider"), rider.get(), (profile) => {
      rider.change(profile).catch((error: unknown) => {
        message.textContent = `The trainer was not told the new weight: ${reasonOf(error)}`;
      });
      showRider();
    }));
    line.append(change);
    find("#rider").replaceChildren(line);
  };
  showRider();

  const power = new LatestValue();
  const cadence = new LatestValue();
  const heartRate = new LatestValue();
  const lines: string[] = [];
  let logChanged = false;

  const connectOnClick = (button: HTMLButtonElement, device: HeartRateSensor, nothingChosenText: string) =>
    button.addEventListener("click", async () => {
      message.textContent = "";
      button.disabled = true;
      try {
        await device.connect();
      } catch (error) {
        const nothingChosen = error instanceof DOMException && error.name === "NotFoundError";
        message.textContent = nothingChosen
          ? nothingChosenText
          : `Could not connect: ${reasonOf(error)} If this keeps happening, for example after Bluetooth was switched off, quit Chrome and open it again.`;
        button.disabled = false;
      }
    });
  connectOnClick(connect, trainer,
    "No trainer was chosen. If yours was not listed, check that it is on, that Bluetooth is on, and that no other cycling app is using it.");
  connectOnClick(connectStrap, strap,
    "No strap was chosen. If yours was not listed, wear it with damp contacts, and check that no other app or watch is using it.");
  disconnectStrap.addEventListener("click", () => strap.disconnect());
  source.addEventListener("change", () => {
    trainer.cadenceSource = source.value as ShownTrainer["cadenceSource"];
    cadence.clear();
  });
  saveLog.addEventListener("click", () => {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([lines.join("\n") + "\n"], { type: "text/plain" }));
    link.download = `watt-fee-log-${new Date().toISOString().slice(0, 19).replace(/[T:]/g, "-")}.txt`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
  });
  disconnect.addEventListener("click", () => load.disconnect());

  const mode = () => modeChoice.value as keyof typeof MODES;
  const supports = (wanted: keyof typeof MODES) => trainer.capabilities[MODES[wanted].needs];
  const hasControl = () => supports("gradient") || supports("power") || supports("resistance");
  const showValue = (value: number) => {
    slider.value = box.value = String(value);
  };
  const showMode = () => {
    const { unit, step, limits } = MODES[mode()];
    for (const input of [slider, box]) {
      input.min = String(limits.min);
      input.max = String(limits.max);
      input.step = String(step);
    }
    find("#unit").textContent = unit;
    showValue(0);
  };
  const setLoad = (wanted: number) => {
    if (Number.isNaN(wanted)) return showValue(slider.valueAsNumber); // an empty box changes nothing
    const value = clamp(wanted, MODES[mode()].limits);
    showValue(value);
    message.textContent = "";
    if (mode() === "gradient") load.setGradient(value);
    else if (mode() === "power") load.setTargetPower(value);
    else load.setResistance(value);
  };
  const release = () => {
    showValue(0);
    message.textContent = "";
    load.release();
  };
  showMode();
  slider.addEventListener("input", () => setLoad(slider.valueAsNumber));
  box.addEventListener("change", () => setLoad(box.valueAsNumber));
  releaseButton.addEventListener("click", release);
  modeChoice.addEventListener("change", () => {
    showMode();
    release(); // each kind of load starts easy
  });
  load.onEvent((event) => {
    if (trainer.state !== "connected") return; // the lost connection is already shown
    if (event.type === "released") showValue(0);
    message.textContent = describe(event);
  });
  // May not complete while the page closes, so nothing relies on it.
  window.addEventListener("pagehide", () => load.release());

  const updateScreen = keepScreenOn(() => trainer.state !== "disconnected", (error) => addToLog(`The screen may turn off: ${error}`));
  let previousState = trainer.state;
  trainer.onStateChange((state) => {
    if (state === "reconnecting") {
      message.textContent = "The connection was lost. Click Connect trainer and choose it again. The page also keeps trying by itself for 2 minutes.";
    } else if (previousState === "reconnecting" && state === "connected") {
      message.textContent = "Reconnected at an easy load. Set the load again when you are ready.";
    } else if (previousState === "reconnecting" && state === "disconnected") {
      message.textContent = "Not reconnected. Check that the trainer and Bluetooth are on, then click Connect trainer and choose it again.";
    }
    previousState = state;
    updateScreen();
    find("#state").textContent = state === "disconnected" ? state : `${state}: ${trainer.name}`;
    find("#firmware").textContent = trainer.firmware ?? "–";
    if (state === "connected") {
      find("#protocol").textContent = trainer.protocolName;
      for (const option of modeChoice.options) option.disabled = !supports(option.value as keyof typeof MODES);
      if (!supports(mode())) {
        const first = [...modeChoice.options].find((option) => !option.disabled);
        if (first) modeChoice.value = first.value;
        showMode();
      }
      if (!hasControl()) message.textContent = "This trainer only gives data. The app cannot control its load. If it should, close other cycling apps, also on phones, and connect again.";
    }
    connect.disabled = state === "connecting" || state === "connected";
    source.disabled = state !== "connected";
    disconnect.disabled = state === "disconnected";
    releaseButton.disabled = state !== "connected" || !hasControl();
    modeChoice.disabled = slider.disabled = box.disabled = true; // until data arrives
    showValue(0);
    find("#confirmed").textContent = "–";
    if (state !== "connected") {
      power.clear();
      cadence.clear();
    }
  });
  trainer.onReading((reading) => {
    power.update(reading.powerW, reading.timestamp);
    cadence.update(reading.cadenceRpm, reading.timestamp);
    if (trainer.state === "connected" && hasControl()) modeChoice.disabled = slider.disabled = box.disabled = false;
  });
  trainer.onCommandStatus(({ accepted, gradientPercent, targetPowerW, resistancePercent }) => {
    const confirmed = find("#confirmed");
    if (!accepted) message.textContent = "The trainer refused the last command. See the log.";
    else if (gradientPercent !== undefined) confirmed.textContent = `gradient ${gradientPercent} %`;
    else if (targetPowerW !== undefined) confirmed.textContent = `target ${Math.round(targetPowerW)} W`;
    else if (resistancePercent !== undefined) confirmed.textContent = `resistance ${resistancePercent} %`;
  });
  strap.onStateChange((state) => {
    find("#strap-state").textContent = state === "disconnected" ? state : `${state}: ${strap.name}`;
    connectStrap.disabled = state !== "disconnected";
    disconnectStrap.disabled = state === "disconnected";
    if (state === "disconnected") heartRate.clear();
  });
  strap.onReading((reading) => heartRate.update(reading.heartRateBpm, reading.timestamp));

  const addToLog = (line: string) => {
    lines.push(`${new Date().toISOString()} ${line}`);
    if (lines.length > MAX_LOG_LINES) lines.shift();
    logChanged = true;
  };
  trainer.onLog(addToLog);
  strap.onLog(addToLog);

  setInterval(() => {
    find("#power").textContent = power.show(Date.now());
    find("#cadence").textContent = cadence.show(Date.now());
    const shownHeartRate = heartRate.show(Date.now());
    find("#heart-rate").textContent = shownHeartRate;
    find("#strap-hint").hidden = strap.state !== "connected" || shownHeartRate !== "–";
    if (!logChanged) return;
    logChanged = false;
    saveLog.disabled = false;
    find("#log").textContent = lines.slice(-SHOWN_LOG_LINES).reverse().map((line) => line.slice(11)).join("\n");
  }, 250);
}
