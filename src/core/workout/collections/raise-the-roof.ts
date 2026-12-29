// SPDX-License-Identifier: AGPL-3.0-or-later
import { calm, collection, ftpTest, hard, hold, times } from "../collection.ts";

// Our own rides, made from general training knowledge. Nothing in here may come from another plan (SPEC.md, Milestone 4).

/** Under and over the FTP without a rest, each two minutes and one minute. */
const waves = (count: number, under: number, over: number) => times(count, hold(2, under), hold(1, over));

export const RAISE_THE_ROOF = collection({
  id: "raise-the-roof",
  name: "Raise the Roof",
  level: "medium",
  trophy: { name: "the Golden House With a Loose Roof", shape: "house" },
  about: "For a higher FTP. Two or three rides a week are work, and the others are easy, because you get stronger while you recover. The efforts get longer first, and harder after that. Week 4 is light on purpose. Leave a day of rest between hard rides if you can.",
}, [
  { name: "Lay the bricks", rides: [
    ftpTest("All rides are made to fit your FTP, so start with a test. Do you know your FTP already? Then mark this one as done."),
    hard("Three solid walls", "Three efforts of 8 minutes, just below your limit. You should be able to say a short sentence.", "Three efforts of 8 minutes today", ...times(3, hold(8, 0.88), hold(4, 0.5))),
    calm("Coffee ride", "Easy from start to finish. If it feels too easy, it is right.", "Easy all the way", hold(35, 0.63)),
    hard("Two quarters", "Twice 15 minutes at a firm but comfortable pace, to get used to longer efforts.", "Find a rhythm that you can keep", ...times(2, hold(15, 0.8), hold(5, 0.5))),
  ] },
  { name: "First floor", rides: [
    hard("Three tens", "The same idea as last week, two minutes longer and a little harder.", "Three times 10 minutes today", ...times(3, hold(10, 0.9), hold(4, 0.5))),
    calm("Light feet", "An easy ride with short parts of fast pedalling. It is about your legs, not about power.", "Easy, but sometimes fast legs", ...times(5, hold(5, 0.62, 85), hold(2, 0.62, 100))),
    hard("Five short flights", "Five efforts of 3 minutes above your FTP. You will breathe hard, and that is the plan.", "Do not start too fast", ...times(5, hold(3, 1.1), hold(3, 0.5))),
    hard("The long corridor", "Three times 12 minutes of steady work with little rest.", "Steady work, short rests", ...times(3, hold(12, 0.82), hold(3, 0.5))),
  ] },
  { name: "Second floor", rides: [
    hard("Small waves", "You go just under your FTP, and then just over it, without a rest. It teaches your legs to recover while they work.", "Two minutes under, one over", ...times(3, ...waves(3, 0.92, 1.05), hold(5, 0.5))),
    calm("Long coffee ride", "Easy again, and a little longer.", "Take it easy", hold(40, 0.64)),
    hard("Five long flights", "The short climbs of last week, but half a minute longer.", "Five times 3 and a half minutes", ...times(5, hold(3.5, 1.12), hold(3.5, 0.5))),
    hard("Two twenties", "Twice 20 minutes just below your limit. Long, but you have worked up to it.", "Two long ones. Settle in", ...times(2, hold(20, 0.88), hold(5, 0.5))),
  ] },
  { name: "Let the cement dry", rides: [
    calm("Feet up", "This is the light week. Your body now turns the work of three weeks into strength.", "Rest is training too", hold(35, 0.6)),
    hard("Three sixes", "Short efforts to keep your legs awake, and no more than that.", "Short and sweet", ...times(3, hold(6, 0.9), hold(4, 0.5))),
    calm("Light feet again", "Easy, with short parts of fast pedalling.", "Easy, and sometimes fast legs", ...times(5, hold(5, 0.6, 85), hold(2, 0.6, 100))),
    hard("Fresh legs", "Two comfortable efforts. You should finish with energy left.", "You should finish fresh", ...times(2, hold(12, 0.78), hold(4, 0.5))),
  ] },
  { name: "Top floor", rides: [
    hard("Knock on the ceiling", "Three times 10 minutes almost at your FTP. Is it too much? Make it 5 % easier with the − button.", "Close to your limit today", ...times(3, hold(10, 0.97), hold(5, 0.5))),
    calm("Coffee and cake", "An easy ride between two big ones.", "Easy. Save some for the next one", hold(40, 0.64)),
    hard("Big waves", "Longer waves than in week 3, and higher ones.", "Two minutes under, one over", ...times(3, ...waves(4, 0.93, 1.08), hold(5, 0.5))),
    hard("The long haul", "The longest ride of the six weeks: three quarters of an hour of work in three parts.", "The biggest one. Drink enough", ...times(3, hold(15, 0.9), hold(4, 0.5))),
  ] },
  { name: "Raise the roof", rides: [
    hard("Through the ceiling", "Four times 8 minutes at your FTP. This is the last hard one before the test.", "The last big push", ...times(4, hold(8, 1), hold(4, 0.5))),
    calm("Slow lane", "Recover for the test.", "Save your legs", hold(35, 0.6)),
    calm("Wake-up call", "Easy, with four short efforts so that your legs do not fall asleep. Do it the day before the test.", "Easy, with four short efforts", hold(12, 0.62), ...times(4, hold(1, 1.05), hold(3, 0.5)), hold(8, 0.6)),
    ftpTest("See how high the roof is now. Do the same test as in week 1, or you cannot compare the two."),
  ] },
]);
