// SPDX-License-Identifier: AGPL-3.0-or-later
import { DISPLAY_NAME } from "../core/name.ts";
import { MAKER } from "./credits.ts";

const NAME = DISPLAY_NAME.replace("?", ""); // as the app is called on the computer
const FILE = `${MAKER.code}/releases/latest/download/watt-fee-mac.zip`;

/** How to get the app, and to open it although Apple does not know its maker. */
export const MAC_APP = `
  <p>The same game, without a browser. It brings the maps of all its routes, so those start faster and also work without internet. It is new, and not yet tested with a real trainer.</p>
  <p class="go"><a class="launch" href="${FILE}">Download for Mac</a></p>
  <p class="limits">For Macs with an Apple chip (M1 or newer) and macOS 13 or newer. The download is about 430 MB. There is no app for Windows, Intel Macs, iPhone or iPad yet.</p>
  <h3>Your Mac will warn you the first time</h3>
  <p>Apple checks apps only for makers who pay for a yearly membership. This free game has none, so your Mac says that it cannot check the app. Only go on if you trust where it comes from: <a href="${MAKER.code}">all of its code is open</a>. Then do this once:</p>
  <ol>
    <li>Open the downloaded file. If you get a folder, open that too. Drag <b>${NAME}</b> to your Applications folder.</li>
    <li>Open <b>${NAME}</b>. Your Mac says that it was not opened. Click <b>Done</b>, not Move to Trash.</li>
    <li>Open <b>System Settings</b>, then <b>Privacy & Security</b>, and scroll down to Security.</li>
    <li>Beside the message about ${NAME}, click <b>Open Anyway</b>, and confirm with your password or fingerprint.</li>
    <li>Your Mac may ask whether ${NAME} may use Bluetooth, for your trainer, and your Documents folder, for your rides. Click <b>Allow</b>.</li>
  </ol>
  <p>Do you ride in Chrome or Edge too? In the browser, open Menu, then Profiles, and choose the folder <b>watt-fee</b> in your Documents. The app and the browser then show the same riders and rides.</p>`;
