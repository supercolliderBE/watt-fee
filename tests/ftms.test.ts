// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, test } from "vitest";
import {
  decodeFeatures, decodeIndoorBikeData, decodePowerRange, decodeResistanceRange, decodeResponse,
  encodeGradient, encodeRequestControl, encodeResistance, encodeStart, encodeTargetPower,
} from "../src/protocol/ftms.ts";

const toHex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0").toUpperCase()).join(" ");
const fromHex = (hex: string) => Uint8Array.from(hex.split(" "), (b) => parseInt(b, 16));
const bike = (hex: string) => decodeIndoorBikeData(fromHex(hex));

describe("Indoor Bike Data", () => {
  test("speed is present when bit 0 is 0, and absent when it is 1", () => {
    expect(bike("00 00 C4 09")).toEqual({ speedKmh: 25 });
    expect(bike("01 00")).toEqual({});
  });

  test("each used field alone", () => {
    expect(bike("05 00 B4 00")).toEqual({ cadenceRpm: 90 });
    expect(bike("41 00 C8 00")).toEqual({ powerW: 200 });
    expect(bike("41 00 F6 FF")).toEqual({ powerW: -10 });
    expect(bike("01 02 8C")).toEqual({ heartRateBpm: 140 });
    expect(bike("01 02 00")).toEqual({});
  });

  test("each unused field is stepped over", () => {
    // Each has power (200 W) before or after it.
    expect(bike("43 00 01 01 C8 00")).toEqual({ powerW: 200 }); // average speed
    expect(bike("49 00 01 01 C8 00")).toEqual({ powerW: 200 }); // average cadence
    expect(bike("51 00 01 01 01 C8 00")).toEqual({ powerW: 200 }); // distance
    expect(bike("61 00 01 01 C8 00")).toEqual({ powerW: 200 }); // resistance level
    expect(bike("C1 02 C8 00 01 01 8C")).toEqual({ powerW: 200, heartRateBpm: 140 }); // average power
    expect(bike("41 03 C8 00 01 01 01 01 01 8C")).toEqual({ powerW: 200, heartRateBpm: 140 }); // energy
    for (const flags of ["41 04", "41 08", "41 10"]) expect(bike(`${flags} C8 00 01 01`)).toEqual({ powerW: 200 });
  });

  const all = "FE 1F C4 09 01 01 B4 00 01 01 01 01 01 01 01 C8 00 01 01 01 01 01 01 01 8C 01 01 01 01 01";
  test("all fields together", () => {
    expect(bike(all)).toEqual({ speedKmh: 25, cadenceRpm: 90, powerW: 200, heartRateBpm: 140 });
  });

  test("data cut off at any point does not crash, and gives only whole fields", () => {
    const bytes = fromHex(all);
    for (let length = 0; length < bytes.length; length++) {
      const { powerW } = decodeIndoorBikeData(bytes.subarray(0, length));
      expect(powerW).toBe(length >= 17 ? 200 : undefined);
    }
  });
});

describe("other data from the trainer", () => {
  test("features", () => {
    expect(decodeFeatures(fromHex("00 00 00 00 0C 20 00 00"))).toEqual({ resistance: true, targetPower: true, simulation: true });
    expect(decodeFeatures(fromHex("FF FF FF FF 08 00 00 00"))).toEqual({ resistance: false, targetPower: true, simulation: false });
    expect(decodeFeatures(fromHex("FF FF"))).toEqual({ resistance: false, targetPower: false, simulation: false });
  });

  test("ranges", () => {
    expect(decodePowerRange(fromHex("00 00 D0 07 01 00"))).toEqual({ min: 0, max: 2000, step: 1 });
    expect(decodeResistanceRange(fromHex("00 00 E8 03 0A 00"))).toEqual({ min: 0, max: 100, step: 1 });
    expect(decodePowerRange(fromHex("00 00"))).toBeUndefined();
  });

  test("answers", () => {
    expect(decodeResponse(fromHex("80 05 01"))).toEqual({ opcode: 5, result: 1 });
    expect(decodeResponse(fromHex("80 05"))).toBeUndefined();
    expect(decodeResponse(fromHex("01 05 01"))).toBeUndefined();
  });
});

describe("commands to the trainer", () => {
  test("examples in SPEC.md 3.9: 200 W, and +5 % gradient without wind", () => {
    expect(toHex(encodeTargetPower(200))).toBe("05 C8 00");
    expect(toHex(encodeGradient(5))).toBe("11 00 00 F4 01 28 33");
  });

  test("-5 % gradient, request control, start", () => {
    expect(toHex(encodeGradient(-5))).toBe("11 00 00 0C FE 28 33");
    expect(toHex(encodeRequestControl())).toBe("00");
    expect(toHex(encodeStart())).toBe("07");
  });

  test("resistance uses one byte, or two if the trainer's range needs it", () => {
    expect(toHex(encodeResistance(10, 20))).toBe("04 64");
    expect(toHex(encodeResistance(50, 100))).toBe("04 F4 01");
  });

  test("values the format cannot hold are refused", () => {
    expect(() => encodeTargetPower(-1)).toThrow(RangeError);
    expect(() => encodeTargetPower(NaN)).toThrow(RangeError);
    expect(() => encodeGradient(101)).toThrow(RangeError);
    expect(() => encodeResistance(-1, 100)).toThrow(RangeError);
  });
});
