// SPDX-License-Identifier: AGPL-3.0-or-later
// Opens a finished app like a rider would, rides a little without sensors, and checks that the rider is kept:
//   node desktop/try.ts <the app's program> <where to put a picture>
// Only for GitHub's test computers (.github/workflows/try-app.yml): it writes in the Documents folder.
import { spawn } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";

const [program, picture] = process.argv.slice(2);
if (!process.env.CI || !program || !picture) throw new Error("Only for test computers, with a program and a picture");

const PORT = 9333;
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
const app = spawn(program, [`--remote-debugging-port=${PORT}`], { stdio: "inherit" });
app.on("error", (error) => { throw error; });

async function until<T>(what: string, ask: () => Promise<T | undefined | false>): Promise<T> {
  for (const end = Date.now() + 90_000; Date.now() < end; await wait(500)) {
    const answer = await ask().catch(() => undefined);
    if (answer) return console.log(`ok: ${what}`), answer;
  }
  throw new Error(`Did not happen: ${what}`);
}

const errors: string[] = [];
const loaded: { url: string; status: number }[] = [];
try {
  const address = await until("the window opens", async () => ((await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()) as { url: string; webSocketDebuggerUrl: string }[]).find(({ url }) => url.startsWith("watt-fee:"))?.webSocketDebuggerUrl);
  const socket = new WebSocket(address);
  await new Promise((done, fail) => { socket.onopen = done; socket.onerror = fail; });
  const waiting = new Map<number, (result: any) => void>();
  socket.onmessage = ({ data }) => {
    const { id, method, params, result } = JSON.parse(String(data));
    waiting.get(id)?.(result);
    if (method === "Runtime.exceptionThrown") errors.push(params.exceptionDetails.exception?.description ?? params.exceptionDetails.text);
    if (method === "Network.responseReceived") loaded.push(params.response);
  };
  let last = 0;
  const send = (method: string, params = {}) => new Promise<any>((done) => { waiting.set(++last, done); socket.send(JSON.stringify({ id: last, method, params })); });
  const run = async (expression: string) => (await send("Runtime.evaluate", { expression, awaitPromise: true, userGesture: true })).result?.value;
  await send("Runtime.enable");
  await send("Network.enable");

  await until("the page is there", () => run("document.body.innerText.length > 20"));
  console.log("Bluetooth in this app:", await run("'bluetooth' in navigator"));
  const rider = { formatVersion: 1, profile: { name: "Test", riderKg: 75, bikeKg: 8, ftpW: 230 }, settings: { routeId: "famous-koppenberg", timeOfDay: "day", weather: "dry" } };
  await run(`localStorage.setItem("watt-fee.data", ${JSON.stringify(JSON.stringify(rider))}); location.reload()`);
  await until("the game is ready", () => run("!!document.querySelector('#pretend')"));
  await run("document.querySelector('#pretend').click()");
  await run("document.querySelector('.lobby-start button').click()"); // the page before the ride
  const top = () => run("document.querySelector('.top')?.innerText.replace(/\\s+/g, ' ')");
  const before = await until("the ride screen shows numbers", top);
  await until("the rider moves", async () => (await top()) !== before);
  await wait(8000);
  console.log("Riding:", await top());
  writeFileSync(picture, Buffer.from((await send("Page.captureScreenshot", { format: "png" })).data, "base64"));
  const maps = loaded.filter(({ url, status }) => url.includes("/maps/") && status === 200).length;
  const online = loaded.filter(({ url }) => url.startsWith("https:")).map(({ url }) => url);
  console.log(`Maps from inside the app: ${maps}, files from the internet: ${online.length}`);
  if (maps === 0 || online.length > 0) throw new Error(`The maps in the app were not used. ${online.slice(0, 5).join(" ")}`);

  const { place, files } = JSON.parse(await until("the folder in Documents is filled", () => run("wattFeeFolder.list('riders').then((files) => files.length > 0 && JSON.stringify({ place: wattFeeFolder.place, files: files.length }))")));
  console.log(`${files} in ${place}`);
  if (errors.length > 0) throw new Error(`Errors in the page:\n${errors.join("\n")}`);
  console.log("Everything worked");
} finally {
  app.kill();
}
if (!existsSync(picture)) process.exitCode = 1;
