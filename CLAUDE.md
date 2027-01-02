# Watt Fee?

A free, original indoor cycling game. The full specification is in [SPEC.md](SPEC.md). Read the relevant section before working on a step. What is left to do is in [TODO.md](TODO.md): tick things off there when they are done.

**Current step: Milestone 3, step 3 (the ride screen).** It is built and waits for the owner's check from the bike at `/ride.html`. Next is step 4, a full check on the bike. Meanwhile the owner chose to improve the graphics in small steps (the list is under Milestone 3 in SPEC.md): 1, light and atmosphere, 2, landscape, 3, rider and bike, and 4, things to ride past, are all built. Celebrations for everything that a rider finishes (SPEC.md, under Milestone 4) were added on request, and wait for the owner's look and ear. Riding without a smart trainer (SPEC.md 3.1) was added on request, and has not been tested on real sensors. Importing a GPX ride as a route was also added on request (SPEC.md, under Milestone 3); sharing routes online waits until the game is ready: no server before that (decisions in SPEC.md, under Milestone 3). Building the real world around a route goes in four steps (SPEC.md 1.6, "The real world"): 1, real hills and mountains, 2, real woods, fields and water, 3, buildings and villages, and 4, bridges, tunnels, rivers and side roads, are all built; 4 waits for the owner's check. Training programs from ZWO, ERG, MRC and FIT files (SPEC.md, under Milestone 4) were added on request, and wait for a check on the real trainer. A program that is longer than the road turns round on a roundabout and rides back. An FTP test and our own training collections (same place) are built: three tests and nine collections, which wait for a check on the real trainer; nothing may be copied from other plans. The routes menu has tabs, with the French Grand Tour 2026 as the first collection (SPEC.md, under Milestone 3). Volcanoes of the world, with lava and smoke (same place), is built and waits for the owner's look, and so are climates: trees and colours of the land that fit the place, and houses, signs, fences, lamps and flowers of each region. Coast roads and roads in the Arctic and in Antarctica, with polar bears and penguins, were added on request too, and wait for the owner's look. Along the Atlantic, 30 stages of EuroVelo 1, was built as the next collection, and waits for the owner's look. Making each road feel like its country goes in four steps (SPEC.md, "Feeling that you are there"): 1, real names on signs, 2, the road itself (lines, posts and riding on the left), 3, the land (crops, trees, rock and earth), and 4, things and sounds that are only there, are built and wait for the owner's look. A realistic look with photographs and Blender (same place) was added on request and is online: sky, grass, trees, road, houses of each region and real riders, which wait for a look in motion and a try on an old computer. A countdown to each new stage of a training program was added on request, and waits for the owner's look and ear. Recording rides and saving them as FIT files (SPEC.md, under Milestone 4) was added on request too; an upload to Garmin and Strava is still to be checked. Saving a profile in a file, and more riders in one browser (SPEC.md, "Rider data folder"), were added on request too, and so were a start page at the bare address and a rider who sprints, tucks and stops (SPEC.md, under Milestone 3). A page before each ride, to connect sensors and choose a route and training, and a health notice (SPEC.md, "The page before a ride"), were added on request, and wait for a check with the real trainer. Optimisation goes in steps too: 1, smaller files, 2, land that loads on the page before the ride, and 3, the ride page in parts (SPEC.md section 2, "The ride page"), are done. The desktop app (SPEC.md, Milestone 5, `desktop/`) was started on request; its first step waits for a check with the real trainer, and the maps of all routes are in it. It shares a folder with Chrome and Edge (SPEC.md, "Rider data folder"), and can be downloaded from GitHub Releases, for Mac and as a test version for Windows; Linux comes next, after the owner's go-ahead. The time of day, with night and stars (SPEC.md, under Milestone 4), was added on request: the moving sun, and the lamps on the bike and in the houses, are built and wait for the owner's look. Weather (same place) was added on request too: showers, and snow high up. Sound (SPEC.md, under Milestone 4) was added on request, and so were road surfaces (same place), whose feeling waits for a check on the real trainer. Riding without internet in a browser, with Save for offline at routes and collections (SPEC.md, "Hosting"), was added on request and waits for the owner's look. Graphics in three levels (SPEC.md, under Milestone 4) were added on request: choosing one, and Automatic, are built and wait for a try on an old computer. A second round of better graphics goes in five steps (same place): 1, light like a camera, 2, the ground beside the road, 3, surfaces that react to light, 4, trees (without undergrowth, as the owner chose), and 5, houses and rider, are built and wait for the owner's look. Towns and cities that look like it, with all buildings, pavements and real parks (SPEC.md 1.6), were added on request and wait for the owner's look, and so do fronts of city houses that suit the country, and 70 landmarks at their real places (same place). Real streets, starting with the Mur de Huy, go in three steps (same place): 1, a narrow street with pavements, is built and waits for the owner's look. All routes get roads, houses and parks as real as the maps allow, in three steps too: 1, road widths, all houses and pavements, 2, parks, sports fields, squares and measured widths, and 3, houses with real floors, closed rows and regional styles, are built and wait for the owner's look; the measured widths are still being collected. Fast bends off the saddle, recordings of real bells, and a map of the route during the ride (SPEC.md 1.8) were added on request, and wait for the owner's look and ear. The steps are in SPEC.md section 4. Do not start a next step until the owner says so. Milestone 1 step 10 (a 20 minute ride and its log) is postponed, not dropped. Update this line when a new step starts.

