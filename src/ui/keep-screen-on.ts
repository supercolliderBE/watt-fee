// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Keeps the screen on while `isNeeded` says so. Otherwise the computer goes to sleep during a
 * ride, because nobody touches it, and that ends the Bluetooth connection.
 * Returns a function to call whenever the need may have changed.
 */
export function keepScreenOn(isNeeded: () => boolean, onFailure: (error: unknown) => void): () => void {
  let lock: WakeLockSentinel | undefined;
  let busy = false;
  const update = async () => {
    if (busy) return;
    busy = true;
    try {
      const isHeld = lock !== undefined && !lock.released;
      if (isNeeded() && !isHeld && document.visibilityState === "visible") lock = await navigator.wakeLock.request("screen");
      if (!isNeeded()) await lock?.release(); // also if this changed while waiting
    } catch (error) {
      onFailure(error);
    } finally {
      busy = false;
    }
  };
  // The browser lets the screen go when the page is hidden, so ask again when it is back.
  document.addEventListener("visibilitychange", update);
  return update;
}
