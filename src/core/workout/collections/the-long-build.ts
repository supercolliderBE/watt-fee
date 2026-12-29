// SPDX-License-Identifier: AGPL-3.0-or-later
import { calm, collection, ftpTest, hard, hold, times } from "../collection.ts";

// Our own rides, made from general training knowledge. Nothing in here may come from another plan (SPEC.md, Milestone 4).

/** Under and over the FTP without a rest. */
const waves = (count: number, under: number, over: number) => times(count, hold(2, under), hold(1, over));
/** Easy riding in parts of ten minutes. */
const easy = (tens: number) => times(tens, hold(8, 0.63), hold(2, 0.68));

export const THE_LONG_BUILD = collection({
  id: "the-long-build",
  name: "The Long Build",
  level: "advanced",
  trophy: { name: "the Golden Boat That Probably Floats", shape: "ship" },
  about: "Twelve weeks for a much stronger engine. First you build the hull with long, firm efforts, then you go to sea at your FTP, and in the last month you ride through the storm above it. Every fourth week is light. Two hard rides, an easy one and a long one a week: this asks a lot, so sleep and eat well, and skip a ride when you are ill or very tired. Did Raise the Roof feel good? Then you are ready.",
}, [
  { name: "Lay the keel", rides: [
    ftpTest("All rides are made to fit your FTP, so start with a test. Do you know your FTP already? Then mark this one as done."),
    calm("Smell of fresh wood", "Easy. There is plenty of work to come.", "Easy to begin with", ...easy(4)),
    hard("Three planks", "Three efforts of 10 minutes, just below your limit.", "Three times 10 minutes", ...times(3, hold(10, 0.87), hold(4, 0.5))),
    calm("Along the quay", "The first long one, easy with a few firm parts.", "Long and calm", ...times(4, hold(11, 0.65), hold(4, 0.76))),
  ] },
  { name: "Bend the ribs", rides: [
    hard("Three longer planks", "The planks of last week, two minutes longer.", "Three times 12 minutes", ...times(3, hold(12, 0.88), hold(4, 0.5))),
    calm("Sawdust", "Easy, with quick feet.", "Quick feet, little power", ...times(5, hold(5, 0.62, 85), hold(2, 0.62, 100))),
    hard("Hammer and nails", "Slow and strong pedalling for 6 minutes at a time.", "Slow and strong", ...times(4, hold(6, 0.9, 70), hold(3, 0.5))),
    calm("Round the harbour", "Long, with firm parts.", "Long, with firm parts", ...times(4, hold(11, 0.65), hold(5, 0.78))),
  ] },
  { name: "Close the hull", rides: [
    hard("Two heavy beams", "Twice 20 minutes, just below your limit.", "Twice 20 minutes", ...times(2, hold(20, 0.89), hold(5, 0.5))),
    calm("Paint and wait", "Easy. Paint needs time to dry, and so do you.", "Easy, let it dry", ...easy(4)),
    hard("Tar the seams", "Three quarters of an hour of work in three parts.", "Three times 15 minutes", ...times(3, hold(15, 0.88), hold(4, 0.5))),
    calm("To the lighthouse", "80 minutes with some firm riding.", "Pace yourself", ...times(4, hold(12, 0.65), hold(5, 0.8))),
  ] },
  { name: "Let the wood swell", rides: [
    calm("Feet in the water", "The first light week.", "A light week", hold(35, 0.6)),
    hard("Check for leaks", "Two short efforts to stay awake.", "Not much today", ...times(2, hold(8, 0.88), hold(4, 0.5))),
    calm("Seagulls", "Easy, with quick feet.", "Easy, with quick feet", ...times(5, hold(5, 0.6, 85), hold(2, 0.6, 100))),
    calm("Sunday sail", "A bit longer, and very calm.", "Calm water", ...easy(5)),
  ] },
  { name: "Leave the harbour", rides: [
    hard("Four sails", "Four times 8 minutes, close to your FTP.", "Four times 8 minutes", ...times(4, hold(8, 0.96), hold(4, 0.5))),
    calm("Calm bay", "Easy.", "Easy", ...easy(4)),
    hard("First waves", "Under your FTP and over it, without a rest.", "Two minutes under, one over", ...times(3, ...waves(3, 0.92, 1.05), hold(5, 0.5))),
    calm("Follow the coast", "Long, with four firm parts.", "Long and steady", ...times(4, hold(12, 0.65), hold(5, 0.82))),
  ] },
  { name: "Open water", rides: [
    hard("Three sails", "Fewer than last week, but two minutes longer.", "Three times 10 minutes", ...times(3, hold(10, 0.97), hold(4, 0.5))),
    calm("Dolphins", "Easy, with quick feet.", "Jump along with them", ...times(6, hold(5, 0.62, 85), hold(2, 0.62, 105))),
    hard("Longer waves", "One wave more in every round.", "Four waves in each round", ...times(3, ...waves(4, 0.92, 1.06), hold(5, 0.5))),
    calm("No land in sight", "Almost an hour and a half.", "Eat and drink enough", ...times(4, hold(13, 0.65), hold(6, 0.82))),
  ] },
  { name: "Full sail", rides: [
    hard("Two times fifteen", "Two long efforts at almost your FTP. This is the key ride of this month.", "Twice 15 minutes. Breathe", ...times(2, hold(15, 0.97), hold(6, 0.5))),
    calm("Behind an island", "Easy, out of the wind.", "Out of the wind", ...easy(4)),
    hard("High waves", "The same waves, but higher.", "Higher waves today", ...times(3, ...waves(4, 0.94, 1.09), hold(5, 0.5))),
    calm("Halfway across", "The longest ride of all twelve weeks.", "The longest one. Start calmly", ...times(4, hold(14, 0.65), hold(6, 0.83))),
  ] },
  { name: "No wind", rides: [
    calm("Drifting", "The second light week. You need this one.", "Just drift", hold(35, 0.6)),
    hard("Fix the sails", "Three short efforts, and that is all.", "Short and controlled", ...times(3, hold(5, 0.92), hold(4, 0.5))),
    calm("Fishing", "Easy. Did you catch something?", "Patience is the exercise", hold(38, 0.62)),
    ftpTest("After two months your FTP may have grown. Test it again, so that the storm fits you."),
  ] },
  { name: "Dark clouds", rides: [
    hard("Five gusts", "Three minutes well above your FTP.", "Five times 3 minutes", ...times(5, hold(3, 1.13), hold(3, 0.5))),
    calm("Tie everything down", "Easy.", "Easy before the storm", ...easy(4)),
    hard("Hold the wheel", "Three times 10 minutes at your FTP.", "Three times 10 at your FTP", ...times(3, hold(10, 0.98), hold(5, 0.5))),
    calm("Long swell", "Long, with firm parts.", "Long and steady", ...times(4, hold(12, 0.65), hold(5, 0.83))),
  ] },
  { name: "Storm", rides: [
    hard("Five long gusts", "Half a minute longer than last week. This is where your engine grows.", "Five times 3 and a half", ...times(5, hold(3.5, 1.14), hold(3.5, 0.5))),
    calm("Eye of the storm", "It is quiet here. Enjoy it.", "Quiet, for now", ...times(5, hold(5, 0.62, 85), hold(2, 0.62, 100))),
    hard("Lightning", "Half a minute on, half a minute off, in three rounds.", "Three rounds of lightning", ...times(3, ...times(8, hold(0.5, 1.22), hold(0.5, 0.5)), hold(5, 0.5))),
    calm("Ride the swell", "Long, but a little shorter than before the storm.", "Calmer water today", ...times(4, hold(12, 0.64), hold(4, 0.82))),
  ] },
  { name: "The last cape", rides: [
    hard("Six gusts", "The hardest ride of The Long Build. Is it too much? Make it 5 % easier with the − button.", "The hardest one. You can do it", ...times(6, hold(3.5, 1.13), hold(3.5, 0.5))),
    calm("Warm soup", "Easy. You have earned it.", "Easy. Well deserved", hold(38, 0.6)),
    hard("Around the cape", "Four times 8 minutes at your FTP. After this you can see land.", "Land is close now", ...times(4, hold(8, 1), hold(4, 0.5))),
    calm("Land!", "The last long ride.", "The last long one", ...times(4, hold(12, 0.65), hold(4, 0.8))),
  ] },
  { name: "Home port", rides: [
    hard("Sail in", "Short and sharp, to stay awake while you recover.", "Short and sharp", ...times(4, hold(2, 1.08), hold(4, 0.5)), hold(6, 0.6)),
    calm("Drop the anchor", "Easy.", "Easy. Almost home", hold(35, 0.6)),
    calm("Polish the brass", "Easy, with four short efforts. Do it the day before the test.", "Four short efforts today", hold(12, 0.62), ...times(4, hold(1, 1.05), hold(3, 0.5)), hold(8, 0.6)),
    ftpTest("See what twelve weeks have done. Do the same kind of test as in week 1, or you cannot compare them."),
  ] },
]);
