// SPDX-License-Identifier: AGPL-3.0-or-later
import { DISPLAY_NAME } from "../core/name.ts";
import { CREDITS, MAKER } from "./credits.ts";
import { desktopApp } from "./desktop-app.ts";

const POSSIBLE = [
  ["🏔️", "Ride real roads", "Climb Mont Ventoux before breakfast. The hills, woods, water and villages around the road come from real maps."],
  ["📍", "Bring your own ride", "Add a GPX file of a ride you did outside, and do it again without the rain."],
  ["🎯", "Follow a training program", "Load a ZWO, ERG, MRC or FIT file. A smart trainer holds the right power for your FTP, on any route you like."],
  ["📈", "Keep every ride", "Each ride is recorded every second, like on a bike computer. Save it as a FIT file, and add it to Garmin or Strava."],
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

/** Only what was really tried is called tested. Keep it the same as "Tested devices" in README.md. */
const WORKS: { title: string; className: string; items: string[] }[] = [
  { title: "Tested", className: "yes", items: [
    "Chrome on a Mac",
    "Safari and Firefox on a Mac, but only to look around without a trainer",
    "Tacx Neo 2T smart trainer, with firmware 2.7.0",
    "Garmin HRM200 heart rate strap",
  ] },
  { title: "Should work, not tested yet", className: "maybe", items: [
    "Edge on a Mac, and Chrome or Edge on Windows",
    "Other smart trainers and bikes with Bluetooth FTMS, which most newer ones have",
    "Bluetooth power meters, speed sensors, cadence sensors and other heart rate monitors",
    "Training programs on a real trainer. Try a short one first",
    "The app with a real trainer. Without one, it was tried on one Mac, and by a test computer with Windows",
    "Android phones and tablets with Chrome. The game is made for a larger screen",
  ] },
  { title: "Does not work", className: "no", items: [
    "iPad and iPhone, in any browser, also Chrome. Apple does not let web pages use Bluetooth",
    "A trainer or sensors in Safari or Firefox, on any computer. They do not let web pages use Bluetooth. The app for Mac or Windows is a way around it",
    "Sensors with only ANT+, and trainers without Bluetooth",
    "A trainer that another app is using. Close Zwift and the like first",
    "Riding without internet in a browser: the game and its maps come from there. The app can do it, on the routes that come with the game",
    "Riding with others. For now, it is just you and the croissant",
  ] },
];

const PRIVACY = [
  "There is no account, no advertising and no tracking.",
  "Your name, weights, FTP, routes, training programs and rides are kept on this computer: by the browser, or by the app in a folder in your Documents. They are not sent to us or to other riders.",
  "To draw the real land, the game asks for maps of the area around a route: hills from Amazon, woods and water from Microsoft, buildings and roads from OpenFreeMap. They can see your internet address and roughly where the route is, but not who you are or how you ride. The app only asks for the routes that you add yourself.",
  "Each ride is recorded on this computer. Only you decide whether to save it as a file and give it to Garmin, Strava or anyone else.",
  "Like any website, the one that this page comes from can see your internet address.",
  "Going to another computer? Save your profile to a file under Menu, Profiles, and load it there. Your rides, routes and training programs come along.",
  "Do you use the app and Chrome or Edge? They can share one folder on your computer. Its files are not locked, so think before you share it or put it in a cloud drive.",
  "Safari throws away what a page has saved if you do not use that page for a week. So if you ride around in Safari, save your profile to a file.",
  "You can remove your profile at any time under Change rider. Clearing the browser's data removes it too, so save a file first if you want to keep it.",
];

/** The first thing to know, right at the top. */
const PROMISES = [
  ["No account", "Nothing to sign up for. Just ride."],
  ["Your data is yours", "It stays on your computer. Take it with you, or delete it, whenever you like."],
  ["Nobody is watching", "No tracking and no advertising."],
];

/** Why the game exists, in the reasons that its maker gave. */
const MISSION = [
  ["Free for everyone", "Riding indoors should not need a monthly subscription. You already bought the bike, the trainer and probably too many bottles."],
  ["Private", "Your rides, your weight and your heartbeat are yours. A game does not need to collect them to be good."],
  ["Open for everybody", "The code is open. Anyone can check that these promises are true, use it, and make it better."],
];

/** The page that explains the game before it starts. `game` is the address of the game itself. `help` is for riders whose browser cannot reach a trainer. */
export function showStart(root: HTMLElement, game: string, help: string | undefined, isWindows: boolean): void {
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
          <p class="limits">Made by ${MAKER.name}. <a href="#why">Why?</a></p>
          <div class="promise"><h2>Private from the first pedal stroke</h2><ul>${pairs(PROMISES)}</ul><a href="#privacy">What happens with my data?</a></div>
          ${help ? `<div class="note" role="note">${help}</div>` : ""}
          <p class="go">${launch}<a href="#${isWindows ? "windows" : "mac"}">Get the ${isWindows ? "Windows" : "Mac"} app</a><a href="#how">How does it work?</a></p>
          <p class="limits">For Chrome or Edge on a computer, or as an app for Mac or Windows. <b>Not for iPad or iPhone.</b> This is an early test version. <a href="#works">See what works</a></p>
        </div>
      </header>
      <section><h2>What you can do</h2><ul class="cards">${cards(POSSIBLE)}</ul></section>
      <section id="how"><h2>How it works</h2><p>Your trainer tells the game how hard you pedal, and that moves your rider. The road goes up? Then the trainer gets heavier.</p><ol class="steps">${pairs(STEPS)}</ol></section>
      <section><h2>What you need</h2><p>A computer with Bluetooth, and Chrome or Edge, which are free, or the <a href="#app">app for Mac or Windows</a>. Safari, Firefox, iPhones and iPads cannot connect to a trainer from a web page. And one of these:</p><ul class="needs">${pairs(NEEDS)}</ul></section>
      <section id="app"><h2>The app for Mac and Windows</h2>${desktopApp(isWindows)}</section>
      <section id="works"><h2>What works, and what doesn't</h2><p>This is an early version, tested by very few people so far. If your trainer is not in the first list, you may be the first to try it.</p><div class="works">${WORKS.map(({ title, className, items }) => `<div class="${className}"><h3>${title}</h3><ul>${items.map((item) => `<li>${item}</li>`).join("")}</ul></div>`).join("")}</div></section>
      <section id="privacy"><h2>Your privacy</h2><ul class="facts">${PRIVACY.map((fact) => `<li>${fact}</li>`).join("")}</ul></section>
      <section id="why"><h2>Why this game exists</h2><p>${DISPLAY_NAME} is made by <a href="${MAKER.page}">${MAKER.name}</a>, for three reasons:</p><ul class="needs">${pairs(MISSION)}</ul><p class="after">Found a bug, or have an idea? <a href="${MAKER.code}">The code is on GitHub</a>, and you can tell it there.</p></section>
      <section class="last"><h2>Ready?</h2><p>The game is still being made, so some things may wobble. Put your bike on something that doesn't, fill a bottle, and stop if you feel unwell.</p><p class="go">${launch}</p></section>
      <footer><details><summary>Credits and map sources</summary>${CREDITS}</details></footer>
    </main>`;
}
