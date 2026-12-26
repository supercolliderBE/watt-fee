// SPDX-License-Identifier: AGPL-3.0-or-later
import { DISPLAY_NAME } from "../core/name.ts";
import { PROFILE_LIMITS, type RiderProfile } from "../core/profile.ts";

/** Shows the questions in `parent`, and calls `onSave` with valid answers only. */
export function showProfileForm(parent: HTMLElement, current: Partial<RiderProfile>, onSave: (profile: RiderProfile) => void): void {
  parent.innerHTML = `
    <form>
      <p><label>Your weight <input name="riderKg" type="number" step="0.1" required style="width: 5rem" /> kg</label></p>
      <p><label>Your bike's weight <input name="bikeKg" type="number" step="0.1" required style="width: 5rem" /> kg</label></p>
      <p><button>Save</button></p>
      <p>Your weight decides your speed uphill, and how heavy hills feel. It is stored only in this browser, on this computer. There is no account, and nothing is sent anywhere else than to your trainer.</p>
    </form>`;
  const form = parent.querySelector("form")!;
  const input = (name: keyof RiderProfile) => form.elements.namedItem(name) as HTMLInputElement;
  for (const name of ["riderKg", "bikeKg"] as const) {
    input(name).min = String(PROFILE_LIMITS[name].min);
    input(name).max = String(PROFILE_LIMITS[name].max);
    input(name).value = String(current[name] ?? "");
  }
  // The browser itself checks the limits before it submits.
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    onSave({ riderKg: input("riderKg").valueAsNumber, bikeKg: input("bikeKg").valueAsNumber });
  });
  input("riderKg").focus();
}

/** The first visit: only the questions. */
export function askProfile(root: HTMLElement, suggestion: Partial<RiderProfile>): Promise<RiderProfile> {
  document.title = DISPLAY_NAME;
  root.innerHTML = "<h1></h1><p>Welcome. Two questions before your first ride:</p><div></div>";
  root.querySelector("h1")!.textContent = DISPLAY_NAME;
  return new Promise((resolve) => showProfileForm(root.querySelector("div")!, suggestion, resolve));
}
