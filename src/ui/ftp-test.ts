// SPDX-License-Identifier: AGPL-3.0-or-later
import { highestFtp, LIGHT_RAMP_TEST, RAMP_TEST, suitsLightTest } from "../core/workout/ramp-test.ts";
import type { Workout } from "../core/workout/workout.ts";
import { addPart } from "./ride-screen.ts";

const add = (parent: HTMLElement, tag: string, text: string, className = "") => {
  const part = addPart(parent, className, tag);
  part.textContent = text;
  return part;
};

/** Explains the test before the rider starts it. `about` tells why it is in a collection. Returns the place of its buttons. */
export function showFtpTest(body: HTMLElement, rider: { riderKg: number; ftpW: number | undefined }, start: (test: Workout) => void, back: () => void, about = ""): HTMLElement {
  body.replaceChildren();
  if (about) add(body, "p", about);
  add(body, "p", "This test finds your FTP: the power you can hold for about an hour. Training programs use it to choose the right power for you.");
  const steps = add(body, "ul", "");
  add(steps, "li", "5 minutes of easy warm-up.");
  add(steps, "li", "Then it gets a little harder every minute. Go on until you really cannot, usually after 5 to 15 minutes.");
  add(steps, "li", "To end the test, stop pedalling or click Stop the test. The trainer then becomes easy, so that you can cool down.");
  add(steps, "li", "You see your result, and choose whether to use it.");
  add(body, "p", "This is as hard as you can go. Only do it when you are healthy and rested. Stop at once if you feel pain in your chest, dizzy or unwell. If you have a heart condition, or are not sure, ask a doctor first.", "warning");
  add(body, "p", "You need a trainer or power meter: estimated power is not good enough for a test. Have water and a fan close by.", "privacy");
  const buttons = add(body, "div", "", "stack");
  const best = suitsLightTest(rider) ? LIGHT_RAMP_TEST : RAMP_TEST;
  const choices = new Map([[RAMP_TEST, ["Normal test", "From 100 W, and 20 W more every minute"]], [LIGHT_RAMP_TEST, ["Light test", "From 50 W, and 10 W more every minute. For new or light riders"]]]);
  for (const [test, [title, text]] of choices) {
    const button = add(buttons, "button", "", "choice");
    add(button, "b", title!);
    add(button, "span", `${text}. Finds an FTP up to ${highestFtp(test)} W.${test === best ? " Suggested for you." : ""}`);
    button.setAttribute("aria-current", String(test === best));
    button.addEventListener("click", () => start(test));
  }
  add(buttons, "button", "‹ Go back").addEventListener("click", back);
  return buttons;
}

export interface FtpResult {
  ftpW: number;
  bestMinuteW: number;
  /** Whether the rider could have gone on, but the test could not. */
  isAtLeast: boolean;
  isPretend: boolean;
}

/** Shows the result, and lets the rider choose. Nothing is saved unless they say so. */
export function showFtpResult(body: HTMLElement, { ftpW, bestMinuteW, isAtLeast, isPretend }: FtpResult, currentW: number | undefined, use: () => void, back: () => void): void {
  body.replaceChildren();
  add(body, "p", "Well done! Your FTP is about");
  add(body, "p", `${ftpW} W`, "result");
  add(body, "p", `That is 75 % of your best minute, which was ${bestMinuteW} W. It is an estimate: if programs feel much too hard or too easy, change it in your profile.`, "privacy");
  if (isAtLeast) add(body, "p", "You reached the end of the test, so your real FTP may be higher.");
  if (isPretend) add(body, "p", "This was the pretend rider, so it says nothing about you.", "warning");
  add(body, "p", currentW === undefined ? "You have no FTP in your profile yet. Do you want to use this one?" : currentW === ftpW ? "That is the same as in your profile." : `Your FTP is now ${currentW} W. Do you want to use the new one?`);
  const buttons = add(body, "div", "", "stack");
  if (currentW === ftpW) add(buttons, "button", "Go on").addEventListener("click", back);
  else {
    add(buttons, "button", `Use ${ftpW} W`, isPretend ? "" : "primary").addEventListener("click", use);
    add(buttons, "button", currentW === undefined ? "Do not use it" : `Keep ${currentW} W`).addEventListener("click", back);
  }
}
