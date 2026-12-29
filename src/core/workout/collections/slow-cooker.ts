// SPDX-License-Identifier: AGPL-3.0-or-later
import { calm, collection, hold, times } from "../collection.ts";

// Our own rides, made from general training knowledge. Nothing in here may come from another plan (SPEC.md, Milestone 4).

/** Easy riding in parts of ten minutes, with a little change so that it does not get boring. */
const easy = (tens: number) => times(tens, hold(8, 0.63), hold(2, 0.7));
/** The same power with other legs. */
const feet = (count: number) => times(count, hold(5, 0.65, 85), hold(2.5, 0.65, 100));

export const SLOW_COOKER = collection({
  id: "slow-cooker",
  name: "Slow Cooker",
  level: "medium",
  trophy: { name: "the Golden Slow Cooker", shape: "pot" },
  about: "A calm base, for the winter or before harder training. Long rides at a low heat, and never above 80 % of your FTP. It is medium because of the time, not because of the effort: 60 to 90 minutes a ride. Put on some music or a film.",
}, [
  { name: "Chop the vegetables", rides: [
    calm("Carrots", "Easy riding, to get used to the length.", "Low heat, long time", ...easy(5)),
    calm("Onions", "The same power, but your feet go faster now and then. No tears.", "Play with your rpm", ...feet(7)),
    calm("Potatoes", "Ten minutes longer than the carrots.", "Calm, and a bit longer", ...easy(6)),
  ] },
  { name: "Low heat", rides: [
    calm("Lid on", "Easy riding. You can talk all the time.", "Can you still talk? Good", ...easy(5)),
    calm("Three spoons of salt", "Three parts with a bit more pressure.", "Three times 12 minutes", ...times(3, hold(12, 0.76), hold(5, 0.6))),
    calm("Let it simmer", "Easy, and nothing else.", "Just let it simmer", ...easy(6)),
  ] },
  { name: "It starts to smell good", rides: [
    calm("Stir now and then", "Fast feet, a bit more often than two weeks ago.", "Quick feet now and then", ...feet(8)),
    calm("Three bay leaves", "Three efforts of 14 minutes that never get really hard.", "Three times 14 minutes", ...times(3, hold(14, 0.77), hold(5, 0.6))),
    calm("Do not lift the lid", "The longest one so far. Take enough to drink.", "Drink enough today", ...easy(7)),
  ] },
  { name: "Turn it down", rides: [
    calm("Half the heat", "A light week.", "Easier this week", hold(50, 0.58)),
    calm("Taste a little", "Easy, with fast feet.", "Easy, with quick feet", ...feet(7)),
    calm("Wash the dishes", "Something quiet, before we turn up the heat.", "Nothing special today", ...easy(5)),
  ] },
  { name: "Back on the stove", rides: [
    calm("More broth", "A long and easy ride to start the second half.", "Long and easy", ...easy(6)),
    calm("Two big spoons", "Twice 20 minutes at a good, steady pace.", "Twice 20 minutes", ...times(2, hold(20, 0.78), hold(6, 0.6))),
    calm("All afternoon", "80 minutes. Films are longer than that.", "80 minutes. Sit back", ...easy(7)),
  ] },
  { name: "Thicken the sauce", rides: [
    calm("Whisk", "An hour of play with your rpm.", "Whisk, whisk, whisk", ...feet(8)),
    calm("Three knobs of butter", "The most work of all your rides so far.", "Three times 16 minutes", ...times(3, hold(16, 0.78), hold(5, 0.6))),
    calm("Slow and steady", "Long, and still easy.", "Slow and steady", ...times(3, hold(20, 0.64), hold(5, 0.7))),
  ] },
  { name: "The big pot", rides: [
    calm("Second helping", "Easy, to prepare for the big ones.", "Easy before the big ones", ...easy(6)),
    calm("Two ladles", "Twice 25 minutes. This is as firm as it gets.", "Twice 25 minutes", ...times(2, hold(25, 0.78), hold(6, 0.6))),
    calm("Dinner for eight", "An hour and a half: the longest ride of all.", "90 minutes. Enjoy your meal", ...easy(8)),
  ] },
  { name: "Serve", rides: [
    calm("Set the table", "Light, to recover from last week.", "Recover from last week", hold(50, 0.6)),
    calm("Four small plates", "Four times 10 minutes, and that should feel comfortable now.", "Four times 10 minutes", ...times(4, hold(10, 0.8), hold(4, 0.6))),
    calm("Dessert", "One more long one. After this you are ready for harder training, such as Raise the Roof.", "The last one. Well cooked!", ...easy(7)),
  ] },
]);
