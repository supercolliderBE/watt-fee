// SPDX-License-Identifier: AGPL-3.0-or-later
import { calm, collection, hold, times } from "../collection.ts";

// Our own rides, made from general training knowledge. Nothing in here may come from another plan (SPEC.md, Milestone 4).

export const EASY_DOES_IT = collection({
  id: "easy-does-it",
  name: "Easy Does It",
  level: "easy",
  trophy: { name: "the Golden Slipper", shape: "slipper" },
  about: "Get fitter without ever going very hard. No sprints, no gasping, and never longer than three quarters of an hour. Good after First Weeks, if you are coming back after some time, or if you simply do not like to suffer.",
}, [
  { name: "Slippers on", rides: [
    calm("A walk in the park", "Easy all the way.", "Nice and easy", hold(22, 0.6)),
    calm("Garden path", "Gentle changes between easy and a little less easy.", "Gentle ups and downs", ...times(4, hold(4, 0.68), hold(2, 0.55))),
    calm("Quick slippers", "One faster minute in every five, without more power.", "Quick feet, little power", ...times(5, hold(4, 0.6, 85), hold(1, 0.6, 100))),
  ] },
  { name: "Round the block", rides: [
    calm("The long way home", "Easy, and a little longer.", "Take the long way", hold(26, 0.62)),
    calm("Three benches", "Three comfortable efforts, with a rest on a bench after each.", "Three times 6 minutes", ...times(3, hold(6, 0.71), hold(3, 0.55))),
    calm("Heavy and light", "Slow, heavy pedalling and then light and fast. Stay in the saddle.", "Heavy first, then light", ...times(4, hold(3, 0.7, 65), hold(3, 0.58, 90))),
  ] },
  { name: "Out of town", rides: [
    calm("Fields and cows", "Half an hour of quiet riding.", "Enjoy the quiet", hold(30, 0.62)),
    calm("Three bridges", "A minute longer than the benches of last week.", "Three times 7 minutes", ...times(3, hold(7, 0.73), hold(3, 0.55))),
    calm("Up the stairs, down the slide", "Every step is a little higher. After the top you slide down again.", "Step by step", ...times(2, hold(4, 0.6), hold(4, 0.67), hold(4, 0.74), hold(3, 0.55))),
  ] },
  { name: "Sunday week", rides: [
    calm("Short and lazy", "A light week, so that your body can catch up.", "Lazy is the plan", hold(20, 0.58)),
    calm("Four small waves", "Just enough to stay awake.", "Small waves today", ...times(4, hold(3, 0.68), hold(2, 0.55))),
    calm("Window shopping", "Easy again. Next week you will be glad that you rested.", "Look, but do not push", hold(22, 0.6)),
  ] },
  { name: "Over the hill", rides: [
    calm("The scenic route", "Your longest easy ride so far.", "Longer, and still easy", hold(32, 0.63)),
    calm("Two long benches", "Two efforts of 12 minutes. Steady is all you need.", "Twice 12 minutes, steady", ...times(2, hold(12, 0.74), hold(4, 0.55))),
    calm("Five gusts of wind", "Two minutes with a bit more pressure, and long rests.", "Lean into the wind", ...times(5, hold(2, 0.8), hold(4, 0.58))),
  ] },
  { name: "All the way", rides: [
    calm("Three quarters", "45 minutes without a break. Six weeks ago that was a lot.", "45 minutes. No hurry", hold(35, 0.62)),
    calm("Three big bridges", "The hardest ride of this collection, and still a friendly one.", "Three times 8 minutes", ...times(3, hold(8, 0.76), hold(3, 0.55))),
    calm("Lap of honour", "Rolling along to celebrate. Are you curious what it brought you? Then do an FTP test in a few days.", "This one is to celebrate", ...times(5, hold(3, 0.6), hold(3, 0.72))),
  ] },
]);
