// SPDX-License-Identifier: AGPL-3.0-or-later
import { DISPLAY_NAME } from "../core/name.ts";
import { MAKER } from "./credits.ts";
import { HEALTH } from "./health.ts";

const link = (address: string, text: string, className = "") => `<a${className && ` class="${className}"`} href="${address}" target="_blank" rel="noreferrer">${text}</a>`;
const list = (...items: string[]) => `<ul>${items.map((item) => `<li>${item}</li>`).join("")}</ul>`;

/** Each opens a form on GitHub: the files in .github/ISSUE_TEMPLATE. */
export const CONTACT = [
  ["bug", "Report a problem", "Something broke, or looks wrong"],
  ["idea", "Suggest something", "Anything that would make it better"],
  ["road", "Ask for a road", "A climb or a stage that you miss"],
  ["trainer", "Tell how your trainer did", "It worked, or it did not: both help"],
] as const;
const formOf = (form: string) => `${MAKER.code}/issues/new?template=${form}.yml`;
const contact = `<p class="contact">${CONTACT.map(([form, text]) => link(formOf(form), text)).join("")}</p>`;

/** Only what was really tried is called tested. Keep it the same as "Tested devices" in README.md. */
export const WORKS: { title: string; className: string; items: string[] }[] = [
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
    "Training programs and FTP tests on a real trainer. Try a short program first",
    "The app with a real trainer. Without one, it was tried on one Mac, and by a test computer with Windows",
    "Adding a ride of this game to Garmin Connect or Strava",
    "Android phones and tablets with Chrome. The game is made for a larger screen",
  ] },
  { title: "Does not work", className: "no", items: [
    "iPad and iPhone, in any browser, also Chrome. Apple does not let web pages use Bluetooth",
    "A trainer or sensors in Safari or Firefox, on any computer. They do not let web pages use Bluetooth. The app for Mac or Windows is a way around it",
    "Sensors with only ANT+, and trainers without Bluetooth",
    "A trainer that another app is using. Close Zwift and the like first",
    "Riding with others. For now, it is just you and the croissant",
  ] },
];

