// SPDX-License-Identifier: AGPL-3.0-or-later
import { DISPLAY_NAME } from "../core/name.ts";
import { cleanName, LONGEST_NAME, LOOKS, PROFILE_LIMITS, type Look, type RiderProfile } from "../core/profile.ts";
import { FTP_W } from "../core/workout/workout.ts";
import { addPart } from "./ride-screen.ts";

const LOOK_NAMES: Record<Look, string> = { male: "Male", female: "Female", neutral: "Neutral" };
/** Pictures of the riders in the game. */
const PICTURES: Record<Look, string> = {
  male: new URL("./rider-male.webp", import.meta.url).href,
  female: new URL("./rider-female.webp", import.meta.url).href,
  neutral: new URL("./rider-neutral.webp", import.meta.url).href,
};

/** Shows the questions in `parent`, and calls `onSave` with valid answers only. */
export function showProfileForm(parent: HTMLElement, current: Partial<RiderProfile>, onSave: (profile: RiderProfile) => void): void {
  parent.innerHTML = `
    <form class="profile-form">
      <label>Your name or nickname <input name="name" required pattern=".*\\S.*" title="At least one letter or number" maxlength="${LONGEST_NAME}" autocomplete="off" /></label>
      <fieldset class="looks"><legend>Which rider would you like?</legend>
        ${LOOKS.map((look) => `<label><input type="radio" name="look" value="${look}" /><img src="${PICTURES[look]}" width="90" alt="" /><span>${LOOK_NAMES[look]}</span></label>`).join("")}
      </fieldset>
      <div class="weights">
        <label>Your weight <span class="with-unit"><input name="riderKg" type="number" step="0.1" required /> kg</span></label>
        <label>Your bike's weight <span class="with-unit"><input name="bikeKg" type="number" step="0.1" required /> kg</span></label>
      </div>
      <p class="hint">Your weight decides how fast you go uphill, and how heavy hills feel.</p>
      <label>Your FTP, if you know it <span class="with-unit"><input name="ftpW" type="number" step="1" min="${FTP_W.min}" max="${FTP_W.max}" /> watts</span></label>
      <p class="hint">FTP is the power you can hold for about an hour. Training programs use it to set the right power for you, so take the same number as on your training website.</p>
      <button class="primary">Save</button>
      <p class="hint">Everything stays in this browser, on this computer. There is no account. Only the weights are sent anywhere: to your trainer.</p>
    </form>`;
  const form = parent.querySelector("form")!;
  const input = (name: keyof RiderProfile) => form.elements.namedItem(name) as HTMLInputElement;
  for (const name of ["riderKg", "bikeKg"] as const) {
    input(name).min = String(PROFILE_LIMITS[name].min);
    input(name).max = String(PROFILE_LIMITS[name].max);
    input(name).value = String(current[name] ?? "");
  }
  input("name").value = current.name ?? "";
  input("ftpW").value = String(current.ftpW ?? "");
  const look = form.elements.namedItem("look") as RadioNodeList;
  look.value = current.look ?? "neutral";
  // The browser itself checks the limits before it submits.
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    onSave({ name: cleanName(input("name").value), riderKg: input("riderKg").valueAsNumber, bikeKg: input("bikeKg").valueAsNumber, ftpW: input("ftpW").valueAsNumber || undefined, look: LOOKS.find((name) => name === look.value) });
  });
  input(current.name ? "riderKg" : "name").focus();
}

/** A page of its own with a title. Returns the place for what is on it. */
export function startPage(root: HTMLElement, title: string, text = ""): HTMLElement {
  document.title = DISPLAY_NAME;
  root.replaceChildren();
  const page = addPart(root, "page");
  addPart(page, "game-name").textContent = DISPLAY_NAME;
  const sheet = addPart(page, "sheet");
  addPart(sheet, "", "h1").textContent = title;
  if (text) addPart(sheet, "", "p").textContent = text;
  return sheet;
}

/** A page with only the questions, and what `addBelow` puts below them. */
export function askProfile(
  root: HTMLElement, suggestion: Partial<RiderProfile>, { title, text }: { title: string; text?: string }, addBelow: (parent: HTMLElement) => void,
): Promise<RiderProfile> {
  const sheet = startPage(root, title, text);
  return new Promise((resolve) => {
    showProfileForm(addPart(sheet, ""), suggestion, resolve);
    addBelow(sheet);
  });
}
