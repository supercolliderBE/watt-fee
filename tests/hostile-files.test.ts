// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from "vitest";
import { readWorkoutFile } from "../src/adapters/files/workout-file.ts";
import { WorkoutProblem } from "../src/core/workout/workout.ts";

const text = (content: string) => new TextEncoder().encode(content);
const MUCH = 1_500_000; // characters
const fill = (part: string) => part.repeat(Math.ceil(MUCH / part.length));
const zwo = (steps: string) => `<workout_file><workout>${steps}</workout></workout_file>`;
const erg = (part: string) => `[COURSE HEADER]\nMINUTES WATTS\n[END COURSE HEADER]\n${part}`;

/** A FIT file with these messages. */
function fit(...messages: number[][]): Uint8Array {
  const body = messages.flat();
  const head = new Uint8Array(14);
  head.set([14, 0x20]);
  new DataView(head.buffer).setUint32(4, body.length, true);
  head.set(text(".FIT"), 8);
  return new Uint8Array([...head, ...body, 0, 0]);
}

const FILES: Record<string, () => Uint8Array> = {
  "comments without an end": () => text(`<workout_file>${fill("<!--")}`),
  "programs without an end": () => text(`<workout_file>${fill("<workout>")}`),
  "tags without an end": () => text(zwo(fill("<a "))),
  "a very long word": () => text(zwo(`<${fill("a")}`)),
  "a very long word in a tag": () => text(zwo(`<a ${fill("a")}>`)),
  "quotes without an end": () => text(zwo(fill("<a b=\"'"))),
  "attributes without an end": () => text(zwo(`<a ${fill("b=' ")}>`)),
  "a tag full of spaces": () => text(zwo(`<a b${fill(" ")}>`)),
  "millions of intervals": () => text(zwo(fill('<IntervalsT Repeat="200" OnDuration="1" OffDuration="1" OnPower="1" OffPower="1"/>'))),
  "parts without an end": () => text(erg(fill("[COURSE DATA]\n"))),
  "parts on one line": () => text(erg(fill("[COURSE DATA]"))),
  "a line full of spaces": () => text(`[COURSE HEADER]\nDESCRIPTION =${fill(" ")}x\nMINUTES WATTS\n[END COURSE HEADER]`),
  "a text full of tabs": () => text(erg(`[COURSE TEXT]\n1 a${fill("\t")}b\n[END COURSE TEXT]`)),
  "many minutes": () => text(erg(`[COURSE DATA]\n${fill("1 1\n2 2\n")}[END COURSE DATA]`)),
  // A step that repeats step 200, which is not there, 4 billion times.
  "a repeat of nothing": () => fit([0x40, 0, 0, 27, 0, 3, 1, 1, 0, 2, 4, 0x86, 4, 4, 0x86], [0, 6, 200, 0, 0, 0, 0xfe, 0xff, 0xff, 0xff]),
  "fields without a size": () => fit([0x40, 0, 0, 27, 0, 255, ...Array.from({ length: 255 }, () => [1, 0, 7]).flat()], new Array(1_000_000).fill(0)),
};

for (const [name, make] of Object.entries(FILES)) {
  test(`refuses a training file with ${name} at once`, () => {
    const file = make();
    const from = performance.now();
    expect(() => readWorkoutFile(file)).toThrow(WorkoutProblem);
    expect(performance.now() - from).toBeLessThan(3000); // about 0.1 s on an ordinary computer
  });
}
