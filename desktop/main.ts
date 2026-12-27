// SPDX-License-Identifier: AGPL-3.0-or-later
// The desktop app: the same game as online, in a window of its own, with Bluetooth in every case.
import { readFile } from "node:fs/promises";
import { extname, join, normalize, sep } from "node:path";
import { app, BrowserWindow, ipcMain, Menu, protocol, session, shell } from "electron";
import { DISPLAY_NAME } from "../src/core/name.ts";

const GAME = join(import.meta.dirname, "../dist");
// An address of its own, so that what the rider saves always stays in the same place. Never change it.
const HOME = "watt-fee://game/";
const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".webp": "image/webp", ".mp3": "audio/mpeg",
};
const ALLOWED = ["screen-wake-lock", "fullscreen"]; // Bluetooth is asked in our own window

protocol.registerSchemesAsPrivileged([{ scheme: "watt-fee", privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } }]);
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

const isOutside = (address: string) => !address.startsWith(HOME) && !address.startsWith("blob:watt-fee:");
const openOutside = (address: string) => {
  if (address.startsWith("https://")) void shell.openExternal(address);
};

function openWindow(): void {
  const window = new BrowserWindow({
    title: DISPLAY_NAME, width: 1440, height: 900, minWidth: 900, minHeight: 600, backgroundColor: "#101c24",
    webPreferences: { preload: join(import.meta.dirname, "preload.cjs"), contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  const { webContents } = window;

  // Links to other sites open in the rider's own browser.
  webContents.setWindowOpenHandler(({ url }) => {
    openOutside(url);
    return { action: "deny" };
  });
  webContents.on("will-navigate", (event) => {
    if (!isOutside(event.url)) return;
    event.preventDefault();
    openOutside(event.url);
  });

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
  session.defaultSession.setPermissionRequestHandler((_, permission, answer) => answer(ALLOWED.includes(permission)));
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(process.platform === "darwin" ? [{ role: "appMenu" as const }] : []),
    { role: "editMenu" }, { label: "View", submenu: [{ role: "reload" }, { role: "togglefullscreen" }, { role: "toggleDevTools" }] }, { role: "windowMenu" },
  ]));
  openWindow();
});
app.on("second-instance", () => BrowserWindow.getAllWindows()[0]?.focus());
app.on("window-all-closed", () => app.quit());
