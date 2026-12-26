// SPDX-License-Identifier: AGPL-3.0-or-later

// Terminal program for trying the simulated trainer: npm run sim
import { emitKeypressEvents, type Key } from "node:readline";
import { SimulatedTrainer } from "../adapters/devices/simulated-trainer.ts";
import { DISPLAY_NAME } from "../core/name.ts";
import { Motion } from "../core/physics/motion.ts";
import { DEFAULT_WEIGHT } from "../core/trainer.ts";
import { parseCommand } from "./sim-command.ts";

const CLEAR_LINE = "\r\x1b[K";
const trainer = new SimulatedTrainer();
const motion = new Motion(DEFAULT_WEIGHT.riderKg + DEFAULT_WEIGHT.bikeKg);
let numbers = "";
let gradient = 0;
let targetW: number | undefined;
let lastReadingAt: number | undefined;
let typed = "";

const draw = () => {
  const load = `road ${gradient} %${targetW === undefined ? "" : `, target ${targetW} W`}`;
  process.stdout.write(`${CLEAR_LINE}${numbers}   ${load.padEnd(24)} > ${typed}`);
};
const say = (message: string) => process.stdout.write(`${CLEAR_LINE}${message}\n`);

async function quit(): Promise<void> {
  await trainer.release();
  await trainer.disconnect();
  say("Stopped.");
  process.exit();
}

async function run(text: string): Promise<void> {
  const command = parseCommand(text);
  switch (command.type) {
    case "gradient":
      // With a target power, the road changes the speed but not the load.
      if (targetW === undefined) await trainer.setGradient(command.value);
      gradient = command.value;
      break;
    case "power":
      await trainer.setTargetPower(command.value);
      targetW = command.value;
      break;
    case "release":
      await trainer.release();
      gradient = 0;
      targetW = undefined;
      break;
    case "quit":
      return quit();
    case "error":
      say(command.message);
  }
}

async function onKey(character: string | undefined, key: Key): Promise<void> {
  if (key.ctrl && key.name === "c") return quit();
  if (key.name === "up") trainer.changeRiderPower(10);
  else if (key.name === "down") trainer.changeRiderPower(-10);
  else if (key.name === "right") trainer.changeRiderCadence(5);
  else if (key.name === "left") trainer.changeRiderCadence(-5);
  else if (key.name === "backspace") typed = typed.slice(0, -1);
  else if (key.name === "return" || key.name === "enter") {
    const text = typed;
    typed = "";
    if (text.trim()) await run(text);
  } else if (character && /^[\w .,+-]$/.test(character) && typed.length < 20) typed += character;
  draw();
}

console.log(`${DISPLAY_NAME} - ${trainer.name}

Type a command, then press Enter:
  g 5     a road that climbs 5 %
  p 200   hold 200 W, whatever the road does
  r       release: back to an easy load on a flat road
  q       quit

Arrow keys change the pretend rider: up and down for power, left and right for cadence.
Speed is for a rider of ${DEFAULT_WEIGHT.riderKg} kg on a bike of ${DEFAULT_WEIGHT.bikeKg} kg. As on a real road, it needs up to a minute to settle.
`);

trainer.onReading(({ powerW, cadenceRpm, timestamp }) => {
  motion.advance((timestamp - (lastReadingAt ?? timestamp)) / 1000, powerW ?? 0, gradient);
  lastReadingAt = timestamp;
  numbers = `${String(powerW ?? "-").padStart(4)} W ${String(cadenceRpm ?? "-").padStart(4)} rpm `
    + `${(motion.speedMps * 3.6).toFixed(1).padStart(5)} km/h ${(motion.distanceM / 1000).toFixed(2).padStart(6)} km`;
  draw();
});
emitKeypressEvents(process.stdin);
if (process.stdin.isTTY) process.stdin.setRawMode(true);
process.stdin.on("keypress", onKey);
await trainer.connect();
