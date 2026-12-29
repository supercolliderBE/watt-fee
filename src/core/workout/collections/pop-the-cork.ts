// SPDX-License-Identifier: AGPL-3.0-or-later
import { calm, collection, hard, hold, times } from "../collection.ts";

// Our own rides, made from general training knowledge. Nothing in here may come from another plan (SPEC.md, Milestone 4).

export const POP_THE_CORK = collection({
  id: "pop-the-cork",
  name: "Pop the Cork",
  level: "advanced",
  trophy: { name: "the Golden Bottle, Slightly Shaken", shape: "bottle" },
  about: "For sprints, short steep hills and riding away from your friends. Four weeks of very short and very hard efforts. The rides are not long, but you need a good base and fresh legs. The trainer needs a few seconds to get heavy, so start to push when the time of the rest is almost over. The game never goes above 400 W, so if your FTP is higher than about 265 W, the hardest parts are lighter for you than planned.",
}, [
  { name: "Shake the bottle", rides: [
    hard("Ten bubbles", "Half a minute hard, and long rests. Every one should be as good as the first.", "Ten times half a minute", ...times(10, hold(0.5, 1.4), hold(2, 0.5))),
    calm("Flat water", "Easy, because the hard rides only work with fresh legs.", "No bubbles today", hold(35, 0.62)),
    hard("Six short walls", "One minute on a steep wall. Keep pushing until the top.", "Six walls of 1 minute", ...times(6, hold(1, 1.28), hold(3, 0.5))),
  ] },
  { name: "Loosen the wire", rides: [
    hard("Fizz", "Half a minute on, half a minute off, in two rounds. You have to start the next one before you are ready.", "Short rests. Stay calm", ...times(2, ...times(9, hold(0.5, 1.25), hold(0.5, 0.5)), hold(5, 0.5))),
    calm("Still water", "Easy riding and quick feet.", "Quick feet, no power", ...times(5, hold(5, 0.62, 85), hold(2, 0.62, 105))),
    hard("Attack, and stay away", "Half a minute to get away, and then 3 minutes at your FTP so that nobody comes back.", "Attack, and then hold on", ...times(5, hold(0.5, 1.45), hold(3, 1), hold(4, 0.5))),
  ] },
  { name: "Thumb on the cork", rides: [
    hard("Twelve bubbles", "Two more than in week 1, and a little harder.", "Twelve times half a minute", ...times(12, hold(0.5, 1.45), hold(2, 0.5))),
    calm("Tap water", "Easy. The hardest ride comes next.", "Save it for the next one", hold(35, 0.6)),
    hard("Eight short walls", "More walls, and steeper ones.", "Eight walls of 1 minute", ...times(8, hold(1, 1.32), hold(3, 0.5))),
  ] },
  { name: "Pop!", rides: [
    hard("Champagne shower", "Three rounds of half a minute on and half a minute off. This is the big one.", "Three rounds. Hold on tight", ...times(3, ...times(8, hold(0.5, 1.28), hold(0.5, 0.5)), hold(4, 0.5))),
    calm("Ice bucket", "Cool your legs for the last ride.", "Cool down for the last one", hold(32, 0.6)),
    hard("The final sprint", "A small race: ride along, close three gaps, and give everything in the last minute.", "It is a race. Stay in the group", ...times(3, hold(4, 0.85), hold(1, 1.2), hold(3, 0.6)), hold(4, 0.95), hold(1, 1.4), hold(3, 0.5)),
  ] },
]);
