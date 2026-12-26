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
