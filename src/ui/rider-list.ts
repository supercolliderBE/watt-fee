// SPDX-License-Identifier: AGPL-3.0-or-later
import { reasonOf } from "./connect-error.ts";
import { startPage } from "./profile-form.ts";
import { addPart } from "./ride-screen.ts";

interface Rider { slot: string; name: string | undefined; riderKg: number }

export const nameOf = ({ name }: { name?: string | undefined }) => name ?? "Rider without a name";

/** Asks who is riding. Resolves with their slot, or with undefined for somebody new. */
export function askRider(root: HTMLElement, riders: readonly Rider[], isShared: boolean, remove: (slot: string) => Promise<void>, combine: (into: string, from: string) => Promise<void>, addBelow: (parent: HTMLElement) => void): Promise<string | undefined> {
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
      const [twin, other] = riders.flatMap((rider) => {
        const same = rider.name && riders.find((one) => one !== rider && one.name?.toLowerCase() === rider.name?.toLowerCase());
        return same ? [rider, same] : [];
      });
      if (twin && other) addButton(page, `Is ${nameOf(twin)} here twice? Make it one`, () => showCombine(twin, other));
      addButton(page, "New rider", () => resolve(undefined));
      addBelow(page.parentElement!);
      page.querySelector("button")!.focus();
    };
    const showRemove = (rider: Rider) => {
      const page = start(`Remove ${nameOf(rider)}?`);
      addPart(page, "", "p").textContent = isShared
        ? "They disappear here, and from the app and the browsers that use your shared folder. Their files stay in that folder, until you delete them yourself."
        : "Their settings, training programs, own routes and rides are deleted from this browser. This cannot be undone. To keep them, go back, ride as this rider, save the data to a file under Profiles, and save the rides under My rides.";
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
    const showCombine = (into: Rider, from: Rider) => {
      const page = start(`Make one ${nameOf(into)}?`);
      addPart(page, "", "p").textContent = `Only do this if both are the same person. All their rides, routes and training programs are put together. For the weight and other settings, the last change counts. This cannot be undone.`;
      const problem = addPart(page, "message", "p");
      addButton(page, "Yes, make it one", () => {
        combine(into.slot, from.slot).catch((error: unknown) => (problem.textContent = `This did not work: ${reasonOf(error)}`));
      });
      addButton(page, "No, go back", showList).focus();
    };
    showList();
  });
}
