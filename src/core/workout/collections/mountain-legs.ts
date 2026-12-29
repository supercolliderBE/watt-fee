// SPDX-License-Identifier: AGPL-3.0-or-later
import { calm, collection, hard, hold, times } from "../collection.ts";

// Our own rides, made from general training knowledge. Nothing in here may come from another plan (SPEC.md, Milestone 4).

/** A climb that is steeper for a moment, again and again. */
const bends = (count: number, climb: number, bend: number) => times(count, hold(4, climb), hold(1, bend));

export const MOUNTAIN_LEGS = collection({
  id: "mountain-legs",
  name: "Mountain Legs",
  level: "medium",
  trophy: { name: "the Golden Mountain With Legs", shape: "mountain" },
  about: "For long climbs. You learn to hold a steady power for a long time, also with slow and heavy pedalling, and to cope with steep parts. Do your knees hurt when you pedal slowly? Then take a lighter gear and pedal faster. It goes well with the climbs in Giants of the Alps.",
}, [
  { name: "Foothills", rides: [
    hard("Three heavy eights", "Slow and strong pedalling, as on a steep road.", "Slow and strong", ...times(3, hold(8, 0.86, 70), hold(4, 0.5))),
    calm("Along the river", "An easy ride before the road goes up.", "Flat and easy", hold(35, 0.63)),
    hard("Four hay barns", "Shorter climbs, a little harder.", "Four climbs of 6 minutes", ...times(4, hold(6, 0.9, 80), hold(3, 0.5))),
  ] },
  { name: "First bends", rides: [
    hard("Three heavy tens", "The slow pedalling of last week, two minutes longer.", "Slow, strong and longer", ...times(3, hold(10, 0.88, 70), hold(4, 0.5))),
    calm("Cable car", "Let your legs hang and enjoy the view.", "Let your legs recover", ...times(4, hold(6, 0.62), hold(3, 0.6, 100))),
    hard("Steep corners", "A steady climb with a steep corner every five minutes. Do not rest after the corner: go on climbing.", "Mind the steep corners", ...times(3, ...bends(2, 0.84, 1.04), hold(5, 0.5))),
  ] },
  { name: "Above the trees", rides: [
    hard("Two long climbs", "Twice 18 minutes. Find a power that feels as if you could do it for ever.", "Settle in for a long one", ...times(2, hold(18, 0.88, 75), hold(5, 0.5))),
    calm("Marmots", "Easy. Whistle if you see one.", "Easy, and a bit longer", hold(40, 0.64)),
    hard("Five false tops", "Just over your FTP, for 4 minutes. Every time you think that this was the top.", "Five times 4 minutes", ...times(5, hold(4, 1.03), hold(3, 0.5))),
  ] },
  { name: "Down in the valley", rides: [
    calm("Village square", "The light week. Sit down, metaphorically.", "Time to recover", hold(35, 0.6)),
    hard("Three small chapels", "Short climbs, so that your legs do not forget.", "Short climbs today", ...times(3, hold(6, 0.86, 70), hold(4, 0.5))),
    calm("Cheese and bread", "Easy again. The high pass is waiting next week.", "Easy. Next week we go up", hold(36, 0.62)),
  ] },
  { name: "The high pass", rides: [
    hard("Two times twenty", "The longest climbs so far, and harder than two weeks ago.", "Twice 20 minutes. Be patient", ...times(2, hold(20, 0.91), hold(5, 0.5))),
    calm("Mountain lake", "Recover between two big days.", "Quiet as a lake", hold(40, 0.62)),
    hard("Twenty-one bends", "Well, nine. A long climb with a steep part in every bend.", "Climb on after every bend", ...times(3, ...bends(3, 0.87, 1.1), hold(4, 0.5))),
  ] },
  { name: "The top", rides: [
    hard("Thin air", "Three times 12 minutes, close to your FTP.", "Close to your limit", ...times(3, hold(12, 0.93, 75), hold(4, 0.5))),
    calm("Base camp", "Eat, drink and recover for the last climb.", "Rest before the top", hold(35, 0.6)),
    hard("Your own mountain", "One climb of 40 minutes that gets steeper near the top. Pick a real climb as the route for this one.", "One long climb. Start calmly", hold(10, 0.85), hold(10, 0.9), hold(10, 0.93), hold(8, 0.96), hold(2, 1.08)),
  ] },
]);