/** What the game does with data has to be exactly true: check it in the code before changing an answer. */
export const FAQ: { id: string; title: string; questions: [question: string, answer: string][] }[] = [
  { id: "privacy", title: "Your data and the internet", questions: [
    ["What is sent to the internet, and what is not?", `
      <p><b>Sent:</b> only requests for files. The game itself comes from GitHub. To draw the real land, it asks two map services, or three for a route that you add yourself, for the pieces of map around your route. Like every website that you visit, they can see your internet address.</p>
      <p><b>Never sent by the game:</b> your name, weight, FTP, power, heart rate, rides, GPX files, training programs and settings. There is no server of ours that they could go to.</p>`],
    ["What do the map services get to know?", `
      <p>Not your GPX file, and not its GPS points. The game works out on your computer which square pieces of map lie around the road, and asks for those. The smallest are 1 to 2.5 km wide. So the services can tell roughly where the route is, and not who you are, when you rode there or how fast.</p>
      ${list("Hills: Terrain Tiles, kept by Amazon", "Woods, fields and water: Microsoft Planetary Computer, only for routes that you add yourself. For all other routes they come with the game", "Buildings, roads and rivers: OpenFreeMap")}
      <p>The maps are then kept on your computer, so the same route normally does not ask again. If you save a route or a collection for offline, the game asks for its maps at that moment. In the app, the maps of all routes that come with the game are already inside, and it only asks for routes that you add yourself.</p>`],
    ["I add my own ride (GPX). What happens with it?", `
      <p>The file is read on your computer, and is not uploaded. The game keeps the name, the shape of the road, its heights and where it is. It does not keep the dates, times, heart rate, power or device that are in the file.</p>
      <p>Then it asks for the maps around that road, as explained above.</p>`],
    ["I add my own training program. What happens with it?", "<p>It is read and kept on your computer. Nothing about it goes to the internet, and neither does your FTP.</p>"],
    ["Where is my data kept?", `
      ${list("<b>In a browser:</b> in that browser, on that computer. Another browser does not see it.", "<b>In the app:</b> in the folder <b>watt-fee</b> in your Documents. Chrome and Edge can use the same folder: Menu, then Profiles.")}
      <p>Neither is locked: anyone who can use your account on the computer can see it. If you put the folder in a cloud drive, that company has your data too.</p>`],
    ["Is there an account, tracking or advertising?", "<p>No, none of them, and no cookies either. The game does not count visitors or rides. The downside: we only know that something is broken if you tell us.</p>"],
    ["Does the game send my rides to Garmin or Strava?", "<p>No. You save a ride as a file, and add it there yourself if you want to. From then on, their rules apply to it.</p>"],
    ["Can you see my data, or get it back if I lose it?", "<p>No, neither. It never reaches us. So save your profile to a file now and then.</p>"],
    ["How do I delete everything?", `
      ${list("One ride, route or training program: open it in the menu, and delete it there. Deleting a route also deletes all saved maps.", "A whole rider: Menu, Profiles, Switch or remove a rider, and then Remove.", "Everything in a browser: clear the data of this website in the settings of the browser.", "In the app, or with a shared folder: removing a rider leaves their files in the folder <b>watt-fee</b> in your Documents. Delete those yourself.")}`],
  ] },
  { id: "saving", title: "Saving and moving", questions: [
    ["How do I save a ride?", "<p>You do not have to. Every ride is kept by itself, also if you stop halfway. If something crashes, you lose 10 seconds at most. Look under Menu, My rides.</p>"],
    ["How do I get a ride into Garmin Connect or Strava?", `
      <p>Open Menu, My rides, choose the ride, and click <b>Save for Garmin or Strava</b>. You get a FIT file in your downloads. On a computer, add it at connect.garmin.com (Import Data) or strava.com/upload/select.</p>
      <p>The file has your speed, distance, climbing and place on the route, and your power, cadence and heart rate if they were measured. Estimated power is left out.</p>`],
    ["How do I make a safety copy, or go to another computer?", `
      <p>Open Menu, Profiles, and click <b>Save my profile to a file</b>. It has your settings, routes, training programs and rides. On the other computer, choose <b>Load a profile from a file</b>.</p>
      <p>The file is not locked, and shows your weight, your heart rate and where your routes are. Keep it to yourself.</p>`],
    ["Can I lose my data?", `
      <p>Yes, if it is only in a browser: when you clear the data of the browser, or use a private window. Safari also throws it away if you do not use the page for a week. Save your profile to a file, or use the app or the shared folder.</p>`],
    ["Can more people ride on one computer?", "<p>Yes. Each has their own profile, routes, training programs and rides: Menu, Profiles, Switch or remove a rider. There are no passwords, so it keeps riders apart, but not secret.</p>"],
  ] },
  { id: "riding", title: "Riding", questions: [
    ["What do I need?", `
      <p>A computer with Bluetooth, and Chrome, Edge or the app. And one of these:</p>
      ${list("A smart trainer or smart bike: you feel the hills.", "Rollers or a simple trainer, with a Bluetooth power meter.", "Rollers or a simple trainer, with a speed or cadence sensor. Your power is then estimated.", "Nothing at all: click <b>Try without any sensors</b>, and use the arrow keys.")}`],
    ["My trainer is not in the list, or does not connect", `
      ${list("Turn the pedals to wake it, and put a heart rate strap on.", "Close every other app that may be using it, also on your phone. Most trainers talk to only one app at a time.", "Check that Bluetooth is on, and that the browser may use it.", "If it was switched off in between, close the browser completely, and open it again.")}
      <p>Still nothing? Tell us which trainer it is, under “Get in touch”.</p>`],
    ["The hills are too heavy, or too light", "<p>Move <b>Hill feel</b>: click the small button with the sliders, beside Menu. It only changes how heavy the trainer gets, not your speed in the game. <b>Release</b> makes the trainer easy at once.</p>"],
    ["The picture is not smooth", "<p>With <b>Graphics</b> on <b>Automatic</b>, the game measures how smoothly it runs and draws less when it has to. Give it a few seconds, or pause for a moment. Still not smooth? Choose <b>Simple</b>: click the small button with the sliders, beside Menu. It only changes how much is drawn. The measurement stays on your computer.</p>"],
    ["Which files can I add?", `
      ${list("Routes: GPX, from 500 m to 300 km, without large gaps in the recording.", "Training programs: ZWO, ERG, MRC and FIT.")}
      <p>Only add files that you may use. They stay on your computer.</p>`],
    ["What is FTP, and do I need it?", "<p>Roughly the highest power that you can hold for an hour. Training programs use it to fit you. You can ride without it. Do not know yours? Menu, Training programs, has three tests to find it. They are hard: only do one when you are healthy and rested.</p>"],
    ["Is it safe for me?", `<p>${HEALTH.short}</p><p>${HEALTH.training}</p><p>${HEALTH.stop}</p><p>${HEALTH.own}</p>`],
    ["Were the training programs made by a coach?", "<p>No. We made them ourselves, from what is generally known about training, and no coach has checked them. Skip what does not feel right, and ask a doctor first if you have a health problem.</p>"],
    ["Can I ride without internet?", "<p>Yes. Open the game once with internet, and the browser keeps it. Then choose <b>Save for offline</b> at a route or a whole collection: Menu, then Routes. Routes that you rode before normally work too. In the app, all routes that come with the game are already inside, and you only save your own.</p><p>A browser can throw saved things away when the disk gets full, or when you clear its data. Safari also does it when you have not opened the game for a week. So look before you go: a saved route says so.</p>"],
  ] },
  { id: "limits", title: "What it cannot do yet", questions: [
    ["What are the limits?", `
      ${list(
        "It is an early test version, tried by very few people. Things may break or change.",
        "No riding with others, no races and no routes from other riders.",
        "No app for iPhone, iPad, Linux or Macs with an Intel chip.",
        "It never asks a trainer to hold more than 400 W, for safety. So a training program cannot go higher.",
        "The world is made from maps, not from photos. Hills and roads are close to the real ones, but houses and trees are only similar, and a map can be wrong or old.",
        "Estimated power is a guess. Do not compare it with that of others.")}`],
    ["Why does my computer warn me about the app?", "<p>Apple and Microsoft check only makers who pay every year, and this free game does not. The start page explains what to do. If you do not like that, ride in Chrome or Edge: it is the same game.</p>"],
    ["What does it cost?", "<p>Nothing, except watts. There is no paid version. The code is open, so anyone can use it, check it and make it better.</p>"],
  ] },
  { id: "contact", title: "Get in touch", questions: [
    ["I found a problem, have an idea, or miss a road. Where do I tell it?", `
      <p>On GitHub, where the game is made. Choose what fits, and fill in the short form. You need a free GitHub account, and <b>everybody can read what you write</b>, so leave out your address, your health and your ride files.</p>
      ${contact}
      <p>${link(`${MAKER.code}/issues`, "See what others wrote")}. Somebody may have had the same thought. ${DISPLAY_NAME} is made in free time, so an answer can take a while.</p>`],
    ["What helps you to find a problem?", `
      <p>What you did, what happened, and which computer, browser and trainer you use. With a trainer problem, also click <b>Save the log</b> in the menu before you close the game.</p>
      <p>The log stays on your computer until you share it. It has your FTP, power, heart rate and the model of your trainer, second by second. Look at it first, and only add it if you do not mind that everybody can read it.</p>`],
    ["How do I ask for a road?", "<p>Tell its name, the country, and where it starts and ends. A link to a public map helps. Please do not send a road that begins at your own front door. In a hurry? Add your own GPX file, and ride it today.</p>"],
  ] },
];

