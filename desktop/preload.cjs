// SPDX-License-Identifier: AGPL-3.0-or-later
// Gives the game the folder with the rider's data, and shows the list of Bluetooth devices, which a browser would show by itself.
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("wattFeeFolder", {
  place: "watt-fee in your Documents",
  list: (path) => ipcRenderer.invoke("folder-list", path),
  read: (path) => ipcRenderer.invoke("folder-read", path),
  write: (path, content) => ipcRenderer.invoke("folder-write", path, content),
  remove: (path) => ipcRenderer.invoke("folder-remove", path),
  open: () => ipcRenderer.invoke("folder-open"),
});

const STYLE = `
  :host { position: fixed; inset: 0; z-index: 1000; display: grid; place-items: center; background: rgb(5 12 16 / 60%); font: 16px/1.4 system-ui, sans-serif; color: #f4f8fa; }
  section { width: min(26rem, 90vw); padding: 1.2rem; border: 1px solid rgb(255 255 255 / 18%); border-radius: 1.2rem; background: #1c2c3c; box-shadow: 0 1rem 3rem rgb(0 0 0 / 50%); }
  h2 { margin: 0 0 0.3rem; font-size: 1.25rem; }
  p { margin: 0 0 0.9rem; color: #b9c7d1; font-size: 0.95rem; }
  div { display: grid; gap: 0.5rem; max-height: 45vh; margin-bottom: 0.9rem; overflow-y: auto; }
  button { padding: 0.7rem 1rem; border: 0; border-radius: 0.7rem; background: #35506b; color: inherit; font: inherit; font-weight: 600; text-align: left; cursor: pointer; }
  button:hover { background: #42648a; }
  button:focus-visible { outline: 3px solid #5cc8ff; outline-offset: 2px; }
  .cancel { background: none; border: 1px solid rgb(255 255 255 / 30%); text-align: center; width: 100%; }`;

let open;

function close(deviceId) {
  open?.host.remove();
  open = undefined;
  ipcRenderer.send("bluetooth-chosen", deviceId);
}

function openList() {
  const host = document.createElement("div");
  const root = host.attachShadow({ mode: "closed" });
  const add = (parent, tag, text = "") => {
    const element = document.createElement(tag);
    element.textContent = text;
    return parent.appendChild(element);
  };
  add(root, "style", STYLE);
  const box = add(root, "section");
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-label", "Choose your device");
  add(box, "h2", "Choose your device");
  const hint = add(box, "p");
  const list = add(box, "div");
  const cancel = add(box, "button", "Cancel");
  cancel.className = "cancel";
  cancel.addEventListener("click", () => close(""));
  host.addEventListener("keydown", (event) => {
    event.stopPropagation(); // arrow keys would change the power of a pretend ride
    if (event.key === "Escape") close("");
  });
  document.body.append(host);
  cancel.focus();
  return { host, hint, list, buttons: new Map() };
}

ipcRenderer.on("bluetooth-devices", (_, devices) => {
  open ??= openList();
  open.hint.textContent = devices.length === 0 ? "Searching… Turn the pedals or put on your strap to wake it, and close other cycling apps." : "Click yours. Not there yet? Turn the pedals or put on your strap to wake it, and wait a moment.";
  for (const { deviceId, deviceName } of devices) {
    let button = open.buttons.get(deviceId);
    if (!button) {
      button = open.list.appendChild(document.createElement("button"));
      button.addEventListener("click", () => close(deviceId));
      open.buttons.set(deviceId, button);
    }
    button.textContent = deviceName || "Device without a name";
  }
});
