// SPDX-License-Identifier: AGPL-3.0-or-later
import { DISPLAY_NAME } from "../core/name.ts";
import { MAKER } from "./credits.ts";

const NAME = DISPLAY_NAME.replace("?", ""); // as the app is called on the computer
const fileOf = (name: string) => `${MAKER.code}/releases/latest/download/${name}`;

/** How to get the app on each kind of computer, and to open it although Apple and Microsoft do not know its maker. */
const MAC = `<div id="mac">
  <h3>For Mac</h3>
  <p class="go"><a class="launch" href="${fileOf("watt-fee-mac.zip")}">Download for Mac</a></p>
  <p class="limits">For Macs with an Apple chip (M1 or newer) and macOS 13 or newer. The download is about 570 MB.</p>
  <h4>Your Mac will warn you the first time</h4>
  <p>Apple checks apps only for makers who pay for a yearly membership. This free game has none, so your Mac says that it cannot check the app. Only go on if you trust where it comes from: <a href="${MAKER.code}">all of its code is open</a>. Then do this once:</p>
  <ol>
    <li>Open the downloaded file. If you get a folder, open that too. Drag <b>${NAME}</b> to your Applications folder.</li>
    <li>Open <b>${NAME}</b>. Your Mac says that it was not opened. Click <b>Done</b>, not Move to Trash.</li>
    <li>Open <b>System Settings</b>, then <b>Privacy & Security</b>, and scroll down to Security.</li>
    <li>Beside the message about ${NAME}, click <b>Open Anyway</b>, and confirm with your password or fingerprint.</li>
    <li>Your Mac may ask whether ${NAME} may use Bluetooth, for your trainer, and your Documents folder, for your rides. Click <b>Allow</b>.</li>
  </ol></div>`;

const WINDOWS = `<div id="windows">
  <h3>For Windows: a test version</h3>
  <p class="go"><a class="launch" href="${fileOf("watt-fee-windows.zip")}">Download for Windows</a></p>
  <p class="limits">For Windows 10 or 11. The download is about 610 MB. It was only tried by a computer so far, and nobody has connected a trainer to it yet. If you do, please <a href="${MAKER.code}/issues">tell how it went</a>.</p>
  <h4>Windows will warn you the first time</h4>
  <p>Windows does not know the maker of this free game, because that costs money every year. Only go on if you trust where it comes from: <a href="${MAKER.code}">all of its code is open</a>. Then do this once:</p>
  <ol>
    <li>Click the downloaded file with the right mouse button, and choose <b>Extract All</b>. The app does not work from inside the ZIP file.</li>
    <li>Open the new folder, and then <b>${NAME}</b>, the one with the picture of the game. Keep the other files beside it.</li>
    <li>If Windows says that it protected your PC, click <b>More info</b>, and then <b>Run anyway</b>.</li>
  </ol>
  <p class="limits">Some newer computers have Smart App Control, which blocks every app like this and has no Run anyway. Leave it on, and ride in Chrome or Edge.</p></div>`;

/** The visitor's own kind of computer comes first. */
export const desktopApp = (isWindows: boolean) => `
  <p>The same game, without a browser. It brings the maps of all its routes, so those start faster and also work without internet. It is new, and not yet tested with a real trainer.</p>
  ${isWindows ? WINDOWS + MAC : MAC + WINDOWS}
  <p class="after">There is no app for Linux, Intel Macs, iPhone or iPad yet.</p>
  <p>Do you ride in Chrome or Edge too? In the browser, open Menu, then Profiles, and choose the folder <b>watt-fee</b> in your Documents. The app and the browser then show the same riders and rides.</p>`;
