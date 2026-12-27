// SPDX-License-Identifier: AGPL-3.0-or-later
import { appFolder, ChosenFolder, type DataFolder } from "../adapters/storage/data-folder.ts";
import { FolderProblem, FolderSync } from "../adapters/storage/folder-sync.ts";
import type { Riders } from "../adapters/storage/riders.ts";
import { reasonOf } from "../ui/connect-error.ts";
import type { FolderView } from "../ui/folder-menu.ts";

const USED = "watt-fee.folder-used"; // says that a safety copy was made
const LONGEST_WAIT_MS = 8000; // a folder in the cloud can be slow, and riding does not need it

/** Finds the folder that the app and the browser share, and gets everything that is new in it. */
export async function openFolder(riders: Riders, log: (line: string) => void): Promise<{ sync?: FolderSync; view?: FolderView }> {
  const app = appFolder();
  const chosen = new ChosenFolder();
  const start = async (folder: DataFolder): Promise<{ sync?: FolderSync; problem?: string }> => {
    const sync = new FolderSync(riders, folder, log);
    try {
      const isFirst = localStorage.getItem(USED) === null;
      const copyName = `${new Date().toISOString().slice(0, 16).replace("T", "-").replace(":", "")}-${app ? "app" : "browser"}`;
      const ready = sync.start(isFirst ? copyName : undefined).then(() => {
        if (isFirst) localStorage.setItem(USED, "yes");
      });
      await Promise.race([ready, new Promise((_, reject) => setTimeout(() => reject(new FolderProblem("The folder is very slow. It is tried again the next time.")), LONGEST_WAIT_MS))]);
      return { sync };
    } catch (error) {
      log(`The shared folder could not be used: ${error}`);
      return { problem: error instanceof FolderProblem ? error.message : `The folder could not be used: ${reasonOf(error)}` };
    }
  };
  if (app) {
    const { sync, problem } = await start(app);
    return { ...(sync && { sync }), view: { kind: "app", place: app.place, open: () => app.open(), problem } };
  }
  if (!ChosenFolder.isPossible()) return {};
  /** After a click the folder is allowed for sure, and perhaps no longer when the page is loaded again. So everything is shared first. */
  const shareNow = (act: () => Promise<boolean>) => async () => {
    if (!(await act())) return;
    const { sync, problem } = await start((await chosen.find())!.folder);
    if (!sync) throw new FolderProblem(problem);
    for (const { slot } of riders.list()) await sync.rides(slot);
    location.reload();
  };
  const choose = shareNow(async () => {
    const isChosen = await chosen.choose();
    if (isChosen) localStorage.removeItem(USED);
    return isChosen;
  });
  const found = await chosen.find().catch((error: unknown) => void log(`The shared folder was not found: ${error}`));
  if (!found) return { view: { kind: "none", choose } };
  const stop = async () => {
    await chosen.forget();
    location.reload();
  };
  if (found.needsPermission) return { view: { kind: "waiting", allow: shareNow(() => chosen.askPermission()), stop } };
  const { sync, problem } = await start(found.folder);
  return { ...(sync && { sync }), view: { kind: "chosen", choose, stop, problem } };
}