/** What most people want to know first: shown at the top of the start page. */
const FIRST: { [question: string]: string } = {
  "What is sent to the internet, and what is not?": "sent",
  "What do I need?": "need",
  "My trainer is not in the list, or does not connect": "trainer",
  "How do I save a ride?": "save",
  "What are the limits?": "limit",
};

/** Asks riders to tell how it went, beside the first questions. The start page opens a question when its link is clicked. */
export const testers = `
  <div class="tell"><h2>This is a test version. How did it go?</h2>
    <p>Very few people have tried it so far, and the game does not watch you. So we only know what you tell us.</p>
    <ul>${CONTACT.map(([form, text, about]) => `<li>${link(formOf(form), `<b>${text}</b><span>${about}</span>`)}</li>`).join("")}</ul>
    <p class="limits">Opens a short form on GitHub. You need a free account there, and <b>everybody can read it</b>, so leave out your address, your health and your ride files.</p></div>
  <div class="first"><h2>Good to know first</h2>
    <ul>${Object.entries(FIRST).map(([question, id]) => `<li><a href="#question-${id}">${question}</a></li>`).join("")}</ul>
    <p><a href="#works">What was tested, and what was not</a></p>
    <p><a href="#faq">All questions and answers</a></p></div>`;

/**
 * All questions, folded up, except the one with the buttons to get in touch. `tag` is the heading that fits: h3 on the start page, where links
 * lead to groups and questions, and b in the game. There, getting in touch comes first: who finds a problem is in the game.
 */
export const faq = (tag: "h3" | "b"): string => (tag === "h3" ? FAQ : FAQ.toSorted((a, b) => Number(b.id === "contact") - Number(a.id === "contact"))).map(({ id, title, questions }) => `<div class="questions"${tag === "h3" ? ` id="${id}"` : ""}><${tag}>${title}</${tag}>${questions.map(([question, answer]) => `<details${tag === "h3" && FIRST[question] ? ` id="question-${FIRST[question]}"` : ""}${answer.includes(contact) ? " open" : ""}><summary>${question}</summary><div>${answer}</div></details>`).join("")}</div>`).join("");

export const works = (tag: "h3" | "b"): string => `<div class="works">${WORKS.map(({ title, className, items }) => `<div class="${className}"><${tag}>${title}</${tag}>${list(...items)}</div>`).join("")}</div>`;
