// SPDX-License-Identifier: AGPL-3.0-or-later
// The desktop app: the same game as online, in a window of its own, with Bluetooth in every case.
import { mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname, extname, join, normalize, sep } from "node:path";
import { app, BrowserWindow, ipcMain, Menu, protocol, session, shell } from "electron";
import { DISPLAY_NAME } from "../src/core/name.ts";

const GAME = join(import.meta.dirname, "../dist");
// An address of its own, so that what the rider saves always stays in the same place. Never change it.
const HOME = "watt-fee://game/";
const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".webp": "image/webp", ".mp3": "audio/mpeg", ".woff2": "font/woff2",
};
const ALLOWED = ["screen-wake-lock", "fullscreen"]; // Bluetooth is asked in our own window

protocol.registerSchemesAsPrivileged([{ scheme: "watt-fee", privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } }]);
app.enableSandbox();
if (!app.requestSingleInstanceLock()) app.quit(); // two at a time would both want the trainer

/** Gives the game its own files, and nothing else on this computer. */
async function fileOfGame(request: Request): Promise<Response> {
  const file = normalize(join(GAME, decodeURIComponent(new URL(request.url).pathname)));
  if (!file.startsWith(GAME + sep)) return new Response("Not found", { status: 404 });
  try {
    return new Response(await readFile(file), { headers: { "Content-Type": TYPES[extname(file)] ?? "application/octet-stream" } });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}

/** The rider's data, in a folder that a browser can use too. The game gets no other folder of this computer. */
const folder = () => join(app.getPath("documents"), "watt-fee");
const PATH = /^[\w-][\w.-]*(\/[\w-][\w.-]*){0,5}$/; // no "..", and nothing that starts with a point

function listenForFolder(): void {
  const inFolder = (path: unknown) => {
    if (typeof path !== "string" || !PATH.test(path)) throw new Error("This is not a place in the folder");
    return join(folder(), path);
  };
  const unlessMissing = <T>(result: T) => (error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return result;
    throw error;
  };
  const answer = (name: string, act: (path: unknown, content: unknown) => unknown) => ipcMain.handle(`folder-${name}`, (event, path, content) => {
    if (!event.senderFrame?.url.startsWith(HOME)) throw new Error("Only for the game");
    return act(path, content);
  });
  answer("list", (path) => readdir(inFolder(path)).catch(unlessMissing([])));
  answer("read", (path) => readFile(inFolder(path)).catch(unlessMissing(undefined)));
  answer("write", async (path, content) => {
    const file = inFolder(path);
    if (!(content instanceof Uint8Array)) throw new Error("Nothing to write");
    await mkdir(dirname(file), { recursive: true });
    await writeFile(`${file}.part`, content);
    await rename(`${file}.part`, file); // so that a file is never half written
  });
  answer("remove", (path) => rm(inFolder(path), { force: true }));
  answer("open", () => shell.openPath(folder()));
}

const isOutside = (address: string) => !address.startsWith(HOME) && !address.startsWith("blob:watt-fee:");
const openOutside = (address: string) => {
  if (address.startsWith("https://")) void shell.openExternal(address);
};

function openWindow(): void {
  const window = new BrowserWindow({
    title: DISPLAY_NAME, width: 1440, height: 900, minWidth: 900, minHeight: 600, backgroundColor: "#101c24",
    webPreferences: { preload: join(import.meta.dirname, "preload.cjs"), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false },
  });
  const { webContents } = window;

  // Links to other sites open in the rider's own browser.
  webContents.setWindowOpenHandler(({ url }) => {
    openOutside(url);
    return { action: "deny" };
  });
  const stayInGame = (event: Electron.Event<{ url: string }>) => {
    if (!isOutside(event.url)) return;
    event.preventDefault();
    openOutside(event.url);
  };
  webContents.on("will-navigate", stayInGame);
  webContents.on("will-redirect", stayInGame);

  // Electron has no list of Bluetooth devices, so preload.cjs shows one. This event comes again for each device that is found.
  let choose: ((deviceId: string) => void) | undefined;
  webContents.on("select-bluetooth-device", (event, devices, callback) => {
    event.preventDefault();
    choose = callback;
    webContents.send("bluetooth-devices", devices.map(({ deviceId, deviceName }) => ({ deviceId, deviceName })));
  });
  const onChosen = (event: Electron.IpcMainEvent, deviceId: unknown) => {
    if (event.sender !== webContents) return;
    choose?.(typeof deviceId === "string" ? deviceId : "");
    choose = undefined;
  };
  ipcMain.on("bluetooth-chosen", onChosen);
  window.on("closed", () => ipcMain.off("bluetooth-chosen", onChosen));

  void window.loadURL(`${HOME}ride.html`);
}

void app.whenReady().then(() => {
  protocol.handle("watt-fee", fileOfGame);
  listenForFolder();
  session.defaultSession.setSpellCheckerEnabled(false); // it would download lists of words from Google
  session.defaultSession.setPermissionRequestHandler((_, permission, answer) => answer(ALLOWED.includes(permission)));
  session.defaultSession.setPermissionCheckHandler((_, permission) => ALLOWED.includes(permission));
  // Windows asks this for some sensors, and says no by itself. The rider has just chosen the device in the list. A Mac does it alone.
  session.defaultSession.setBluetoothPairingHandler(({ pairingKind }, answer) => answer({ confirmed: pairingKind === "confirm" }));
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(process.platform === "darwin" ? [{ role: "appMenu" as const }] : []),
    { role: "editMenu" }, { label: "View", submenu: [{ role: "reload" }, { role: "togglefullscreen" }, { role: "toggleDevTools" }] }, { role: "windowMenu" },
  ]));
  openWindow();
});
app.on("second-instance", () => BrowserWindow.getAllWindows()[0]?.focus());
app.on("window-all-closed", () => app.quit());