## Working rules

These are the rules from SPEC.md, which wins if the two differ.

**Small steps**

- Build one numbered step at a time (SPEC.md 3.0). Each ends with something the owner can see working.
- At the end of a step: run the tests, commit, push, then **stop**. Say what was built, the exact command to run, and what the owner should see. Wait for the owner's go-ahead.
- If a step fails on the real trainer, fix it before adding anything new.
- Write the simplest code that passes the step. No features, options, abstractions or libraries for later steps. SPEC.md section 1 is the destination, not a list of things to build now.
- If the spec seems to require something too complex for the current step, say so and suggest something simpler.
- Function before beauty: simplest visuals and plain UI until Milestone 9.

**Tools on the computer**

- Before using a tool, check whether it is already installed and recent enough. Use what is there.
- If a tool is missing, say what it is and why it is needed, then install it once the owner agrees. Use Homebrew, which is already installed.
- Project libraries (through npm) may be installed without asking. Keep them few, and explain each in one line.
- Never remove or upgrade the owner's existing tools without asking.

**Terminal**

- Everything is installed, started, tested and stopped with terminal commands. No editor or other app is needed.
- Steps 1 to 3 run entirely in the terminal. From step 4, a terminal command starts a plain local page in Chrome.
- Keep the commands few, and list them in the README: `npm test`, `npm run sim` (from step 3), `npm run dev` (from step 4).

**GitHub**

- Use the GitHub connection already set up on the computer (`gh`). Check that it works first; never ask for a password or token in chat.
- The repository is `watt-fee`. The owner made it **public** in December 2026, so that friends can test. Every push to `main` puts the game online at https://supercolliderbe.github.io/watt-fee/ if the tests pass (`.github/workflows/publish.yml`), so push only what works.
- Anybody can open a pull request, but `main` is protected: only the owner can approve one (`.github/CODEOWNERS` and the rule "Owner approves everything"). The owner can still push directly. Never merge a pull request without the owner's yes.
- Make small commits with clear messages, push after every working step, and tag it, for example `step-3`.
- Never commit secrets, trainer unit or serial numbers, or personal ride data.

## Code rules

- The display name `Watt Fee?` lives in one constant in the code. Never use it in file formats, stored data keys or message formats; use `watt-fee` for package and folder names.
- Start each source file with `// SPDX-License-Identifier: AGPL-3.0-or-later`.
- Follow the folders and dependency rules in SPEC.md section 2 (Architecture). Create a folder only when a step needs it.
- If a change needs edits far outside the expected folders, stop and tell the owner first.
- Never access the trainer's firmware update service or proprietary services, and never read its serial number (SPEC.md 3.2a).
