// SPDX-License-Identifier: AGPL-3.0-or-later
import { reasonOf } from "./connect-error.ts";
import { addPart } from "./ride-screen.ts";

/** What the rider can do with the folder that the app and the browser share. */
export type FolderView =
  | { kind: "app"; place: string; open(): Promise<void>; problem?: string | undefined }
  | { kind: "none"; choose(): Promise<void> }
  | { kind: "waiting"; allow(): Promise<void>; stop(): Promise<void> }
  | { kind: "chosen"; choose(): Promise<void>; stop(): Promise<void>; problem?: string | undefined };

/** Each action starts the page again when it is done. */
export function showFolder(parent: HTMLElement, view: FolderView): void {
  const body = addPart(parent, "data upload");
  const add = (tag: string, text = "", className = "") => {
    const part = addPart(body, className, tag);
    part.textContent = text;
    return part;
  };
  add("b", "Shared folder");
  const problem = "problem" in view ? view.problem : undefined;
  add("p", problem ? "Your data is safe here, but it is not shared at the moment."
    : view.kind === "app" ? `The app keeps all riders and rides in the folder ${view.place}. Choose the same folder in Chrome or Edge, and both show the same.`
    : view.kind === "none" ? "Do you use the desktop app too? Choose the folder “watt-fee” in your Documents, and the app and this browser show the same riders, routes, training programs and rides."
    : view.kind === "waiting" ? "This browser asks you to allow the shared folder again. Until then, what you do here is kept in this browser, and shared later."
    : "This browser shares all riders, routes, training programs and rides with the desktop app, through the folder that you chose.");
  const message = add("p", problem, "message");
  message.setAttribute("role", "status");
  const buttons = add("div", "", "stack");
  const addButton = (text: string, act: () => Promise<void>, className = "") => {
    const button = addPart(buttons, className, "button") as HTMLButtonElement;
    button.type = "button";
    button.textContent = text;
    button.addEventListener("click", () => {
      message.textContent = "";
      act().catch((error: unknown) => (message.textContent = `This did not work: ${reasonOf(error)}`));
    });
  };
  if (view.kind === "app") addButton("Open the folder", view.open);
  if (view.kind === "waiting") addButton("Allow the shared folder", view.allow, "primary");
  if (view.kind === "none") addButton("Choose the shared folder", view.choose);
  if (view.kind === "chosen") addButton("Choose another folder", view.choose);
  if (view.kind === "waiting" || view.kind === "chosen") addButton("Stop sharing in this browser", view.stop);
  const details = add("details");
  const summary = addPart(details, "", "summary");
  summary.textContent = "Good to know";
  const list = addPart(details, "", "ul");
  for (const fact of [
    "If something is different in two places, nothing is lost: routes, programs and rides are added together, and for each setting the newest counts.",
    "What you delete in one place is also deleted in the other.",
    "Before the first time, a copy of your profile, programs and routes is put in “safety-copies” in the folder.",
    "The files are not locked. They show your weight, your heart rate and where your routes are.",
    "The game does not send them anywhere. If you put the folder in a cloud drive, that company has them too. Then do not ride on two computers at once.",
  ]) addPart(list, "", "li").textContent = fact;
}
