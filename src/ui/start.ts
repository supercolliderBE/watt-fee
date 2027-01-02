// SPDX-License-Identifier: AGPL-3.0-or-later
import { DISPLAY_NAME } from "../core/name.ts";
import { CREDITS, MAKER } from "./credits.ts";
import { desktopApp } from "./desktop-app.ts";
import { HEALTH } from "./health.ts";
import { faq, testers, works } from "./faq.ts";

const POSSIBLE = [
  ["🏔️", "Ride real roads", "Climb Mont Ventoux before breakfast. The hills, woods, water and villages around the road come from real maps."],
  ["📍", "Bring your own ride", "Add a GPX file of a ride you did outside, and do it again without the rain."],
  ["🎯", "Follow a training program", "Load a ZWO, ERG, MRC or FIT file. A smart trainer holds the right power for your FTP, on any route you like."],
  ["📈", "Keep every ride", "Each ride is recorded every second, like on a bike computer. Save it as a FIT file, and add it to Garmin or Strava."],
  ["🥐", "Meet a giant croissant", "Many countries have their own snacks beside the road. They have eyes. We cannot explain it."],
];

const STEPS = [
  ["Launch the game", "The first time, you choose a rider, and give your name, your weights, and your FTP if you know it. After that, it remembers you."],
  ["Connect your sensors", "Wake your trainer by turning the pedals, close other cycling apps, then click Connect sensors. Choose yours from the list."],
  ["Choose a route", "And a training program, if you want one. Then click Ride."],
  ["Start pedalling", "The ride starts when you do. Pause stops the clock, and Release makes the trainer easy at once."],
];

const NEEDS = [
  ["A smart trainer or smart bike", "The best way to ride: you feel the hills."],
  ["Rollers or a simple trainer", "Add a Bluetooth power meter. With only a speed or cadence sensor, your power is estimated."],
  ["Nothing at all", "Click Try without any sensors, and steer the power with the arrow keys. Your legs will not notice."],
];

/** The first thing to know, right at the top. */
const PROMISES = [
  ["No account", "Nothing to sign up for. Just ride."],
  ["Your data is yours", "It stays on your computer. Take it with you, or delete it, whenever you like."],
  ["Nobody is watching", "No tracking and no advertising."],
];

/** What others can see all the same. It has to be exactly true, like the answers in faq.ts. */
const SEEN = "<b>What others can see:</b> the game comes from GitHub, and its maps from Amazon and OpenFreeMap, and for routes that you add yourself also from Microsoft. Like every website, they see your internet address. The map services can also tell roughly where your route is. Your name, weight, heart rate and rides are never sent.";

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
          <p class="badge"><a href="#testers">Test version: tell us how it went</a></p>
          <p class="lead">Indoor cycling on real roads, in your browser.</p>
          <p>What fee? There isn't one. You pay in watts. <a href="#why">Why?</a></p>
          <div class="promise"><h2>Private from the first pedal stroke</h2><ul>${pairs(PROMISES)}</ul><p class="seen">${SEEN}</p><a href="#privacy">What happens with my data?</a></div>
          ${help ? `<div class="note" role="note">${help}</div>` : ""}
          <p class="go">${launch}${(isWindows ? ["Windows", "Mac"] : ["Mac", "Windows"]).map((name) => `<a class="get" href="#${name.toLowerCase()}">Get the ${name} app</a>`).join("")}</p>
          <p class="limits">For Chrome or Edge on a computer, or as an app for Mac or Windows. <b>Not for iPad or iPhone.</b> <a href="#works">See what works</a>, <a href="#how">how it works</a>, or <a href="#faq">all questions</a>.</p>
        </div>
      </header>
      <section id="testers">${testers}</section>
      <section><h2>What you can do</h2><ul class="cards">${cards(POSSIBLE)}</ul></section>
      <section id="how"><h2>How it works</h2><p>Your trainer tells the game how hard you pedal, and that moves your rider. The road goes up? Then the trainer gets heavier.</p><ol class="steps">${pairs(STEPS)}</ol></section>
      <section><h2>What you need</h2><p>A computer with Bluetooth, and Chrome or Edge, which are free, or the <a href="#app">app for Mac or Windows</a>. Safari, Firefox, iPhones and iPads cannot connect to a trainer from a web page. And one of these:</p><ul class="needs">${pairs(NEEDS)}</ul></section>
      <section id="app"><h2>The app for Mac and Windows</h2>${desktopApp(isWindows)}</section>
      <section id="works"><h2>What works, and what doesn't</h2><p>This is an early version, tested by very few people so far. If your trainer is not in the first list, you may be the first to try it.</p>${works("h3")}</section>
      <section id="faq"><h2>Questions and answers</h2><p>What happens with your data, how to save things, what is not possible yet, and how to tell us about a problem, an idea or a road. The same answers are in the menu of the game.</p>${faq("h3")}</section>
      <section id="why"><h2>Why this game exists</h2><p>${DISPLAY_NAME} is made by <a href="${MAKER.page}">${MAKER.name}</a>, for three reasons:</p><ul class="needs">${pairs(MISSION)}</ul><p class="after">Found a problem, have an idea, or miss a road? <a href="#contact">Get in touch</a>. <a href="${MAKER.code}">The code</a> is open too.</p></section>
      <section class="last"><h2>Ready?</h2><p>The game is still being made, so some things may wobble. Put your bike on something that doesn't, and fill a bottle.</p><p class="after">${HEALTH.short} ${HEALTH.training}</p><p class="go">${launch}</p></section>
      <footer><details><summary>Credits and map sources</summary>${CREDITS}</details></footer>
    </main>`;
  // A link to a question also unfolds the answer.
  const unfold = () => {
    const question = document.getElementById(location.hash.slice(1));
    if (question instanceof HTMLDetailsElement) question.open = true;
    question?.scrollIntoView();
  };
  window.addEventListener("hashchange", unfold);
  root.addEventListener("click", ({ target }) => {
    if (target instanceof HTMLAnchorElement && target.hash === location.hash) unfold(); // the same link again
  });
  if (location.hash) unfold();
}
