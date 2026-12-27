// SPDX-License-Identifier: AGPL-3.0-or-later
import { reasonOf } from "./connect-error.ts";
import { startPage } from "./profile-form.ts";
import { addPart } from "./ride-screen.ts";

interface Rider { slot: string; name: string | undefined; riderKg: number }

export const nameOf = ({ name }: { name?: string | undefined }) => name ?? "Rider without a name";

/** Asks who is riding. Resolves with their slot, or with undefined for somebody new. */
export function askRider(root: HTMLElement, riders: readonly Rider[], remove: (slot: string) => Promise<void>, addBelow: (parent: HTMLElement) => void): Promise<string | undefined> {
  return new Promise((resolve) => {
    const start = (title: string) => addPart(startPage(root, title), "stack");
    const addButton = (parent: HTMLElement, text: string, act: () => void, className = "") => {
      const button = addPart(parent, className, "button") as HTMLButtonElement;
      button.textContent = text; // never as HTML: names come from files
      button.addEventListener("click", act);
      return button;
    };
    const showList = () => {
      const page = start("Who is riding?");
      for (const rider of riders) {
        const row = addPart(page, "rider");
        const choose = addButton(row, "", () => resolve(rider.slot), "choice");
        addPart(choose, "", "b").textContent = nameOf(rider);
        // Not everybody wants others to see their weight, so it is only there to tell riders with the same name apart.
        if (riders.some((other) => other !== rider && nameOf(other) === nameOf(rider))) addPart(choose, "", "span").textContent = `${rider.riderKg} kg`;
        addButton(row, "Remove", () => showRemove(rider)).setAttribute("aria-label", `Remove ${nameOf(rider)}`);
      }
      addButton(page, "New rider", () => resolve(undefined));
      addBelow(page.parentElement!);
      page.querySelector("button")!.focus();
    };
    const showRemove = (rider: Rider) => {
      const page = start(`Remove ${nameOf(rider)}?`);
      addPart(page, "", "p").textContent = "Their settings, training programs and own routes are deleted from this browser. This cannot be undone. To keep them, go back, ride as this rider, and save the data to a file first.";
      const problem = addPart(page, "message", "p");
      addButton(page, "Yes, remove this rider", () => {
        remove(rider.slot).then(() => {
          riders = riders.filter((other) => other !== rider);
          if (riders.length > 0) showList();
          else resolve(undefined);
        }, (error: unknown) => (problem.textContent = `This did not work: ${reasonOf(error)}`));
      });
      addButton(page, "No, go back", showList).focus();
    };
    showList();
  });
}
