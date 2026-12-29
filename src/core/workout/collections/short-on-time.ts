// SPDX-License-Identifier: AGPL-3.0-or-later
import { calm, collection, hold, quick, times } from "../collection.ts";

// Our own rides, made from general training knowledge. Nothing in here may come from another plan (SPEC.md, Milestone 4).

export const SHORT_ON_TIME = collection({
  id: "short-on-time",
  name: "Short on Time",
  level: "medium",
  trophy: { name: "the Golden Alarm Clock", shape: "clock" },
  about: "Two rides a week of 30 to 40 minutes. Because they are short, most of them are hard. Leave at least two days between them, and if you have time for a third ride, make that an easy one.",
}, [
  { name: "Before breakfast", rides: [
    quick("Three hot coffees", "Three efforts of 5 minutes just below your FTP.", "Three times 5 minutes", ...times(3, hold(5, 0.92), hold(2, 0.5))),
    quick("Eight emails", "One minute of work and a bit more rest, eight times. Quick and clear.", "Short ones. Eight of them", ...times(8, hold(1, 1.12), hold(1.5, 0.5))),
  ] },
  { name: "Lunch break", rides: [
    quick("Four quick meetings", "Four minutes at your FTP. Unlike real meetings, these end on time.", "Four times 4 minutes", ...times(4, hold(4, 1), hold(2, 0.5))),
    quick("Two long calls", "Two steady efforts of 10 minutes.", "Steady today", ...times(2, hold(10, 0.88), hold(3, 0.5))),
  ] },
  { name: "Between two trains", rides: [
    quick("Five sprints for the bus", "Two and a half hard minutes each. You will breathe hard.", "Catch that bus", ...times(5, hold(2.5, 1.12), hold(2.5, 0.5))),
    quick("Changing platforms", "Under your FTP and over it, without a rest in between.", "Two minutes under, one over", ...times(2, ...times(3, hold(2, 0.92), hold(1, 1.06)), hold(4, 0.5))),
  ] },
  { name: "Day off", rides: [
    calm("Phone on silent", "An easy ride, because this is the light week.", "Nobody can reach you now", hold(21, 0.63)),
    quick("Three short notes", "Just enough to keep your legs awake.", "Short, and not too hard", ...times(3, hold(4, 0.88), hold(3, 0.5))),
  ] },
  { name: "Overtime", rides: [
    quick("Two deadlines", "Two efforts of 11 minutes, close to your FTP.", "Twice 11 minutes", ...times(2, hold(11, 0.93), hold(3, 0.5))),
    quick("Thirty-thirty", "Half a minute hard and half a minute easy, eight times, and then the same again. It gets hard near the end of each round.", "Half a minute on, half off", ...times(2, ...times(8, hold(0.5, 1.22), hold(0.5, 0.5)), hold(4, 0.5))),
  ] },
  { name: "Friday afternoon", rides: [
    quick("Five last calls", "Half a minute longer than two weeks ago.", "Five times 3 minutes", ...times(5, hold(3, 1.12), hold(2.5, 0.5))),
    quick("Closing time", "Three times 7 minutes at your FTP. After this the weekend starts.", "The last one. Make it count", ...times(3, hold(7, 1), hold(2.5, 0.5))),
  ] },
]);
