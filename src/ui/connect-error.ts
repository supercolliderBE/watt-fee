// SPDX-License-Identifier: AGPL-3.0-or-later

export const reasonOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

export const NO_TRAINER_CHOSEN =
  "No trainer was chosen. If yours was not listed, check that it is on, that Bluetooth is on, and that no other cycling app is using it.";

export const NO_STRAP_CHOSEN =
  "No strap was chosen. If yours was not listed, wear it with damp contacts, and check that no other app or watch is using it.";

/** Explains why connecting failed. Closing the browser's list counts as choosing nothing. */
export function describeConnectError(error: unknown, nothingChosenText: string): string {
  return error instanceof DOMException && error.name === "NotFoundError"
    ? nothingChosenText
    : `Could not connect: ${reasonOf(error)} If this keeps happening, for example after Bluetooth was switched off, quit Chrome and open it again.`;
}
