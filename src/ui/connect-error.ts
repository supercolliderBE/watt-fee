// SPDX-License-Identifier: AGPL-3.0-or-later

export const reasonOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

export const NO_TRAINER_CHOSEN =
  "No trainer was chosen. If yours was not listed, check that it is on, that Bluetooth is on, and that no other cycling app is using it.";

/** For each kind of device, what to say if the rider chose nothing. */
export const NOTHING_CHOSEN = {
  main: "Nothing was chosen. If yours was not listed, wake it by turning the pedals, and check that Bluetooth is on and that no other cycling app is using it.",
  speed: "No sensor was chosen. If yours was not listed, wake it by turning the wheel, and check that no other app or bike computer is using it.",
  cadence: "No sensor was chosen. If yours was not listed, wake it by turning the pedals, and check that no other app or bike computer is using it.",
  heartRate: "Nothing was chosen. If yours was not listed, wear it (a strap with damp contacts), switch on heart rate broadcasting if it is a watch, and check that no other app is using it.",
};

/** Explains why connecting failed. Closing the browser's list counts as choosing nothing. */
export function describeConnectError(error: unknown, nothingChosenText: string): string {
  return error instanceof DOMException && error.name === "NotFoundError"
    ? nothingChosenText
    : `Could not connect: ${reasonOf(error)} If this keeps happening, for example after Bluetooth was switched off, quit Chrome and open it again.`;
}
