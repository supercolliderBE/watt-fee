// SPDX-License-Identifier: AGPL-3.0-or-later
import { DISPLAY_NAME } from "../core/name.ts";
import { CREDITS } from "./credits.ts";

const POSSIBLE = [
  ["🏔️", "Ride real roads", "Climb Mont Ventoux before breakfast. The hills, woods, water and villages around the road come from real maps."],
  ["📍", "Bring your own ride", "Add a GPX file of a ride you did outside, and do it again without the rain."],
  ["🎯", "Follow a training program", "Load a ZWO, ERG, MRC or FIT file. A smart trainer holds the right power for your FTP, on any route you like."],
  ["🥐", "Meet a giant croissant", "Many countries have their own snacks beside the road. They have eyes. We cannot explain it."],
];

const STEPS = [
  ["Launch the game", "The first time, you choose a rider, and give your name, your weights, and your FTP if you know it. After that, it remembers you."],
  ["Connect your sensors", "Wake your trainer by turning the pedals, close other cycling apps, then open Menu and click Connect sensors. Choose yours from the list."],
  ["Choose a route", "Open Menu, then Routes. If you want, choose a training program too."],
  ["Start pedalling", "The ride starts when you do. Pause stops the clock, and Release makes the trainer easy at once."],
];

const NEEDS = [
  ["A smart trainer or smart bike", "The best way to ride: you feel the hills."],
  ["Rollers or a simple trainer", "Add a Bluetooth power meter. With only a speed or cadence sensor, your power is estimated."],
  ["Nothing at all", "Click Try without any sensors, and steer the power with the arrow keys. Your legs will not notice."],
];

const PRIVACY = [
  "There is no account, no advertising and no tracking.",
  "Your name, weights, FTP, routes and training programs are kept in this browser, on this computer. They are not sent to us or to other riders.",
  "To draw the real land, the game asks for maps of the area around a route: hills from Amazon, woods and water from Microsoft, buildings and roads from OpenFreeMap. They can see your internet address and roughly where the route is, but not who you are or how you ride.",
  "Like any website, the one that this page comes from can see your internet address.",
  "Going to another computer? Save your profile to a file under Menu, Profiles, and load it there.",
  "You can remove your profile at any time under Change rider. Clearing the browser's data removes it too, so save a file first if you want to keep it.",
];

/** The first thing to know, right at the top. */
const PROMISES = [
  ["No account", "Nothing to sign up for. Just ride."],
  ["Your data is yours", "It stays on your computer. Take it with you, or delete it, whenever you like."],
  ["Nobody is watching", "No tracking and no advertising."],
];

/** The page that explains the game before it starts. `game` is the address of the game itself. */
export function showStart(root: HTMLElement, game: string, hasBluetooth: boolean): void {
  document.title = DISPLAY_NAME;
  const launch = `<a class="launch" href="${game}">Launch game</a>`;
  const cards = (items: string[][]) => items.map(([icon, title, text]) => `<li><span class="icon" aria-hidden="true">${icon}</span><h3>${title}</h3><p>${text}</p></li>`).join("");
  const pairs = (items: string[][]) => items.map(([title, text]) => `<li><h3>${title}</h3><p>${text}</p></li>`).join("");
  root.innerHTML = `
    <main class="start">
      <header>
        <div class="inside">
          <h1>${DISPLAY_NAME}</h1>
          <p class="lead">Indoor cycling on real roads, in your browser.</p>
          <p>What fee? There isn't one. You pay in watts.</p>
          <div class="promise"><h2>Private from the first pedal stroke</h2><ul>${pairs(PROMISES)}</ul><a href="#privacy">What happens with my data?</a></div>
          <p class="go">${launch}<a href="#how">How does it work?</a></p>
          ${hasBluetooth ? "" : `<p class="note">This browser cannot connect to trainers and sensors. Open this page in Chrome or Edge on a computer. You can still look around here.</p>`}
        </div>
      </header>
      <section><h2>What you can do</h2><ul class="cards">${cards(POSSIBLE)}</ul></section>
      <section id="how"><h2>How it works</h2><p>Your trainer tells the game how hard you pedal, and that moves your rider. The road goes up? Then the trainer gets heavier.</p><ol class="steps">${pairs(STEPS)}</ol></section>
      <section><h2>What you need</h2><p>A computer with Bluetooth, and Chrome or Edge. Safari, Firefox, iPhones and iPads cannot connect to a trainer from a web page. And one of these:</p><ul class="needs">${pairs(NEEDS)}</ul></section>
      <section id="privacy"><h2>Your privacy</h2><ul class="facts">${PRIVACY.map((fact) => `<li>${fact}</li>`).join("")}</ul></section>
      <section class="last"><h2>Ready?</h2><p>The game is still being made, so some things may wobble. Put your bike on something that doesn't, fill a bottle, and stop if you feel unwell.</p><p class="go">${launch}</p></section>
      <footer><details><summary>Credits and map sources</summary>${CREDITS}</details></footer>
    </main>`;
}
