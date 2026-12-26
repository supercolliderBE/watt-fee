// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Reads a heart rate measurement (0x2A37), in beats per minute.
 * Returns undefined if the strap says it has no skin contact, or if the data is cut off.
 */
export function decodeHeartRate(bytes: Uint8Array): number | undefined {
  const flags = bytes[0] ?? 0;
  const contactIsReported = (flags & 0b100) !== 0;
  const hasContact = (flags & 0b010) !== 0;
  if (contactIsReported && !hasContact) return undefined;

  const isTwoBytes = (flags & 0b001) !== 0;
  if (bytes.length < (isTwoBytes ? 3 : 2)) return undefined;
  const bpm = isTwoBytes ? bytes[1]! | (bytes[2]! << 8) : bytes[1]!;
  return bpm === 0 ? undefined : bpm; // straps send 0 until they find a heartbeat
}

/**
 * The times between heartbeats in the same message, in milliseconds.
 * Returns undefined if the message has no place for them, which many straps never have.
 */
export function decodeBeatIntervals(bytes: Uint8Array): number[] | undefined {
  const flags = bytes[0] ?? 0;
  if ((flags & 0b10000) === 0) return undefined;
  const start = 1 + (flags & 0b1 ? 2 : 1) + (flags & 0b1000 ? 2 : 0); // after heart rate and energy
  const intervals: number[] = [];
  for (let i = start; i + 1 < bytes.length; i += 2) {
    intervals.push(((bytes[i]! | (bytes[i + 1]! << 8)) * 1000) / 1024);
  }
  return intervals;
}
