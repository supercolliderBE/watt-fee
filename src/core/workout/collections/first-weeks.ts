// SPDX-License-Identifier: AGPL-3.0-or-later
import { calm, collection, hold, times } from "../collection.ts";

// Our own rides, made from general training knowledge. Nothing in here may come from another plan (SPEC.md, Milestone 4).

export const FIRST_WEEKS = collection({
  id: "first-weeks",
  name: "First Weeks",
  level: "easy",
  trophy: { name: "the Golden Rubber Duck", shape: "duck" },
  about: "For your first weeks on an indoor bike, or after a long break. Short rides, and nothing that leaves you gasping. You do not need to test your FTP first: for a careful start, fill in one and a half times your weight in kilos, so 105 W if you weigh 70 kg. Too easy or too hard? Use the + and − buttons.",
}, [
  { name: "Hello, bike", rides: [
    calm("First metres", "Just pedal, and get used to a trainer that decides the power for you. When you pedal faster, it gets lighter by itself.", "Welcome! Just pedal", hold(20, 0.58)),
    calm("A little up and down", "Small changes in power, so that you feel what the trainer does.", "Feel the small changes", ...times(4, hold(3, 0.66), hold(2, 0.52))),
    calm("Round and round", "Pedal a bit faster now and then. It should feel light, not hard.", "Watch your rpm today", ...times(4, hold(4, 0.58, 80), hold(1, 0.58, 95))),
  ] },
  { name: "Finding a rhythm", rides: [
    calm("Five minutes more", "The same easy pace, and a little longer.", "Find your rhythm", hold(25, 0.6)),
    calm("Four friendly hills", "Your first small efforts. You can still talk during all of them.", "Four small hills of 3 minutes", ...times(4, hold(3, 0.75), hold(3, 0.5))),
    calm("Dancing feet", "Easy, with one fast minute each time. Do you bounce on the saddle? Then pedal a bit slower.", "Light and quick feet", ...times(5, hold(4, 0.6, 85), hold(1, 0.6, 100))),
  ] },
  { name: "Getting warm", rides: [
    calm("Three times five", "Longer efforts, at the same friendly level.", "Three efforts of 5 minutes", ...times(3, hold(5, 0.76), hold(3, 0.5))),
    calm("Look around", "An easy ride to enjoy the view. Drink something too.", "Nothing to do but ride", hold(28, 0.6)),
    calm("Five little pushes", "Two minutes with more pressure, and plenty of rest after each.", "Push, and then rest", ...times(5, hold(2, 0.84), hold(3, 0.5))),
  ] },
  { name: "You are a cyclist now", rides: [
    calm("Just riding", "Remember how the first ride felt? This one is longer and harder.", "Look how far you have come", hold(27, 0.62)),
    calm("Two tens", "Ten minutes at a time. A month ago you would not have started this.", "Twice 10 minutes. You can do it", ...times(2, hold(10, 0.76), hold(3, 0.5))),
    calm("Your graduation", "A bit of everything from the last weeks. After this you are ready for Easy Does It, or for an FTP test.", "A bit of everything today", ...times(3, hold(4, 0.7), hold(3, 0.8), hold(3, 0.5))),
  ] },
]);
