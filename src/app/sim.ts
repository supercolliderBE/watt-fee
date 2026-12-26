// SPDX-License-Identifier: AGPL-3.0-or-later

// Terminal program for trying the simulated trainer: npm run sim
import { emitKeypressEvents, type Key } from "node:readline";
import { SimulatedTrainer } from "../adapters/devices/simulated-trainer.ts";
import { DISPLAY_NAME } from "../core/name.ts";
import { parseCommand } from "./sim-command.ts";

const CLEAR_LINE = "\r\x1b[K";
const trainer = new SimulatedTrainer();
let numbers = "";
let load = "gradient 0 %";
let typed = "";

const draw = () => process.stdout.write(`${CLEAR_LINE}${numbers}   ${load.padEnd(18)} > ${typed}`);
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
      await trainer.setGradient(command.value);
      load = `gradient ${command.value} %`;
      break;
    case "power":
      await trainer.setTargetPower(command.value);
      load = `target ${command.value} W`;
      break;
    case "release":
      await trainer.release();
      load = "gradient 0 %";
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
  g 5     gradient of 5 %
  p 200   target power of 200 W
  r       release: back to an easy load
  q       quit

Arrow keys change the pretend rider: up and down for power, left and right for cadence.
`);

trainer.onReading(({ powerW, cadenceRpm }) => {
  numbers = `${String(powerW ?? "-").padStart(4)} W ${String(cadenceRpm ?? "-").padStart(4)} rpm`;
  draw();
});
emitKeypressEvents(process.stdin);
if (process.stdin.isTTY) process.stdin.setRawMode(true);
process.stdin.on("keypress", onKey);
await trainer.connect();
