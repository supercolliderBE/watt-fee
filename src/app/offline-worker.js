// SPDX-License-Identifier: AGPL-3.0-or-later
// Keeps the game itself in the browser, so that it also opens without internet. The browser runs this beside the page.
// vite.config.ts fills in the names of the files, and puts this in the game as sw.js. Every new version of the game has other names.
const { pages, files, routes, photos } = GAME_FILES;
const KEPT_IN = "watt-fee-game";
const LONGEST_WAIT_MS = 5000;

const addressOf = (name) => new URL(name, self.registration.scope).href;
/** The name of a file without the part that changes when what is in it changes. */
const stem = (address) => address.replace(/-[\w-]{8}\.\w+$/, "");

async function keepGame() {
  const cache = await caches.open(KEPT_IN);
  const kept = new Set((await cache.keys()).map(({ url }) => url));
  const keptStems = new Set([...kept].map(stem));
  // Of the routes and photographs, only those that this rider used or saved before.
  const wanted = [...files, ...[...routes, ...photos].filter((name) => keptStems.has(stem(addressOf(name))))].map(addressOf);
  await cache.addAll(wanted.filter((address) => !kept.has(address)));
  // The pages go last: they only work with their own files.
  await cache.addAll(pages.map((name) => new Request(addressOf(name), { cache: "no-cache" })));
}

/** Runs when no page uses the version before this one any more. */
async function removeOld() {
  const cache = await caches.open(KEPT_IN);
  const known = new Set([...pages, ...files, ...routes, ...photos].map(addressOf));
  for (const { url } of await cache.keys()) if (!known.has(url)) await cache.delete(url);
  await self.clients.claim();
}

/** The newest page if there is internet, and otherwise the one that was kept. */
async function pageFor(request) {
  const { origin, pathname } = new URL(request.url);
  const kept = async () => (await caches.open(KEPT_IN)).match(origin + pathname.replace(/\/$/, "/index.html"));
  try {
    const answer = await fetch(request, { signal: AbortSignal.timeout(LONGEST_WAIT_MS) });
    return answer.status < 500 ? answer : (await kept()) ?? answer;
  } catch (error) {
    const page = await kept();
    if (page) return page;
    throw error;
  }
}

/** These never change: a new version has another name. */
async function fileFor(request) {
  const cache = await caches.open(KEPT_IN);
  const kept = await cache.match(request.url, { ignoreVary: true });
  if (kept) return kept;
  const answer = await fetch(request);
  if (answer.status === 200) await cache.put(request.url, answer.clone()).catch(() => {}); // the game also works if there is no room
  return answer;
}

/** Before a ride without internet: nobody knows yet which of them it needs. */
async function keepPhotos() {
  const cache = await caches.open(KEPT_IN);
  const kept = new Set((await cache.keys()).map(({ url }) => url));
  await cache.addAll(photos.map(addressOf).filter((address) => !kept.has(address)));
}

self.addEventListener("message", ({ data, ports: [port] }) => {
  if (data === "keep photos") keepPhotos().then(() => port.postMessage(true), () => port.postMessage(false));
});
self.addEventListener("install", (event) => event.waitUntil(keepGame()));
self.addEventListener("activate", (event) => event.waitUntil(removeOld()));
self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET" || !request.url.startsWith(self.registration.scope)) return; // maps are kept by the game itself
  if (request.mode === "navigate") event.respondWith(pageFor(request));
  else if (request.url.startsWith(addressOf("assets/"))) event.respondWith(fileFor(request));
});
