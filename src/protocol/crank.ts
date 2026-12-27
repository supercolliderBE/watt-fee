// SPDX-License-Identifier: AGPL-3.0-or-later

// Crank and wheel data, and power, in two standard Bluetooth messages. Values are little-endian.

export interface CrankData {
  revolutions: number; // uint16, wraps round
  time: number; // when the last one finished: uint16 in 1/1024 s, wraps every 64 s
}

function readCrank(data: DataView, offset: number): CrankData | undefined {
  if (data.byteLength < offset + 4) return undefined;
  return { revolutions: data.getUint16(offset, true), time: data.getUint16(offset + 2, true) };
}

const view = (bytes: Uint8Array) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

/** Speed and cadence measurement (0x2A5B). */
export function crankFromCadenceService(bytes: Uint8Array): CrankData | undefined {
  const flags = bytes[0] ?? 0;
  if (!(flags & 0b10)) return undefined;
  const wheelBytes = flags & 0b01 ? 6 : 0;
  return readCrank(view(bytes), 1 + wheelBytes);
}

/** The wheel in the same measurement. Its count is longer, but the part that is kept wraps round in the same way. */
export function wheelFromCadenceService(bytes: Uint8Array): CrankData | undefined {
  if (!((bytes[0] ?? 0) & 0b01) || bytes.length < 7) return undefined;
  return { revolutions: view(bytes).getUint16(1, true), time: view(bytes).getUint16(5, true) };
}

/** Cycling power measurement (0x2A63). */
export function crankFromPowerService(bytes: Uint8Array): CrankData | undefined {
  if (bytes.length < 4) return undefined;
  const flags = view(bytes).getUint16(0, true);
  if (!(flags & (1 << 5))) return undefined;
  let offset = 4; // flags and power
  if (flags & (1 << 0)) offset += 1; // pedal balance
  if (flags & (1 << 2)) offset += 2; // accumulated torque
  if (flags & (1 << 4)) offset += 6; // wheel
  return readCrank(view(bytes), offset);
}

/** Power in watts from a cycling power measurement (0x2A63). */
export function powerFromPowerService(bytes: Uint8Array): number | undefined {
  return bytes.length < 4 ? undefined : view(bytes).getInt16(2, true);
}
