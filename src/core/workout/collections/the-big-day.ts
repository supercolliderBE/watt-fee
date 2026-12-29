// SPDX-License-Identifier: AGPL-3.0-or-later
import { calm, collection, hard, hold, times } from "../collection.ts";

// Our own rides, made from general training knowledge. Nothing in here may come from another plan (SPEC.md, Milestone 4).

/** Long riding with a firm part in every quarter of an hour, like small hills on the way. */
const road = (quarters: number, hill: number) => times(quarters, hold(11, 0.65), hold(4, hill));

export const THE_BIG_DAY = collection({
  id: "the-big-day",
  name: "The Big Day",
  level: "advanced",
  trophy: { name: "the Golden Banana of the Big Day", shape: "banana" },
  about: "For one long event: a tour with friends, a ride of 100 miles or a day in the mountains. Each week has a ride with efforts, an easy one and a long one, up to two hours. It is advanced because of the time in the saddle. Use the long rides to try out what you want to eat and drink on the day itself. Start eight weeks before it.",
}, [
  { name: "Send in the form", rides: [
    hard("Three hills before lunch", "Three efforts of 10 minutes, just below your limit.", "Three times 10 minutes", ...times(3, hold(10, 0.86), hold(4, 0.5))),
    calm("Check the tyres", "Easy.", "Easy today", hold(35, 0.63)),
    calm("To the next town", "A long ride with small hills.", "Small hills on the way", ...road(5, 0.78)),
  ] },
  { name: "Look at the map", rides: [
    hard("Headwind", "Two long efforts at a pace that you could hold for hours on the day itself.", "Heads down, into the wind", ...times(2, hold(20, 0.82), hold(5, 0.5))),
    calm("Oil the chain", "Easy, with quick feet.", "Smooth as a clean chain", ...times(5, hold(5, 0.62, 85), hold(2, 0.62, 100))),
    calm("Two towns further", "A quarter of an hour longer than last week.", "Eat something on the way", ...road(6, 0.8)),
  ] },
  { name: "Buy too much food", rides: [
    hard("The hill behind the church", "Five climbs of 4 minutes, around your FTP.", "Five times 4 minutes", ...times(5, hold(4, 1.02), hold(3, 0.5))),
    calm("Try the new shorts", "Easy. Better to find out now than on the day.", "Easy, in your best shorts", hold(38, 0.63)),
    calm("Bananas", "An hour and three quarters. Eat something every half hour.", "Eat every half hour", ...road(6, 0.82), hold(5, 0.62)),
  ] },
  { name: "Rain check", rides: [
    calm("Stay in bed longer", "The light week.", "A light week. Enjoy it", hold(35, 0.6)),
    hard("Dry spell", "Two short efforts between two showers.", "Not too hard today", ...times(2, hold(11, 0.85), hold(4, 0.5))),
    calm("Between two showers", "Shorter than you are used to, on purpose.", "Shorter on purpose", ...road(3, 0.75), hold(10, 0.62)),
  ] },
  { name: "Longer shadows", rides: [
    hard("Second headwind", "Three times a quarter of an hour, firm and steady.", "Three times 15 minutes", ...times(3, hold(15, 0.87), hold(4, 0.5))),
    calm("Wash the bottles", "Easy.", "Easy between two big ones", hold(38, 0.62)),
    calm("Past the last town", "Long, with hills that you really feel.", "Long. Start calmly", ...road(6, 0.85), hold(5, 0.62)),
  ] },
  { name: "Far from home", rides: [
    hard("The hill that nobody told you about", "Six efforts of 4 minutes around your FTP.", "Six times 4 minutes", ...times(6, hold(4, 1.02), hold(3, 0.5))),
    calm("Send a postcard", "Easy, with quick feet.", "Quick feet, little power", ...times(5, hold(5, 0.62, 85), hold(2, 0.62, 100))),
    calm("Forgot the way", "Almost two hours, with the last hills on tired legs.", "Save something for the end", ...road(4, 0.8), ...times(3, hold(9, 0.65), hold(5, 0.86))),
  ] },
  { name: "The dress rehearsal", rides: [
    hard("Over the top", "Three times 12 minutes, close to your FTP.", "Three times 12 minutes", ...times(3, hold(12, 0.92), hold(4, 0.5))),
    calm("Lay out your clothes", "Easy, because the long one is next.", "Rest for the long one", hold(35, 0.6)),
    calm("As if it were the day", "Two hours. Same breakfast, same clothes, same food as on the big day.", "Do everything as on the day", ...road(7, 0.82), hold(5, 0.62)),
  ] },
  { name: "The week itself", rides: [
    hard("A last look", "Short, so that you stay fresh.", "Short today. Stay fresh", ...times(3, hold(6, 0.9), hold(4, 0.5))),
    calm("Early to bed", "Easy. All the work is done.", "The work is done", hold(35, 0.6)),
    calm("Open the legs", "The day before: easy, with a few short efforts. Tomorrow is the big day. Have a great ride!", "Tomorrow is the big day!", hold(15, 0.6), ...times(4, hold(1, 1), hold(3, 0.5)), hold(8, 0.58)),
  ] },
]);
