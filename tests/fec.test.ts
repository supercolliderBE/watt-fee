// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, test } from "vitest";
import {
  decode, encodeGradient, encodeResistance, encodeRider, encodeTargetPower,
} from "../src/protocol/fec";

const toHex = (bytes: Uint8Array) =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, "0").toUpperCase()).join(" ");
const fromHex = (hex: string) => Uint8Array.from(hex.split(" "), (b) => parseInt(b, 16));

describe("messages to the trainer", () => {
  test("200 W target (example in SPEC.md 3.2a)", () => {
    expect(toHex(encodeTargetPower(200))).toBe("A4 09 4F 05 31 FF FF FF FF FF 20 03 0A");
  });

  test("+5 % gradient, rolling resistance 0.004 (example in SPEC.md 3.2a)", () => {
    expect(toHex(encodeGradient(5, 0.004))).toBe("A4 09 4F 05 33 FF FF FF FF 14 50 50 C0");
  });

  test("-5 % gradient", () => {
    expect(toHex(encodeGradient(-5))).toBe("A4 09 4F 05 33 FF FF FF FF 2C 4C 50 E4");
  });

  test("20 % resistance", () => {
    expect(toHex(encodeResistance(20))).toBe("A4 09 4F 05 30 FF FF FF FF FF FF 28 FF");
  });

  test("75 kg rider and 8.25 kg bike", () => {
    expect(toHex(encodeRider(75, 8.25))).toBe("A4 09 4F 05 37 4C 1D FF 5F 0A FF 00 D4");
  });

  test("values the format cannot hold are refused", () => {
    expect(() => encodeTargetPower(-1)).toThrow(RangeError);
    expect(() => encodeTargetPower(4001)).toThrow(RangeError);
    expect(() => encodeTargetPower(NaN)).toThrow(RangeError);
    expect(() => encodeGradient(-201)).toThrow(RangeError);
    expect(() => encodeGradient(0, 0.02)).toThrow(RangeError);
    expect(() => encodeResistance(101)).toThrow(RangeError);
    expect(() => encodeRider(700, 8)).toThrow(RangeError);
    expect(() => encodeRider(75, 51)).toThrow(RangeError);
  });
});

describe("messages from the trainer", () => {
  test("general data: the example in Tacx's own document, standing still", () => {
    expect(decode(fromHex("A4 09 4E 05 10 19 04 00 00 00 FF 24 30"))).toEqual({ page: 0x10, speedKmh: 0 });
  });

  test("general data: 10 m/s is 36 km/h, with heart rate 140", () => {
    const message = decode(fromHex("A4 09 4E 05 10 19 04 00 10 27 8C 24 74"));
    expect(message?.speedKmh).toBeCloseTo(36);
    expect(message?.heartRateBpm).toBe(140);
  });

  test("trainer data: 250 W at 90 rpm, ignoring the status bits beside the power", () => {
    expect(decode(fromHex("A4 09 4E 05 19 05 5A 10 27 FA 60 30 3D")))
      .toEqual({ page: 0x19, powerW: 250, cadenceRpm: 90 });
  });

  test("trainer data: power above 255 W uses both bytes", () => {
    expect(decode(fromHex("A4 09 4E 05 19 05 5A 10 27 E8 63 30 2C"))?.powerW).toBe(1000);
  });

  test("missing values are left out, not shown as numbers", () => {
    expect(decode(fromHex("A4 09 4E 05 19 05 FF 10 27 FF 0F 30 F2"))).toEqual({ page: 0x19 });
    expect(decode(fromHex("A4 09 4E 05 10 19 04 00 FF FF FF 24 30"))).toEqual({ page: 0x10 });
  });

  test("command status: gradient 0 % accepted, as sent by the owner's Neo 2T", () => {
    expect(decode(fromHex("A4 09 4E 05 47 33 03 00 FF 20 4E 50 50")))
      .toEqual({ page: 0x47, command: { page: 0x33, status: 0, gradientPercent: 0 } });
  });

  test("command status: 150 W target and 10 % resistance", () => {
    expect(decode(fromHex("A4 09 4E 05 47 31 04 00 FF FF 58 02 CE"))?.command)
      .toEqual({ page: 0x31, status: 0, targetPowerW: 150 });
    expect(decode(fromHex("A4 09 4E 05 47 30 05 00 FF FF FF 14 7F"))?.command)
      .toEqual({ page: 0x30, status: 0, resistancePercent: 10 });
  });

  test("another message type byte is accepted", () => {
    expect(decode(fromHex("A4 09 4F 05 19 05 5A 10 27 FA 60 30 3C"))?.powerW).toBe(250);
  });

  test("an unknown page gives only its number", () => {
    expect(decode(fromHex("A4 09 4E 05 50 FF FF 01 59 00 01 00 EF"))).toEqual({ page: 0x50 });
  });

  test("a bad checksum is ignored", () => {
    expect(decode(fromHex("A4 09 4E 05 19 05 5A 10 27 FA 60 30 3E"))).toBeUndefined();
  });

  test("cut-off, empty or unrelated data is ignored without crashing", () => {
    expect(decode(fromHex("A4 09 4E 05 19 05 5A"))).toBeUndefined();
    expect(decode(new Uint8Array())).toBeUndefined();
    expect(decode(new Uint8Array(13))).toBeUndefined();
  });
});
