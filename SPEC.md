# Watt Fee? - specification

Status: draft 19.

**Working name: Watt Fee?** An original, free indoor cycling game. The name may change, so:

- Display name `Watt Fee?`; repository, package and folder name `watt-fee`.
- Keep the display name in one constant in the code, and never use it in file formats, stored data keys or message formats.

## How to use this file

- Build one milestone at a time, in order, following the working rules below. Do not start the next until the current acceptance checks pass. The only exception is the KICKR check, which may follow later.
- Split each later milestone into similar small steps, agreed with the owner, before starting it.
- Milestone 1 is specified in full. Later milestones are outlines and will be detailed before work starts.
- Items marked **OPEN** need an answer from the owner. Items marked **ASSUMED** are defaults the owner has not confirmed.
- **Function before beauty.** Until Milestone 9, choose the simplest visuals that let a feature be used and tested:
  - Low-polygon blocks, cones and boxes in flat colours, or very basic textures. A tree can be a cone on a cylinder; the rider can be a few boxes.
  - One light and a plain sky. No detailed models, realistic materials, visual effects or complex animation.
  - Plain, readable UI. No custom styling.
  - Do not spend time polishing visuals or add art libraries unless the owner asks.
  - Still required: a smooth frame rate, readable ride data, and hills that are clearly visible as hills.
- Keep rendering separate from physics, trainer control and route data, so better art can replace the blocks later without changing how anything works.

## Working rules

**Small steps**

- Build one numbered step at a time (3.0). Each ends with something the owner can see working.
- At the end of a step: run the tests, commit, push, then **stop**. Say what was built, the exact command to run, and what the owner should see. Wait for the owner's go-ahead.
- If a step fails on the real trainer, fix it before adding anything new.
- Write the simplest code that passes the step. No features, options, abstractions or libraries for later steps. Section 1 describes the destination; it is not a list of things to build now.
- If this spec seems to require something too complex for the current step, say so and suggest something simpler.

**Tools on the computer**

- Before using a tool, check whether it is already installed and recent enough. Use what is there.
- If a tool is missing, say what it is and why it is needed, then install it once the owner agrees. Use the computer's existing package manager if it has one.
- Project libraries (through npm) may be installed without asking. Keep them few, and explain each in one line.
- Never remove or upgrade the owner's existing tools without asking.

**Terminal**

- Everything is installed, started, tested and stopped with terminal commands. No editor or other app is needed.
- Steps 1 to 3 run entirely in the terminal. From step 4, a terminal command starts a plain local page in Chrome, because the browser provides the Bluetooth connection.
- Keep the commands few, and list them in the README: `npm test`, `npm run sim`, `npm run dev`.

**GitHub**

- Use the GitHub connection already set up on the computer. Check that it works first; never ask for a password or token in chat.
- Create a **private** repository called `watt-fee`. If that name is already used in the account, ask. Ask the owner before making it public or turning on GitHub Pages. (The owner said yes to both in December 2026, to test with friends.)
- Make small commits with clear messages, push after every working step, and tag it, for example `step-3`.
- Never commit secrets, trainer unit or serial numbers, or personal ride data.

**First action:** create a short `CLAUDE.md` containing these working rules and a pointer to this spec, so they apply in every session. Keep the current step in it.

## 1. End goal

An indoor cycling game: ride a real smart trainer through a 3D world, where the rider's power moves the avatar and the terrain changes the trainer's resistance.

This is an original game. Its name, world, routes, characters, art, interface and music must be its own, not copied from any existing product.

### What it should become

- Free for anyone to use, with no paid tier.
- Community driven: people contribute to the code, routes and training plans.
- Riders upload rides they have done. The app turns them into virtual routes that they and others can ride.
- Riders create, share and use training plans.
- A workout can be ridden on any route. The active mode decides what controls the trainer (see 1.2).
- Heart rate, power and cadence are shown live and recorded.
- Graphics and features eventually reach the standard of the leading commercial apps, using original art.
- No email address or conventional account. Riders control their own data (see 1.1).

### 1.1 Identity and data

Principle: everything works locally first. The server only holds what a rider chooses to publish.

- **No sign-up to ride.** Rides, workouts, settings and heart rate stay on the device.
- **Publishing uses an anonymous profile.** The app creates a key pair on the device. The public key is the identity. A username can be reserved for it (1.11). No email, phone number or real name is requested.
- **Recovery.** The rider can save a recovery file or code and use it to move to another device. If it is lost, nobody can restore the profile. Say this clearly in the UI.
- **Control.** Riders can export everything in open formats (FIT, GPX, JSON), and delete published items or their whole profile.
- **Honest limits.** A server still sees IP addresses, and copies others have downloaded cannot be recalled. Keep server logs short-lived and tell riders both facts.

Before a ride is published as a route:

- Keep only the road's shape and elevation (see 1.6 for coordinates). Remove heart rate, power, cadence, timestamps and device identifiers.
- Keep the whole route, including its start and finish. The owner decided this: the point is to ride real routes. Before publishing, tell the rider that the start and finish are included.
- Show the rider exactly what will be public and require confirmation.

Publishing needs reporting, removal, rate limits and a moderator role from its first release. Uploaders confirm they have the right to share a plan or route, since plans from paid services usually may not be republished.

Location and heart rate are sensitive personal data. Get GDPR advice before opening the server to the public.

### 1.2 What controls the trainer

| Mode | Trainer load follows | Route is |
|---|---|---|
| Free ride | Route gradient | The challenge |
| Workout | Target power from the plan | Scenery; speed still follows the physics |
| Route workout | Route gradient, with target power shown as guidance | Part of the session |

### 1.3 Files

- Import rides: GPX first, as the most widely exported format, then FIT and TCX; ZWO for workouts, if the format proves practical to support.
- Own route and plan formats: versioned, documented JSON.
- On import, read only position and elevation into the route. Fitness data, timestamps and device details are dropped on the device, before anything is saved as a route or published.
- If a file has no elevation, say so and offer a flat route. Do not invent hills. An elevation lookup service can come later.
- Elevation from GPS is noisy. Smooth it, resample by distance and limit extreme gradients before sending any to a trainer.
- Treat every uploaded file as untrusted: limit its size, validate it, and never execute its contents.

### 1.4 Licence

**Decided: GNU AGPL, version 3 or later (`AGPL-3.0-or-later`).**

- Anyone may use, change and share the code, including commercially. Distributed versions must stay under the AGPL with source available, and so must modified versions offered to users over a network.
- Add the full, unmodified licence text as `LICENSE`, and an SPDX identifier at the top of each source file.
- Show a "Source code" link in the app, pointing to the source of the running version.
- The licence does not protect the project's name and logo by itself. Add a `TRADEMARKS.md` saying modified versions need a different name, and consider registering the name.
- Contributions (ASSUMED): accepted under the same licence, with a Developer Certificate of Origin sign-off on each commit. Contributors keep their copyright, so changing the licence later would need their agreement.
- Original art and sound (ASSUMED): CC BY-SA 4.0, listed separately from the code.
- Use only libraries and assets whose licences are compatible. Record each asset's source and licence.
- **OPEN, before Milestone 6:** the licence riders give to routes and plans they publish.

### 1.5 Strava

Optional and off by default. The app must work fully without it. Rules below were checked in December 2026; check them again before building.

**Stage A, Milestone 4: file export.** Save a ride as a FIT file that the rider uploads on Strava's website. It needs no API access, server or approval, and it remains the fallback if direct upload is unavailable.

**Stage B, Milestone 6: direct upload.**

Rider experience:

- Connect and Disconnect buttons in settings.
- After each ride: upload, or keep private. "Always upload" is a separate setting, off by default.
- Before the first upload, show what is sent: route, time, power, cadence and heart rate. Heart rate can be left out.
- Show uploading, done (with a link to the activity) or failed (with retry and file export).

Technical:

- Use OAuth with the `activity:write` scope only. Strava's scope also permits editing activities; the app must never do so. Do not request permission to read activities.
- Token exchange and refresh need the app's client secret. It must never be in the public code, browser bundle or desktop app.
- Run a small relay that adds the secret for token exchange, refresh and revocation. It keeps no tokens, ride data or rider records. Tokens stay on the rider's device.
- If the browser cannot call Strava's upload endpoint directly because of cross-origin rules (**to be tested**), the relay forwards the file without storing it.
- Upload with `POST /uploads`, `data_type=fit`, `sport_type=VirtualRide` and a unique `external_id` per ride, so retries do not create duplicates.
- Processing is asynchronous. Poll at most once per second until there is an activity ID or an error. Treat a duplicate error as already uploaded.
- Access tokens last six hours. Each refresh can replace the refresh token, so save the new one immediately.
- Disconnect revokes access at Strava and deletes the local tokens.
- Keep the API base URL in configuration; a change is reported for 2027.
- Never publish a ride to the community library because it was sent to Strava, or the reverse. These are separate choices.

Access limits:

- The project owner needs a paid Strava subscription to run the API app. Riders do not need one for this reason.
- A new API app serves one athlete and can be raised to 10 without review. More needs Strava's approval, which is not guaranteed.
- Apply for review once uploads work reliably, and before announcing the feature.
- Forks must register their own API app. Document how.

### 1.6 Building the world from a ride

Every imported ride becomes a rideable 3D world automatically. The design is original: the ride sets the road's shape and height, and the app invents the landscape around it.

**Changed by the owner in December 2026:** where free map data exists, the world should resemble the real place. See "The real world" below. The rest of this section still describes what is made up.

**Principle: the road is the truth.** A ride file only describes the line that was ridden, not what lay beside it. The road follows the recorded path and smoothed elevation. The surroundings are plausible, not a reconstruction, and the UI should say so.

**Steps:**

1. Convert coordinates to local metres, resample evenly by distance, and smooth position and elevation.
2. If the ride is a loop, spread any start and finish height difference along the route so it closes.
3. Split it into sections: flat, rolling, climb, descent and summit, using gradient, length and total height gained.
4. Shape the land to meet the road exactly, then blend outwards according to the section.
5. Add scenery with simple reusable models, keeping the road and camera view clear.

**First rules (ASSUMED, tune by eye):**

| Section | Landscape |
|---|---|
| Flat | Open plain, fields, scattered trees |
| Rolling | Low hills on both sides |
| Long or steep climb | Mountainside: ground rises on one side and falls away on the other, with a peak above |
| Summit | Open view, lower land around |
| Descent | Same mountain, seen from the other side |

A short, steep ramp is a hill, not a mountain: consider total height gained as well as gradient.

**Cases to handle:**

- Out-and-back rides and repeated laps share one road
- Hairpins close together at different heights
- A route crossing itself at different heights becomes a bridge
- GPS gaps and sudden jumps are repaired, or the file is rejected with a clear reason
- Bridges and tunnels in the real ride can appear as false spikes or dips

**Repeatable:** the same route, settings, seed and generator version always produce the same world, so riders sharing a route see the same thing. Publish the route and settings, not the generated world. Store the generator version with each route.

**Performance:** generate in sections around the rider, in a background worker, and discard what is behind. A 100 km ride must not need the whole world in memory.

**Later: setting chosen by the uploader.** Optional region, terrain and season, such as "North America, mountains, autumn". These select ground colours, plants, rocks, buildings, light and weather. They change appearance only, never the road or gradient. Keep them in the route format from the start, with a neutral default:

```ts
interface RouteSetting {
  region?: string;    // from a fixed list
  terrain?: "plains" | "hills" | "mountains" | "coast" | "forest" | "desert" | "urban";
  season?: "spring" | "summer" | "autumn" | "winter";
}
```

The uploader picks the season, because timestamps are removed. Do not guess the region without asking.

**The real world, in steps.** The owner checks each one on an own route before the next starts:

1. Real hills and mountains, up to 40 km away. Built, with Terrain Tiles (zoom 12 near the road, 10 further away), loaded before the ride and kept in the browser. The map is moved up or down to fit the recorded heights, and the land is adjusted to meet the road. Walls hold up a road above a lower one. Without internet, or without heights in the file, the land is made up. Snow and tree lines follow from the latitude.
2. Real woods, fields, bare rock, snow and water. Built, with ESA WorldCover (10 m, seen by satellites in 2021): zoom 13 near the road, 10 further away. ESA's own server cannot be read from a browser, so the pictures come from Microsoft's Planetary Computer: free and without a key, but without a promise that it always works. It can also be slow: 10 to 25 seconds for a place that nobody asked for lately. So the pictures for all routes that come with the game are in the game itself (`public/covers`, 39 MB, filled by `tools/get-maps.ts`, and a test checks that none is missing); only routes that riders add still ask Microsoft. Without it, only the hills are real, as in step 1. The kind of tree is still made up, and villages are only a colour on the ground, with buildings from step 3. Water on a slope is a satellite's mistake, and is drawn as rock.
3. Buildings and villages. Built, with OpenStreetMap, from OpenFreeMap: free and without a key, but without a promise that it always works. Without it, there are a few made-up farms, as before. The place, outline and height of a building are real (many heights are only a guess of the map). Its colours, windows, walls (plaster, brick, wood or stone) and roof are made up, in a way that suits the country. Churches get a tower. Of the buildings within 600 m of the road about 55 % are shown (the owner found all of them too crowded): where they stand close together some are left out, and lonely farms and churches stay. None stands in an arch, a sign, a side road or a river. Our road is wider than many real streets, so buildings move up to 5 m away from it, and the few that would still be on it are left out. **Towns and cities** were added on request in January 2027 (`src/world/town.ts`), because Barcelona looked like a meadow with a few houses. They follow from the real buildings: all their floors together, for each square metre of land within 125 m. From 0.5 it is a town: the ground is paved, the road has a pavement with a kerb and no white lines at its edges, there are no fences or high grass, lawns and woods stand only where the map has a park or a satellite sees green at the edge, and some streets have trees in rows (made up). From 0.85 it is a city, where all buildings near the road are shown. Towns and villages keep the 55 %. **Fronts of city houses** (`src/render/city-fronts.ts`) suit the country: shops at the street, iron balconies in Spain, long balconies and a zinc attic in Paris, tall windows in the Netherlands, colours in Portugal, and glass for towers of more than 45 m. **Landmarks** were added on request in January 2027 too (`src/world/landmarks.ts`, with a model of each in `src/render/landmarks.ts`): 70 famous buildings at their real place and size, such as the Sagrada Família, the Eiffel Tower, Cologne cathedral, twelve castles along the Rhine and the bridge of Lisbon. They are drawn by us from simple shapes, without names or emblems. No other building, tree or snack stands in them. Small ones move a little if our wide road would touch them, and a test checks every landmark against every route.
   - **Roads, houses and parks as real as the maps allow**, on all routes, also imported ones. In steps: 1, built, waits for the owner's look: a road is as wide as its kind on the map usually is (`src/core/route/width.ts`; from 2.8 m for a path to 10 m), which changes along the way; only wide roads have lines; all real buildings within 180 m of the road are shown (this replaces "about 55 %"), and where they stand close together there is a pavement. The edges of a road are never quite straight. 2, built, waits for the owner's look: parks, gardens, school grounds, sports fields and squares lie at their real places, outside towns too (`src/core/route/green.ts`). The trees in a park stand where a satellite sees them. The map does not tell which sport a field is for, but its size does: football with goals, tennis, or a court (`src/world/pitches.ts`). `tools/get-widths.ts` asks OpenStreetMap for measured widths and numbers of lanes along the routes that come with the game, and keeps them in the route as `widths`, 0 where nobody measured; there, and on imported routes, the kind of road decides. Run it again after a route was made again. 3, built, waits for the owner's look: houses (`src/world/houses.ts`). The map has no height for 94 to 100 % of the houses on most routes, and the game drew those with one floor. Now the number of floors follows from the map where it is known, and otherwise from the size of a house, whether it stands in a row, and what is usual in the region. Houses that share a wall form closed rows, with the roof along the street. Parts of countries have houses of their own: the Meuse valley (brick with bands of pale stone, so also Huy), Brittany, Normandy, Alsace, the south-west of France, the Basque Country, the Pyrenees, the north of Germany, the Netherlands, Ireland, Denmark, Iceland, Andalusia and Portugal.
   - **Old, narrow streets.** A route can say how wide its real street is (`streetM`, in `tools/famous-roads.ts`). Then the road has that width, no lines, and where houses stand beside it a pavement of small stones with a kerb, up to their walls; all real houses near it are shown. It gets wider on the way to its roundabouts, and its edges are never quite straight. On every road, a house is drawn as a rectangle, so a piece is cut off where that would reach the road. The Mur de Huy is the example, in three steps: 1, the street, is built and waits for the owner's look; 2, the houses (rows of two or three floors, brick with bands of pale stone, real heights); 3, garden walls with gates, and parked cars, is built and waits for the owner's look (`src/world/gardens.ts`): only where a real house stands behind them, and never on the road. After that, other old streets. Sources: PICC (edges of roads, outlines of buildings) and the height models MNS and MNT of 2021-2022 of the Service public de Wallonie, all CC BY 4.0; free photos on Wikimedia Commons and Panoramax show what it looks like. Pictures of Google may not be used.
4. Bridges, tunnels, rivers and side roads. Built, from the same map files as the buildings. Where the map says that our road is a bridge or a tunnel, the land goes down below it or up over it; how deep and how high is made up where the map of heights does not show it. Tunnels shorter than 20 m and bridges shorter than 10 m are left out, and other short tunnels are drawn 50 m long. Side roads and rivers lie on the land, with a usual width for their kind, up to 600 m from the road, with grass over their edges. Those that end nowhere are left out if they are short, and fade into the grass if they are long. Other bridges that would be in the way of the rider become a crossing, because the map does not tell how high they are. Railways are not there yet. Streams know how steep they are (`src/world/fall.ts`): calm water mirrors the sky, and steep water is white, runs down in streaks between dry stones, and has ragged banks (`src/render/river.ts`).

Every source is credited in the app, under Credits, in the words that it asks for.

**Routes in the game:** only the famous roads and the rider's own rides. A new rider starts on Chapman's Peak Drive. The made-up loop of the first steps (Kettle Hill) is only used in tests now.

**Privacy:** a route keeps its real location, because the real world is built from it. The import screen says so, and says that the map services (Amazon, Microsoft and OpenFreeMap) can see roughly where the route is. Before publishing, tell the rider that the real location becomes public.

**The browser refuses all others:** the finished game tells the browser to load code only from the game itself, and to ask only the game and the map services for anything (a Content Security Policy, in `vite.config.ts`). A new service must be added in `src/adapters/terrain/services.ts`, or its answers are refused. Maps are kept only where the game can delete them, not in the browser's own cache. Readers of training files go through a file once, so that a damaged one cannot freeze the game (`tests/hostile-files.test.ts`).

**Acceptance checks for the basic version:**

- [ ] A flat ride, a rolling ride and a mountain ride produce visibly different worlds
- [ ] The road's height matches the smoothed route within 0.5 m, and land never covers it
- [ ] The trainer gradient matches the visible road
- [ ] The same input generates the same world twice
- [ ] Hairpins, a self-crossing and an out-and-back ride display without broken ground
- [ ] An imported file containing heart rate and power produces a route file containing neither

### 1.7 Rider profile

Stored on the rider's device and in their data folder. Everything is optional except the two weights and a name or nickname. Ask for those once, on the first visit, and remember them.

| Field | Used for | If missing |
|---|---|---|
| Username | Shown on screen and to others in group rides. Local only until reserved (1.11) | Nothing shown; "Rider" in group rides |
| Weight | Speed on climbs, watts per kg | Ask before the first ride |
| Bike weight | Total mass | Ask, with 8 kg filled in |
| Height | Better air resistance estimate | Standard value |
| FTP | Workout targets and power zones | Offer a test, a manual entry, or fixed-watt workouts |
| Maximum heart rate | Heart rate zones | Show heart rate without zones |
| Units | Display only | Metric |

- **Do not ask for age or date of birth.** Its main use would be estimating maximum heart rate, which is unreliable for individuals. Let riders enter the maximum directly.
- Do not ask for sex; nothing here needs it.
- Keep dated history for weight and FTP, so past rides keep the values that applied then.
- Include a guided FTP test, with a warning that it is a maximal effort and a clear way to stop.
- Weight, FTP and heart rate are never published without a separate choice.

### 1.8 Ride screen

An original layout, readable from about 2 metres while pedalling hard.

**Always visible:** power (3 second average) as the main number, heart rate, cadence, speed, elapsed time, distance ridden, height gained (asked for by the owner), current gradient.

**Route:** a small elevation profile with a distance scale and the rider's position, and the distance to the top while on a climb. A map of the route, as the owner asked for, is at the top right (`src/ui/ride-map.ts`): north up, with the ridden part in yellow and the rider as an arrow. Below it is the real land (`src/ui/map-land.ts`): woods, fields, towns, water and hills with light and shade, and rivers and side roads, painted in small slices from what the game already loaded for the ride, so nothing extra is downloaded. Where the land is not known, the map stays plain. Flags show the start and the chequered finish (on a loop only that one), and numbers the kilometres: round ones for the whole route, every half kilometre from close by. A click changes between the whole route and the 1.2 km around the rider. Panels over the ride are light and see-through, without raised edges, and the letters are round (Nunito, in the game itself): the owner wants it subtle and not too serious. Sheets with text to read are less see-through. Lap, distance left and height left appear while paused, to keep the screen calm (the owner's choice).

**During a workout:** current step, target against actual power, time left in the step, the next step, a bar showing progress through the whole plan, and controls to pause, skip, or raise and lower intensity.

**In a group:** nearby riders with name, gap and, if they share it, watts per kg.

Rules:

- Show a dash for missing data, never a stale number or zero.
- Do not rely on colour alone for zones or targets.
- Riders can hide panels. Few large numbers are better than many small ones.
- Pause and Release are always reachable. Keep the screen awake during a ride.
- Panels read ride state only, so new ones can be added without changing the engine.

**After the ride:** summary with averages, maximums, time in zones, height gained and personal bests, then save, export or upload.

### 1.9 Progress and social features

- **Local, from Milestone 4:** ride history, best power for 5 seconds and 1, 5 and 20 minutes, weekly totals, and personal bests on routes and climbs. Built, except for climbs (`src/core/ride/history.ts`, under My rides): it reads the FIT file of every ride that is kept, so older rides count too, and nothing more is stored. Test rides and estimated power do not count. The page of a ride tells what was better than ever before.
- **Local, later:** training load over time, and timed sections raced against your own ghost.
- **Needs the server, later:** likes and ratings on routes, route leaderboards, group events and challenges.
- **Not planned:** a social feed, followers or direct messages. Strava already does this, and each adds moderation work.
- Use generic names for calculated metrics; some familiar training terms are trademarks.

### 1.10 Group rides: known difficulties

| Difficulty | Approach |
|---|---|
| Network delay makes riders jump | Send small updates a few times a second, and smooth and predict movement between them |
| Drafting depends on positions that are slightly out of date | Use generous, gradual drafting zones, calculated by each rider's own app |
| Who decides a rider's speed? | Each app calculates its own and the server checks it is plausible. Good enough for social rides, not for serious racing |
| False weight or power | Accepted by the owner. No anti-cheat; label results as unverified |
| Different strengths split the group | Optional "keep together" mode that evens out speed without changing real power data |
| Trainer difficulty differs between riders | It changes feel, not speed. Show it in any race |
| Riders have different worlds or app versions | Fix the route, generator and message versions when a ride is created; ask riders to update before joining |
| Dropouts and late arrivals | Keep a rider's place briefly, then allow rejoining near the group |
| Hidden browser tabs are slowed down | Use elapsed time, and keep device and network work in a background worker where possible |
| Few riders online at first | Invite links and scheduled rides first, with bots and ghosts to fill the road. No empty open world |
| Names can be copied or abusive | Usernames are reserved (1.11). Add report, block and removal |
| Banned riders can make a new anonymous profile | Accepted by the owner. Hosts can still remove riders from a ride |
| Chat needs constant moderation | Start with a fixed set of reactions, no free text or voice |
| Children may join public features | Age confirmation (1.11), checked by a lawyer before launch |
| Live servers cost money continuously | Limit group size, close empty rides, and allow others to host their own server |

**Shared by default in a group ride:** display name, position and speed. Watts per kg and heart rate are off until the rider turns them on. Weight is never sent; tell riders that power and speed on a climb can allow it to be estimated.

**Order:** private invite rides, then scheduled public rides, then casual races with unverified results.

### 1.11 Usernames and age confirmation

Both apply only to online features, from Milestone 6. Local riding needs neither.

**Reserving a username**

- Names are unique. The server links each one to the rider's public profile key, so only the device holding the private key can use or change it. No email or password is involved.
- Riders can change their name. The old one is held for 30 days (ASSUMED), so nobody can take it at once and pose as them.
- A name is released after 12 months without going online (ASSUMED). The app shows this rule when the name is reserved. The server stores only the month last seen.
- Deleting the profile releases the name after the same 30 days.
- A rider who loses both device and recovery file cannot reclaim the name; it is released when the 12 months pass.
- Ignore capitals, and block lookalike characters, when checking whether a name is taken. Keep a list of blocked names, and limit how often names can be reserved.
- Rides, routes and plans refer to the profile key, never the name, so a change or release does not break or reassign them.

**Age confirmation**

- Before using online features, the rider ticks "I am 16 or older". The box is never ticked in advance.
- Store the confirmation, its date and the wording version against the profile key. **Do not store the IP address with it:** it does not show who ticked the box or their age, it is often shared or changes, and it is personal data that would undermine the project's privacy promise.
- Without confirmation, local riding still works in full.
- A tick box is self-declaration, not proof. Have a lawyer confirm it is sufficient before online features launch.

## 2. Technical choices (ASSUMED)

| Area | Choice | Reason |
|---|---|---|
| Platform | Browser first (desktop Chrome or Edge), then the same code packaged as a desktop app | Nothing to install for testers; Web Bluetooth is not available in Safari or on iOS |
| Desktop packaging | Electron, after Milestone 3 | It includes Chromium, so the Bluetooth code can be reused |
| Local storage | A folder the rider owns, with IndexedDB as the working copy | Data survives cleared browsers and can be moved |
| Language | TypeScript, strict mode | Catches errors in binary parsing |
| Build | Vite | Local dev server; localhost counts as a secure context |
| Tests | Vitest | Protocol and physics can be tested without hardware |
| 3D | Three.js, from Milestone 3 | Not needed earlier |
| Backend | None until multiplayer | Keeps the proof of concept simple |

### Hosting (ASSUMED)

**The proof of concept has no running costs.** Milestones 1 to 5 need no server if the GitHub repository is public. Costs begin only if the owner decides to go on to Milestone 6.

The app is a set of static files. A web host only delivers them; the game, Bluetooth, physics, world building and ride storage all run on the rider's computer.

| Stage | Where it runs | Server needed |
|---|---|---|
| Development | The developer's computer, at `localhost` | No |
| Milestones 1 to 4 | Static hosting, starting with GitHub Pages, deployed from GitHub after tests pass | No |
| Milestone 5 | Installed on the rider's computer; downloads from GitHub Releases | No |
| Milestone 6 | Static hosting, plus a small server and database for shared routes and plans, and the Strava relay | Yes, preferably in the EU |
| Milestone 8 | The same, plus a live server for group rides | Yes |

- Serve over HTTPS, which Web Bluetooth requires outside `localhost`.
- Use a custom domain before inviting riders. Browser storage belongs to the web address. The data folder (below) lets riders move if it changes, but those who never chose a folder or made a backup would have to export from the old address, so keep that running for a while.
- After the first load, cache the app so that riding works offline. Built on the owner's request in December 2026: a service worker (`src/app/offline-worker.js`, made into `sw.js` by `vite.config.ts`) keeps the game, about 3 MB, and every route that was opened. The photographs for the most beautiful graphics (about 9 MB) are only kept when a ride has used them, or all at once with Save for offline; a ride that cannot get them has the simpler graphics of "normal". It takes pages from the internet first, so a new version is seen at once, and cleans up old files when no page uses them. It does not work with `npm run dev`. In the routes menu, **Save for offline** downloads the maps of a route, or of a whole collection (`src/adapters/terrain/saved-maps.ts`): 2 to 10 MB for most routes, up to about 35 for a long stage, and about 300 for the French Grand Tour. It can be stopped, and goes on from there. Deleting an own route deletes its maps, and all others that were not saved for offline. The desktop app has its maps inside, so there the button is only at own routes.
- If the community server is down, local riding, workouts and file import must still work.
- Keep the build independent of any one host, so it can be moved.

### Rider data folder

The rider's data lives in an ordinary folder that they choose and own. It is the main copy; browser storage is only a working copy.

```
watt-fee/
  data.json       Format version, settings and rider profile
  rides/          One FIT file per ride
  routes/         One file per route
  plans/          One file per training plan
```

- On first use, offer to choose a folder using the File System Access API (Chrome and Edge). Riding without one must still work, with a clear note that rides are only in this browser.
- The browser may ask for permission again on later visits. If access is missing, keep working from browser storage and show a "Reconnect folder" button.
- During a ride, save to browser storage every few seconds, so a crash loses little. Write the finished ride to the folder afterwards.
- Never delete a ride from browser storage until the folder copy is confirmed.
- **Moving:** on a new computer, browser or web address, the rider selects the same folder and everything is loaded from it.
- **One-file backup:** "Export everything" creates a single ZIP, and "Import" restores it. Importing merges and never overwrites silently.
- The desktop app uses the same folder and format.
- One file per item means a synced folder (cloud drive or NAS) works with few conflicts. Do not edit the same data on two computers at once.
- Include a format version and upgrade older folders safely, keeping a backup.
- **Keep secrets out.** Strava tokens never go in the folder or ZIP; the rider reconnects Strava after moving. The anonymous profile key has its own recovery file (1.1), because anyone holding it can act as that rider.
- The folder is not encrypted and contains heart rate and location data. Tell riders this before they share or sync it.

**Built in December 2026, on the owner's request:** "Profiles" in the menu saves everything in one JSON file (`watt-fee-data-<name>-<date>.json`, format `watt-fee-backup`): what `data.json` will have, and the rider's own routes. It can be loaded in any browser, also on the welcome page.

**More riders in one browser** (owner's decision): each has their own profile, settings, training programs and routes, in a separate place in the browser's storage. Loading a file adds a rider and never changes another one. Only if the same rider is already there (known by a random `riderId` in the file) can they choose to update that rider instead. With more than one rider the game asks who is riding when it is opened, and not when a route is chosen. A rider can be removed there. A name or nickname is required, to tell riders and their files apart. There are no passwords: this keeps data apart, not secret.

Rides are in it too, with their FIT file as text (base64): about 0.15 MB for each hour, so a ZIP is not needed. The first files had no rides, and must still be read.

**The shared folder, built in December 2026 on the owner's request** (`src/adapters/storage/folder-sync.ts`). The desktop app always uses `watt-fee` in the rider's Documents. In Chrome and Edge the rider can choose the same folder under Profiles. It differs from the plan above:

```
watt-fee/
  watt-fee.json          Format and version of the folder
  README.txt
  riders/<riderId>/
    data.json            Profile, settings and training programs
    routes/<id>.json
    rides/<date>-<id>.fit, and .json with the facts of the ride
  safety-copies/         Profiles, programs and routes from before the first time
```

- Each app or browser keeps a complete copy of its own and combines it with the folder: when it opens, after a change, when the window gets the focus, and every 30 seconds for the ride that is going on. So riding never needs the folder.
- `changed` in the data has the time of the last change of each setting: the newest counts, and the folder if nobody knows. Routes, programs and rides are added together. `removed` remembers what was deleted. Of two copies of a ride, the longer one stays.
- A rider who is removed goes from all places, but their files stay in the folder. Two riders with the same name can be made one, at "Who is riding?".
- A browser can ask for permission again. After that click everything is shared first, and then the page is loaded again.
- Safari and Firefox cannot use a folder. For them there is the profile file, which has the rides too.


### Architecture

Goal: add or replace a feature by changing one part, not the whole app. Build the boundaries now and the features later.

```
src/
  core/         Ride engine and shared types. No browser, Bluetooth or 3D code
    physics/    Power and gradient to speed
    ride/       Ride state, modes, recording
    route/      Route model, smoothing, section detection
    workout/    Plans and targets
  protocol/     Bytes in, typed values out, and the reverse
  adapters/     Everything that touches the outside world
    devices/    Web Bluetooth trainer and sensors, simulated trainer
    storage/    Browser storage, rider folder
    sound/      What the rider hears
    files/      GPX, FIT, TCX, plan formats
    services/   Strava, community library (later)
  world/        Generator: route in, plain world description out
  render/       Draws the world and riders with Three.js
  ui/           Screens and controls
  app/          The only place where the parts are connected
tests/
```

**Dependency rules** (follow them from the start; add one simple automatic check in Milestone 2, when there is enough code for it to matter):

- `core/` and `protocol/` import nothing from the other folders. They must run in tests without a browser.
- `world/` may import only from `core/`, and must not use Three.js.
- `adapters/` implement interfaces defined in `core/`. They never import `ui/` or `render/`.
- `render/` and `ui/` read ride state and send commands. They contain no ride rules.
- UI and game code use the `Trainer` interface, never Bluetooth directly. The simulated trainer implements the same interface.

**Decisions to get right from the start, because they are expensive to change:**

| Decision | Keeps possible |
|---|---|
| Ride state holds a list of riders, even when there is one | Bots, ghosts, group rides |
| Position is a road segment, distance along it and sideways offset, not a single distance | Junctions, route choice, overtaking |
| The ride engine advances in fixed time steps, separate from the frame rate | Fair results, replays, multiplayer |
| The engine takes inputs and emits events, such as "ride started" or "segment entered" | New features listen without changing the engine |
| Ride modes share one interface that returns the trainer target | New modes, games and races |
| The generator outputs a plain description, and the renderer draws it | Better graphics, or a different 3D engine |
| Every saved file has a format version and an upgrade path, and unknown fields are kept | Changing formats without losing data |
| Rides, routes and plans have globally unique IDs | Sharing and syncing without clashes |
| Metric units internally, converted only for display | Miles, and other local formats |
| UI text lives in one place | Translation |

**Expected changes, and where each belongs:**

| Change | Should only touch |
|---|---|
| New trainer protocol or sensor | `adapters/devices/`, `protocol/` |
| New upload service | `adapters/services/` |
| New ride file format | `adapters/files/` |
| New ride mode | `core/ride/` and its screen |
| New landscape type | `world/`, `render/` |
| New art style or 3D engine | `render/` |
| Desktop app | `desktop/`, `app/`, `adapters/` |

If a change needs edits far outside its row, stop and tell the owner before continuing.

**The ride page** (`src/app/ride.ts`) was split in December 2026. It only connects these parts, and draws picture by picture:

| Part in `src/app/` | What it does |
|---|---|
| `devices.ts` | The trainer and the sensors: connecting, losing them, and what the rider does at a moment |
| `trainer-load.ts` | Decides what the trainer has to do: the hills, a program, or nothing. Safety depends on it, so it has its own tests |
| `training.ts` | The training programs and FTP tests, before and during a ride |
| `routes.ts`, `land.ts` | The routes, the one that is chosen, and its land |
| `before-ride.ts` | The page before the ride |
| `ride-keeper.ts` | Records the ride, and keeps it while it goes on |
| `party.ts`, `graphics-level.ts` | Celebrations, and how much is drawn |

**Avoid over-building.** Add an interface only where this spec names one, or where a second implementation exists. No plugin system, no general-purpose engine and no unused options. Small, well-tested parts are easier to change than clever ones.

**Protecting later changes:**

- Core logic is tested without hardware. Recorded trainer logs are replayed as tests.
- Sample files of every released format stay in the tests, so old data always opens.
- Record each significant decision in `docs/decisions/`: what was chosen, why, and what would cause a rethink.
- At the end of each milestone, review the boundaries and fix problems before starting the next.

**Build only what the milestone needs.** Milestone 1 needs `protocol/`, `adapters/devices/`, a small `ui/`, `app/`, and the types in `core/`. Do not create empty folders for the rest.

**Trainer interface:**

```ts
interface TrainerReading {
  timestamp: number;        // ms
  powerW?: number;
  cadenceRpm?: number;
  speedKmh?: number;        // trainer's own figure, for display only
  heartRateBpm?: number;
}

interface TrainerCapabilities {
  targetPower: boolean;
  resistance: boolean;
  simulation: boolean;
  powerRange?: { min: number; max: number; step: number };
  resistanceRange?: { min: number; max: number; step: number };
}

type ConnectionState =
  | "disconnected" | "connecting" | "connected" | "reconnecting";

interface Trainer {
  readonly name: string;
  readonly state: ConnectionState;
  readonly capabilities: TrainerCapabilities;
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  setTargetPower(watts: number): Promise<void>;
  setResistance(level: number): Promise<void>;
  setGradient(percent: number): Promise<void>;
  setRider?(riderKg: number, bikeKg: number): Promise<void>;
  release(): Promise<void>;  // return to an easy, safe load
  onReading(cb: (r: TrainerReading) => void): () => void;
  onStateChange(cb: (s: ConnectionState) => void): () => void;
}
```

## 3. Milestone 1: connect to and control the trainer

Goal: a single page that connects to Bluetooth devices, shows live data, and controls the trainer's load.

### 3.0 Build steps

| Step | Build | The owner checks |
|---|---|---|
| 1. Setup | Check tools, create the private repository, minimal TypeScript project with one test, README, licence, `CLAUDE.md` | `npm test` passes, and the project is on GitHub |
| 2. Tacx messages | Encode and decode FE-C messages, with tests | `npm test` shows the examples in 3.2a passing |
| 3. Simulated trainer | A terminal program that prints power and cadence, and accepts a gradient or target power | `npm run sim`: type a gradient and see the numbers respond |
| 4. Connect and read | Plain page: Connect button, live power and cadence, firmware version, raw log. **Sends no resistance commands** | Pedal the Neo 2T and see believable numbers |
| 5. Gradient | Gradient control and Release, with limits and the safety rules that apply | 1 %, then 2 %, feels harder; Release feels easy |
| 6. Target power and resistance | The other two modes, gradual changes, low-cadence release | 100 W, then 150 W, settles near the target; slowing down releases the load |
| 7. Reliability | Reconnecting, short data gaps, cadence source choice, log export | Turn the trainer off and on, and it recovers |
| 8. Heart rate | Standard Bluetooth heart rate strap | Heart rate appears beside power |
| 9. FTMS | FTMS messages with tests, then the same page using them | The friend's KICKR v5 connects and responds |
| 10. Full check | Fix what the earlier steps revealed; no new features | A 20 minute ride passes the list in 3.9 |

Steps 8 and 9 may swap or wait if the strap or the KICKR is not available. Waiting for the KICKR does not block Milestone 2.

**Status, 26 December 2026:** steps 1 to 9 are done, except that FTMS has never been used on a real trainer. Step 10 was postponed by the owner and can be done as part of Milestone 3, step 4.

**Not built, to decide later:** showing the trainer's own speed, simulated faults (3.8), "Show all Bluetooth devices" (3.2a), and letting the rider choose the protocol (3.1).

### 3.1 Devices

| Device | Service | Characteristic |
|---|---|---|
| Smart trainer (FTMS) | `0x1826` | See 3.2 |
| Heart rate strap, armband or watch | `0x180D` | `0x2A37` measurement, notify |
| Power meter, or trainer fallback | `0x1818` | `0x2A63` measurement, notify |
| Tacx FE-C over Bluetooth | `6E40FEC1-B5A3-F393-E0A9-E50E24DCCA9E` | See 3.2a |
| Speed and cadence sensor | `0x1816` | `0x2A5B` measurement, notify |

**First test trainer: Tacx Neo 2T, firmware 2.7.0** (shown as 2.70; Garmin's website wrongly showed 0.70, so log the version the trainer itself reports). The app must also work with any common trainer or sensor that uses a supported protocol, whatever its brand.

**Choosing a protocol.** Detect what the device offers after connecting. Never decide by brand or name alone.

1. FTMS, if present and it accepts control
2. Tacx FE-C over Bluetooth
3. Cycling power only: show data, and say clearly that control is unavailable

**Without a smart trainer.** The ride page has four connect buttons, in a menu behind **Connect sensors**: trainer or power meter, speed sensor, cadence sensor, and heart rate. Each is optional and they can be combined. A separate cadence sensor goes before the trainer's own cadence. Without anything that measures power, power is estimated from the wheel's speed, or from cadence alone, which cannot notice gears. The rider sets what 30 km/h or 90 rpm takes them, the ride screen then shows "W est.", and measured power always wins. Estimated power must stay recognisable in recordings, sharing and group rides.

Let the rider override the choice in the device screen, and remember it for that device.

**Support levels:**

| Level | Devices | When |
|---|---|---|
| Milestone 1 | FTMS trainers and bikes; Tacx FE-C over Bluetooth; standard heart rate, power, and speed and cadence sensors | Now |
| Later, if riders need it | Older trainers with a manufacturer's own protocol, such as early Wahoo models | One adapter each |
| Not supported in a browser | ANT+ only devices | Reconsider with the desktop app |

- The device picker must list every optional service in advance, or the browser blocks access to it.
- Not all trainers advertise their control service, so offer "Show all Bluetooth devices" when a trainer is not found.
- Allow separate sources: for example, power from pedals and control from the trainer. The rider chooses the source for each reading.
- Only one app can usually control a trainer. If control fails, suggest closing other cycling apps, including on phones.
- Keep a tested-devices list in the repository, with model, firmware, protocol and tester. Only call a model supported once someone has tested it.

### 3.2 FTMS characteristics

| UUID | Name | Use |
|---|---|---|
| `0x2ACC` | Fitness Machine Feature | Read: what the trainer supports |
| `0x2AD2` | Indoor Bike Data | Notify: live data |
| `0x2AD6` | Supported Resistance Level Range | Read, if present |
| `0x2AD8` | Supported Power Range | Read, if present |
| `0x2AD9` | Fitness Machine Control Point | Write and indicate: commands |
| `0x2ADA` | Fitness Machine Status | Notify: changes made on the trainer |

All multi-byte values are little-endian.

**Feature (`0x2ACC`)** is two uint32 values. In the second, bit 2 is resistance target, bit 3 is power target, and bit 13 is indoor bike simulation.

**Indoor Bike Data (`0x2AD2`)** starts with uint16 flags, followed by only the fields that are present, in this order:

| Flag bit | Field | Format |
|---|---|---|
| 0 (present when the bit is **0**) | Instantaneous speed | uint16, 0.01 km/h |
| 1 | Average speed | uint16, 0.01 km/h |
| 2 | Instantaneous cadence | uint16, 0.5 rpm |
| 3 | Average cadence | uint16, 0.5 rpm |
| 4 | Total distance | uint24, m |
| 5 | Resistance level | sint16 |
| 6 | Instantaneous power | sint16, W |
| 7 | Average power | sint16, W |
| 8 | Energy: total, per hour, per minute | uint16, uint16, uint8 |
| 9 | Heart rate | uint8, bpm |
| 10 | Metabolic equivalent | uint8, 0.1 |
| 11 | Elapsed time | uint16, s |
| 12 | Remaining time | uint16, s |

Data may be split across several notifications, so merge fields instead of clearing missing ones.

**Control Point (`0x2AD9`) commands:**

| Opcode | Command | Parameters |
|---|---|---|
| `0x00` | Request control | None |
| `0x01` | Reset | None |
| `0x04` | Set target resistance | Level, 0.1 steps. Trainers differ between uint8 and sint16: verify on the real unit |
| `0x05` | Set target power | sint16, W |
| `0x07` | Start or resume | None |
| `0x08` | Stop or pause | uint8: 1 stop, 2 pause |
| `0x11` | Set simulation parameters | Wind sint16 0.001 m/s; gradient sint16 0.01 %; rolling resistance uint8 0.0001; wind resistance uint8 0.01 kg/m |

Responses arrive as indications: `0x80`, the request opcode, then a result. Results: 1 success, 2 not supported, 3 invalid parameter, 4 failed, 5 control not permitted.

### 3.2a Tacx FE-C over Bluetooth

Many Neo 2T units offer this instead of FTMS, and newer firmware may offer both. It carries ANT+ FE-C messages over Bluetooth. Details below are from general knowledge: check them against the published "How-to FE-C over BLE" document and the real trainer. If code from an open source project is reused, follow its licence.

| Characteristic | Direction |
|---|---|
| `6E40FEC2-...` (same ending as the service) | Trainer to app, notify |
| `6E40FEC3-...` | App to trainer, write |

**Message:** `A4 09 4F 05`, then 8 data bytes, then a checksum (all previous bytes combined with XOR). The first data byte is the page number. Incoming messages may use a different message type byte.

| Page | Direction | Content |
|---|---|---|
| `0x10` | In | General data: speed, elapsed time, sometimes heart rate |
| `0x19` | In | Trainer data: cadence in byte 2; power is 12 bits, from byte 5 and the low half of byte 6 |
| `0x30` | Out | Resistance, byte 7, 0.5 % steps |
| `0x31` | Out | Target power, bytes 6 and 7, 0.25 W steps |
| `0x33` | Out | Gradient, bytes 5 and 6, 0.01 % steps, offset by +200 %; rolling resistance in byte 7, 0.00005 steps |
| `0x37` | Out | Rider and bike weight |

Bytes are numbered from 0, values are little-endian, and unused bytes are `FF`.

- 200 W target: `A4 09 4F 05 31 FF FF FF FF FF 20 03 0A`
- +5 % gradient, rolling resistance 0.004: `A4 09 4F 05 33 FF FF FF FF 14 50 50 C0`

There is no FTMS-style reply to each command. Use a write acknowledgement where available, and confirm the effect from measured power. Send rider weight (page `0x37`) after connecting, because the Neo uses it to simulate a flywheel.

**Neo 2T notes:** riders report slow or unstable target power control on some firmware, so test gradient control first and record the firmware version. Ignore the trainer's own speed, which is reported to be unreliable; the game calculates speed itself.

**Confirmed on the owner's trainer (scan, 26 December 2026):**

- Broadcast name starts with `Tacx Neo 2T`, followed by a unit number. Match the start only, and keep the number out of public files and logs.
- Broadcasts: Cycling Power (`0x1818`), Device Information (`0x180A`), Tacx FE-C (`6E40FEC1-...`) and `0xFC82`.
- **FTMS (`0x1826`) is absent**, both in the broadcast and after connecting. Tacx FE-C is the control method for this trainer.
- **Build and test Tacx FE-C first.** FTMS is still required for other trainers, but it cannot be tested on this one. Rely on automated tests, and mark FTMS as untested on real hardware until someone with an FTMS trainer confirms it.
- After connecting, these are available:

| Service | Characteristics | Use |
|---|---|---|
| `6E40FEC1-...` | `FEC2` notify; `FEC3` write, and write without response | Control and trainer data |
| `0x1818` Cycling Power | `2A63` notify; `2A65` and `2A5D` read; `2A64` notify; `2A66` write, indicate | Power, possibly cadence |
| `0x1816` Speed and Cadence | `2A5B` notify; `2A5C` and `2A5D` read; `2A55` write, indicate | Cadence |
| `0x180A` Device Information | `2A29`, `2A24`, `2A27`, `2A26`, `2A25` read | Maker, model, hardware, firmware. Do not read `2A25`, the serial number |
| `FE59` | - | Firmware update. Never access |
| `FC82`, `CF285001-...`, `FE03A000-...`, `FA1C030E-...` | - | Proprietary or unknown. Never access |

- Use write with response on `FEC3` first, so failed writes are detected.
- Cadence has up to three sources here: FE-C page `0x19`, `0x1816` and possibly `0x1818`. Log all of them on the first ride and compare.
- `0xFC82` is believed to be Zwift's own service. Do not use it: it is proprietary and not needed.
- The trainer supports firmware updates over Bluetooth (DFU). The app must never access or write to any firmware update service.
- Device picker filters: name starting with "Tacx", or any of `0x1826`, `0x1818`, `6E40FEC1-...`. List `0x180A`, `0x1816` and all control services as optional services.

**Second test trainer: Wahoo KICKR v5 (2020), owned by a friend.** Use it to test FTMS on real hardware.

- Wahoo's release notes list Bluetooth FTMS from firmware 4.2.3 (June 2021). Ask for the latest firmware before testing. Without FTMS, show power only and suggest an update.
- It accepts up to three Bluetooth connections, so another device may also be controlling it. Warn the rider if the load does not follow commands.
- **Bike computers** such as the ELEMNT BOLT 2 are not sensors for the app. They can control a KICKR themselves, so ask the rider to set them to passive mode or disconnect them. Their FIT files are a good import test for Milestone 4.

**Firmware 2.7.0, problems reported by other riders (December 2026). Test for each:**

- **Missing from the device picker** when an app filters only by the FTMS service. Also filter by names starting with "Tacx", and offer "Show all Bluetooth devices".
- **Cadence missing, wrong or spiking.** Compare cadence from FTMS, FE-C and the cycling power service, and let the rider choose the source or use a separate cadence sensor. Ignore impossible jumps.
- **Data or resistance dropping out for a few seconds.** Show a dash and hold the last safe target during short gaps. Do not treat a gap as the rider stopping, and do not reconnect while Bluetooth is still connected.
- Returning to older firmware may not be possible, so the app must cope with these.

### 3.3 Connection sequence

For FTMS. For Tacx FE-C: subscribe, send rider weight, then enable controls once data arrives.

1. The user clicks Connect. Web Bluetooth requires a user action to open the device picker.
2. Connect, then read features and supported ranges.
3. Subscribe to Indoor Bike Data, Status and Control Point indications.
4. Send Request Control and wait for success.
5. Send Start, then enable the controls the trainer supports.

### 3.4 Command handling

- Send commands through a queue: one at a time, each waiting for its response, with a 3 second timeout.
- If several updates of the same type are waiting, keep only the newest.
- Send gradient updates at most once per second, and only when the value has changed.
- On result 5, request control again and retry once.
- Show failures in the UI. Never swallow them.

### 3.5 Screen

- Connect and disconnect buttons for trainer and heart rate strap, with connection state
- Live power, cadence, trainer speed and heart rate; show a dash when a value is missing or older than 3 seconds
- Mode selector: target power, resistance or gradient. Disable modes the trainer does not support
- A slider and number input for the active mode
- A large Release button that is always visible
- A log of raw bytes in hex, decoded values, commands and responses, with an export button
- A switch to use the simulated trainer (built on the ride page, not on the trainer test page)

**Heart rate that can be believed.** With poor skin contact, a strap's own number can stay wrong for minutes, and the times between heartbeats that it sends can contain false beats. Each was seen on the owner's HRM200. So if a strap sends those times, show its number only while the two agree, and otherwise a dash with advice about contact.

### 3.6 Safety

- Clamp every command to the trainer's reported range, and to these app limits (ASSUMED): 0 to 400 W, and -10 % to +15 %. Resistance is limited to 0 to 50 % of the trainer's maximum, because that mode has no automatic release.
- Start at an easy load. Never restore a previous high setting on connect.
- Ramp target power changes over about 3 seconds.
- In target power mode, if cadence stays below 40 rpm for 3 seconds, release the load. Missing or implausible cadence does not count as low cadence: in that case, release if power stays below half the target for 5 seconds (ASSUMED), or if all data stops for 5 seconds. Otherwise the resistance climbs as the rider slows and pedalling can become impossible.
- Release: always set gradient to 0 %, in every mode. It also ends target power mode, and is confirmed to feel easy on the Neo 2T. On a trainer without gradient control, set the lowest supported power or resistance instead.
- Attempt a release before disconnecting and when the page closes. The page-close attempt may not complete, so do not rely on it.

### 3.7 Disconnects

- Detect the disconnect event and show it immediately.
- Retry with increasing delays (1, 2, 4, 8 seconds) for 2 minutes. "Connect trainer" is available from the moment the connection drops.
- **Browser limit, accepted by the owner:** on a Mac, Chrome forgets a disconnected device if its last scan was over 3 minutes ago, and a page can only start a scan by opening the device picker. After a normal ride, reconnecting therefore takes one click and choosing the trainer again. Look at this again for the desktop app (Milestone 5), which may be able to choose the trainer itself.
- After Bluetooth itself was switched off, Chrome can stay stuck until it is quit and opened again. The page says so when connecting fails.
- After reconnecting, repeat the full sequence in 3.3 and start at an easy load.

### 3.8 Simulated trainer

- Up and down keys change power; left and right keys change cadence.
- Adds slight random variation and responds gradually to commands.
- Can simulate a disconnect, a rejected command and missing fields.

### 3.9 Acceptance checks

Automated:

- [ ] Indoor Bike Data parsing covers each field alone, all fields together, bit 0 set and unset, negative power, and truncated data without crashing
- [ ] Every command encodes to the expected bytes. Example: 200 W is `05 C8 00`; +5 % gradient with zero wind starts `11 00 00 F4 01`
- [ ] FE-C messages encode to the examples in 3.2a, and incoming messages with a bad checksum are ignored
- [ ] Protocol choice is tested for FTMS only, FE-C only, both, and neither
- [ ] Short data gaps and cadence spikes do not trigger a release; genuine slowing and a full loss of data do
- [ ] Queue tests cover ordering, timeouts, replacing stale updates, and result 5
- [ ] Clamping, ramping and the low-cadence release are tested

On the real trainer, done by the owner:

- [ ] Neo 2T connects, shows live power and cadence, and the log records its services and firmware
- [ ] On the KICKR v5: FTMS connects, shows data, and gradient, target power and Release all work
- [ ] Control is tested over Tacx FE-C, and cadence is compared across all available sources
- [ ] Setting 100 W, then 150 W, changes the load, and measured power settles near the target
- [ ] Changing gradient from 0 % to 5 % feels clearly harder
- [ ] Release makes pedalling easy
- [ ] Switching the trainer off and on again leads to a recovered connection
- [ ] A 20 minute ride completes with no unrecovered drop
- [ ] The log is exported and saved as a test fixture

## 4. Later milestones (outline)

**Milestone 2: physics (done).** Compute speed from power, mass, gradient, air resistance and rolling resistance, using real elapsed time so a slow frame does not change the result. The game's speed comes from this model, not from the trainer. Reference check at steady state with 83 kg total, CdA 0.32, Crr 0.004, air density 1.225 and 97 % drivetrain efficiency: 200 W gives about 34 km/h on the flat and about 10 km/h at 8 %.

**Milestone 3: first ride.** One built-in looped route with hills, stored in the route format and drawn by the first version of the generator (1.6), with simple shapes, a rider, a following camera, a rider profile with name and weight, and the always-visible part of the ride screen (1.8). Gradient drives the trainer, with an adjustable trainer difficulty setting.

| Step | Build | The owner checks |
|---|---|---|
| 1. The world | Route format, one loop (Kettle Hill, 4.1 km), world generator, simple 3D view, pretend rider | Done: it looks right |
| 2. The real trainer | Pedalling moves the rider and hills change the resistance; hill feel (the trainer difficulty setting), Release, log | Done: the owner says it is good |
| 3. The ride screen | The always-visible part and the elevation profile in 1.8, heart rate, pause, rider name | Built, **not yet checked on the bike**. Readable from 2 metres while pedalling |
| 4. Full check | Fix what the earlier steps revealed; no new features | A 20 minute ride, which also completes Milestone 1, step 10 |

Decided while building: hill feel starts at 50 % and is remembered on the rider's computer. The trainer's gradient changes by at most 2 % a second and starts at 0 % after every connection. The ride and its clock start with the first push on the pedals. A pause stops the clock and the rider, and takes the trainer gradually to 0 %; the ride then goes on at the same speed. On a loop, what remains is counted to the end of the lap. A climb counts from 10 m of height. The name and weights can be changed on the ride page before connecting. The owner asked for a modern look for the numbers and buttons already in step 3; and then to improve the graphics in small steps, before Milestone 9:

1. Light and atmosphere: sunlight, shadows, sky, clouds and distant mountains. Built.
2. Landscape: four kinds of trees, bushes, rocks, flowers, grass and tarmac. Built. Gravel and cobbles came later, see "Road surfaces" under Milestone 4.
3. Rider and bike: a natural-looking, gender-neutral rider on a road bike, built in code without outside models. Built before 2, as the owner asked.
4. Things to ride past: fences, signs, houses and barns, a start and finish arch (20 m after the start, so that it is in view). Built.

5. A little silliness, asked for by the owner: giant snacks with eyes beside the road, about every 400 m, from the country where the route starts (every country with a famous route has its own; a duck or a banana elsewhere). They are in `src/world/roadside.ts` (which and where) and `src/render/treats.ts` (how they look). Built.

The style was clean and slightly simplified at first. Since January 2027 the owner wants it as realistic as possible, at the best graphics; "simple" and "normal" keep the simplified look. The rest of the appearance stays in Milestone 9.

**Importing a ride as a route** was moved forward from Milestone 4 at the owner's request, and is built: GPX files only, saved in this browser, chosen under Routes. A ride of 500 m to 300 km is accepted. A road that is ridden more than once is drawn once. A ride that ends where it started becomes a loop, unless it comes back over its own road; that, and every one-way ride, stops at a finish. The world is made piece by piece around the rider, without a background worker, because each piece takes only a few milliseconds. Gradients are limited to 20 %. Bends are not cut off: a real pass with 48 hairpins came out 3 % too short. Still to come from 1.6: sections with their own landscape, bridges, and FIT and TCX files.

The route menu groups routes by the country they start in, found with borders that are part of the app. Riders can delete their own routes, also the one they are on. The name and country of the route are always shown above the elevation profile.

**Famous routes** come with the game: Stelvio Pass, Alpe d'Huez, Mont Ventoux, Col du Tourmalet and the Grossglockner road, and since then twelve more, each from another country: Sa Calobra, the Tremola, Bealach na Bà, Trollstigen, Vršič, the Muur van Geraardsbergen, Schauinsland, Haleakalā, Alto de Letras, Mount Fuji, Mount Hotham and Chapman's Peak Drive. In December 2026 the owner asked for five in each of the fifteen countries, which makes 75. Of these, 52 are made; the 23 without `km` in `tools/famous-roads.ts` still have to be, with `node tools/make-routes.ts <id>`, one at a time, because the free map service refuses too many questions. There is no official top five: they were chosen for their fame among cyclists. The game starts with only a small list for the menu (`routes/famous/summary.json`), and loads a road when it is ridden. `tools/make-routes.ts` makes them from OpenStreetMap and Terrain Tiles, never from Strava or other people's rides. Their heights are smoothed, limited to about 13 % (20 % on the steepest roads) and fitted to the known height of the top. The route data is under the ODbL (routes/README.md). The map is too rough for short, steep walls: the Muur is about 10 % at its steepest in the game, and 17 to 20 % in reality. The files keep steps from each point to the next instead of positions (`src/core/route/packed.ts`), which makes them 2.5 times smaller, and the country of the start, so that the borders of all countries (a third of the program) are only loaded for own rides without one (`src/app/with-country.ts`). Routes of riders keep the plain format. The Routes menu always opens with the list and the button to add a ride, and explains there what happens with the rider's data.

**Routes menu and collections** were added on request. The menu has the tabs Countries, Collections and, once the rider has added a ride, My routes. All groups are closed when the menu opens. A collection is a folder in `routes/` with one file for each route and a `collection.json` with only what the menu shows, so a stage is loaded when it is ridden. The first is the French Grand Tour 2026, made by `tools/make-tour.ts` from OpenStreetMap roads along the villages and passes of each stage, as raced. Each stage is within 8 % of the published length, but the roads between the villages are worked out and can differ from the real course. The collection is called "French Grand Tour 2026", because the name of the race itself is protected (decided by the owner, December 2026). The second is the Giants of the Alps: 16 famous roads that are also in the list of countries, so it needs no files of its own (`src/app/collections.ts`). The third is the Cobbled classics: 13 cobbled roads of Flanders and northern France, also in the list of countries. The fourth is Along the Rhine: 21 stages of the official track of EuroVelo 15, which is open data (ODbL), made by `tools/make-rhine.ts`. The fifth is Volcanoes of the world: nine roads that are also in the list of countries. Along the Atlantic was added after that: 30 stages of the official track of EuroVelo 1, which is open data (ODbL) too, made by `tools/make-atlantic.ts`. It is a selection, because the whole route is 11,200 km, and all of it would make the game and the desktop app much larger. Bridges and tunnels come from OpenFreeMap, which the game also uses.

**Climates** were added on request (`src/world/climate.ts`): tropical, Mediterranean, dry, temperate and northern. The climate follows from the place on earth, with rough boxes on the map, so it also works for a rider's own rides. It decides which trees grow (six new ones: palm, broad-leaved shade tree, olive, umbrella pine, cypress and cactus), how many bushes, flowers and grass, and the colour of the land. Trees also depend on the height: palms and cacti only grow low, and pines take over higher up. A route has only the trees of its climate made, so this costs nothing during a ride. Temperate places are exactly as they were. Without a known place, a road is temperate. Later: the chance of rain, seasons and the path of the sun.

**Feeling that you are there** was asked for by the owner in December 2026: a rider should know from the road which country it is. It goes in steps, each with the owner's go-ahead:

1. **Real names** (built). A village has a sign with its name where its houses begin, and in many countries one with a red line where they end. The names, also in two languages or in Japanese with our letters below it, come from the same map as the houses (`src/world/place-names.ts`). The sign at the top of a climb has the name of the pass or the mountain. `src/render/signs.ts` has the colours for each country, looked up from the official signs: a red edge in France, yellow in Germany, blue in Switzerland and Norway, Irish above English in Ireland. They are in the style of the real ones, not copies, and larger, so that they can be read on a screen.
2. **The road itself** (built, waits for the owner's look). `src/render/road-style.ts` has the lines of each country: yellow in the middle in Norway, Japan and Colombia, two yellow lines in America, yellow edges in Ireland and South Africa, broken edges in France, and only edges in the Netherlands. Dashes have their real lengths. Posts beside the road (`src/render/road-posts.ts`) stand every 50 m, and every 25 m in bends, but not in villages, on bridges or on side roads: white with a black band in Germany and its neighbours, plain white in Britain and Australia, round in France and Japan, a metal strip in America, and high orange snow poles in Norway. People ride on the left where they do (`src/world/driving-side.ts`), also round the roundabouts, and signs stand on that side. The marks of France, the Netherlands, Norway, Ireland and America, and the reflectors of most posts, were looked up; those of other countries are from general knowledge, so a rider from there may find a mistake. Every road of a country looks the same, also where a small road has no lines in reality.
   **A realistic look** (December 2026, online since 1 January 2027, tag `realistic-look`) began with a trial: the Burren in Ireland, Atlantic stage 13. `src/world/burren.ts` says where bare limestone is: few and low trees, hazel, loose stones. That is for all levels of graphics. With "beautiful", and with "automatic" unless that starts at "simple", `src/render/close-up.ts` adds photographed surfaces, scanned boulders, clumps of grass, leaves, and walls built stone by stone. `tools/close-up.py` makes those files with Blender from CC0 scans of Poly Haven.
   **A realistic sky for all routes** came next: `src/render/clouds.ts`. Clouds have a real thickness, and the shader works out how the sunlight goes through them, so that they fit each time of day. A picture of the whole sky is made of them, one strip for each picture on the screen, so that it costs about half a millisecond. Each ride has other clouds.
   **Photographed grass, trees and road for all countries** came after the sky: `src/render/close-up.ts` is now used on every route, at "beautiful" and "automatic". Its colours still come from the climate and the region. Leaves, fir and pine twigs are scans, photographed in Blender; palms keep their drawn leaves. Walls without mortar have the colour of the stones of their region.
   **A real rider** (January 2027): `tools/rider.py` takes the human bodies of Blender's Human Base Meshes (CC0), bends them into the position on the bike while the jersey hangs on them as simulated cloth, and writes one file of about 0.3 MB for each of the three riders (`src/render/rider/`). `src/render/rider-body.ts` reads them, and `RiderModel` moves them with the same parts and postures as before. They are used where the photographs are; at "simple" and "normal" the rider is still made of simple shapes. The neutral body is halfway between the other two. On the owner's request the female rider is slim and athletic: the scan is made leaner to a BMI of about 19, like a professional of 1.72 m and 57 kg, and she and her bike are 5% smaller. Her shoulders are only a little wider than her hips, and her elbows point down instead of out. The jersey hangs from the back, and does not move with the legs.
   **Real houses, each in the style of its own country** (January 2027): `src/render/house-photos.ts` has 17 photographed roofs and walls (Poly Haven, CC0), and `photos` in `src/render/house-style.ts` says which of them a region has: round clay tiles around the Mediterranean and in the Andes, slate in Scotland, England, France and the Ardennes, pantiles in Flanders and Norway, grey tiles and dark wood in Japan, thatch at the Cape, metal in Hawaii and the Arctic. The colours still come from the region. A ride only loads the five pictures of its own region, about 1 MB. Windows and doors lie deep in the wall, also when one rides past. At "simple" and "normal" the houses stay as drawn before.
3. **The land** (built, waits for the owner's look): stone, soil and plants that belong to a place. Besides the bare limestone of the Burren:
   - **Fields with crops in rows** (`src/world/fields.ts`, `src/render/crop-plants.ts`), only where the map from satellites has fields: lavender and vines in Provence, sunflowers in France, Italy and Spain, tulips in the Netherlands, rice and tea in Japan, vineyards in the Cape and in Germany, rapeseed, wheat, maize and potatoes. Which field has which crop is made up. Every crop is at its best, although tulips and sunflowers never bloom in the same month. Most mountain roads pass hardly any fields. The map counts many real vineyards as trees or bushes, so those do not show.
   - **Trees of a country** (`src/world/climate.ts`): eucalyptus in Australia and partly in Portugal, cedars and bamboo in Japan, and frailejones in the high grass of Colombia. They grow in groves.
   - **Rock, earth and moors** (`src/render/region-land.ts`): pale rock in Provence, dark rock and heather in Scotland and Ireland, red earth in Spain and Hawaii, yellow grass high in the Andes. The colours are from general knowledge, not measured.
4. **Things and sounds that are only there** (built, waits for the owner's look and ear).
   - **Things** (`src/world/sights.ts` says which and how large, `src/render/sights.ts` draws them): about one every 800 m, between houses or in the open. Telephone boxes and red letter boxes in Britain, highland cows in Scotland (asked for by the owner, `src/render/highland-cow.ts`), green letter boxes in Ireland, yellow ones in France, Germany and Spain, wooden crosses and maypoles in the Alps, stone crosses, village fountains, shrines in Italy, the Andes and Belgium, windmills in Belgium and the Netherlands and white ones in Spain and Portugal, round stone huts in Provence, drinks machines and red gates in Japan, wind pumps in South Africa, Australia and the dry parts of America, letter boxes on posts, hydrants, fruit stalls, and heaps of stones in the north. Where they stand is made up. They are in the style of the real ones, without emblems or names, and nothing moves.
   - **Sounds** (`src/adapters/sound/place-sounds.ts`, worked out by the computer, not recorded, except for the bells): church bells within 450 m of a real church, and a temple bell in Japan, which are recordings of real bells on the owner's request (`bell-sound.ts`, CC0, loaded when the first church comes near; clearer from close by); cicadas by day near trees in the warm south, crickets at night, and cowbells on the meadows of the Alps. `World.soundsAt` says what there is to hear at a place.
   - The land far away is now made in small parts during a ride: a whole square at once made the picture stand still for a moment.

**Houses of each region** were added on request, because a town in Hawaii looked like one in Switzerland. `src/world/region.ts` finds the region of a road from its country, its place and its climate: 23 in all, such as the Alps, Flanders, southern Italy, Japan, the Cape and Hawaii. `src/render/house-style.ts` says how houses are built there: walls (also half-timbered), colours, the shape, slope and material of roofs, stepped or curved gables, verandas, balconies, chimneys, shutters and church towers. `src/render/village.ts` builds them on the real outlines, with the front to the road. A new region is one entry in both lists. It is made-up detail in the style of a region, not the real houses. The few made-up farms of a road without a map look the same everywhere.

**Signs, fences, lamps and plants of each region** were added on request too. Signs go by country (`src/render/signs.ts`): their colours, the word at the top of a climb, triangles or yellow diamonds as warnings, and the kilometre stones of France. The yellow board at the start of a climb is the game's own, and the same everywhere. Fences (`src/render/fences.ts`), street lamps (`src/render/street-lamps.ts`), wild flowers and blooming bushes (`src/render/region-plants.ts`) go by region. All are in the style of a place, not copies. Names of famous roads say where they are if their country does not make that clear, such as "Haleakalā, Hawaii".

**Volcanoes** were added on request, with lava. A famous road with a `crater` in `tools/famous-roads.ts` gets it in its file (`setting.crater`), and everything else follows from that. `src/world/volcano.ts` lets lava flow down the real land: from the crater, and from cracks above the upper two thirds of the road, so that a rider comes past it often. A stream keeps 32 m from the middle of the road, and seems to go under it; it stops before houses, side roads and water, and nothing grows or stands in it. The material of the land draws the lava (a dark crust with glowing cracks that drifts slowly), so it costs no extra shapes, and shows it up to the horizon. What is bare on a volcano is black, and so are its rocks. Smoke rises from the crater (`src/render/volcano-smoke.ts`), red from below at night. Most of these volcanoes are asleep, and the menu says that the lava is ours. It has no effect on the ride. Piton de la Fournaise was left out: the game sees Réunion as a country of its own, which would need five roads.

**Coast roads and the poles** were added on request, because there were so many climbs. The collection "Coast roads" goes round the world with the sea beside it. The collection "To the ends of the earth" has roads on Svalbard, at the North Cape and in Antarctica. Two new climates belong to them, `arctic` (from 70.5° north) and `antarctic` (from 60° south): no trees or bushes, icebergs, poles with flags instead of fences, and animals (`src/render/animals.ts`): polar bears in the north (from 74°, so not at the North Cape), sometimes with a cub, and waddling penguins in the south, never both. Signs warn for them, and they are among the giant snacks, but nobody has to eat them: `picturesOf` leaves them out. What we know there is less exact:

- Map tiles cover less ground far north. `levelsAt` in `src/adapters/terrain/map-pictures.ts` therefore takes coarser ones, which show as much, or loading would take minutes.
- In Antarctica the coarse map of heights takes land near the coast for the bottom of the sea, so there is a level in between (`src/adapters/terrain/terrain-tiles.ts`). Its heights are rough: the real road over the hill at McMurdo is steeper than ours.
- Just off many coasts, the map of heights has false cliffs in the sea. `Ground.isSea` takes them away, everywhere in the world.
- No map of what covers the land has Antarctica. The game makes that up: snow, with bare ground near the sea. Closer to the South Pole than 70°, the sea is frozen.

**Start page:** the bare address shows what the game is, how it works, what is needed and what happens with data, with a button that starts the game (`src/ui/start.ts`). Keep its text true when something changes. The trainer test page moved to `/trainer.html`.

**The page before a ride**, added on the owner's request in December 2026: the game no longer goes straight to a road. `src/ui/lobby.ts` lets the rider connect sensors, choose a route and, if they want, a training program, and explains the basics. The menu and the ride settings work there too. Only a click on Ride loads the route and its land, in the same page, so that sensors stay connected. The land of the chosen route already loads on this page (`src/app/land.ts`), so that less is left to wait for after the click. Choosing another route stops it, and what fails is tried again. If the route cannot be loaded, the page stays and says so. During a ride, another route starts the page again, with that route and the training program chosen.

**Health notice**, on the owner's request: the maker is an enthusiast and not a sports scientist, the programs are part of a game, and riders decide themselves how hard they ride and stop when they feel unwell or have pain. The words are in one place (`src/ui/health.ts`), and are shown before a ride, at each training program, on the first page and under Questions and answers. A lawyer has not looked at them.

**Rider:** `src/core/ride/posture.ts` decides between sitting, standing on a steep climb, sprinting (from 1.5 times FTP, or 5 W/kg if the FTP is not known), a tuck on fast descents without pedalling, and a foot on the ground when stopped. It is only for looks and never changes the speed. A rider chooses a male, female or neutral rider in their profile. The question is which rider they would like, never what their gender is. Each has their own build, kit, helmet and bike colour, so that they can be told apart from far away. All move and ride the same.

**Bends:** riders brake for bends by themselves (`src/core/ride/bend-speed.ts`), on the owner's request in December 2026, because at 70 km/h through a sharp bend nothing looked real. How fast a bend can be taken follows from its radius: about 50 km/h at 50 m, and 20 km/h in a hairpin. It changes the speed and not the trainer.

**The pretend rider** (Try without any sensors) works harder on hills by itself, until somebody uses the arrow keys. From then on, power and cadence are exactly what was chosen, on every hill, and the screen says what that is. A training program decides the power, and the screen says that too.

**View:** the camera is close behind the rider, and follows the slope, on the owner's request in January 2027 (`src/render/slope-view.ts`): on a climb it goes further back, a little to the side, and zooms in, as on television, so that the road stands up in front of the rider; on a descent it goes up and looks down the road. It changes slowly. The sides of the picture blur gently at speed, but not the sky. The profile is a see-through band over the full width.

**Sharing routes online** is what the owner wants next, with the maker's username on each route. It needs a server, so it is the first part of Milestone 6. The owner decided in December 2026: sharing is a choice, asked for each route when a rider adds a GPX file, and never automatic; the server is a small one in the EU, in the owner's name; the owner moderates, with a report button for riders; at first only the owner and a few friends use it. **No server is made or paid for until the game itself is ready.** Until then friends test the game through GitHub, and the app does not ask about sharing, because it cannot do it yet. Usernames work as in 1.1 and 1.11: a key on the rider's computer, no account.

**Milestone 4: training and own routes, all local.** Ride recording with heart rate, FIT export, structured workouts and plans, FTP and zones, the workout panel, ride summary and history, the rider data folder and ZIP backup, and the rest of importing rides (GPX import is already built, see Milestone 3). Check that an exported FIT file uploads correctly on Strava's website. Sharing works by sending someone a file, so no server is needed.

**Recording rides** was added on the owner's request in December 2026, and is built. Each second that the rider moves or pedals, one sample is kept (Garmin's "every second" setting): time, distance, speed, height, place, and power, cadence and heart rate if they are measured. Estimated power is left out, because it is not a measurement. The ride so far is saved in the browser every 10 seconds, so a ride that is stopped halfway is kept too. At the finish of a route or a training program the ride opens by itself, with a button that saves it as a FIT file (`src/adapters/files/fit-ride.ts`), marked as a virtual ride. Menu, My rides has all rides. Still to check: a real upload to Garmin Connect and Strava. Rides are not yet in the file with a rider's profile.

**The rider moves** with the ride: leans into bends (on a climb more than in reality, or it would hardly show), steers, stays on the saddle with calm shoulders while the legs do the work, stands or sprints with the bike going from side to side below a calm body, stands up now and then on climbs of 6 % and more, bends low above 40 km/h, and holds the pedals still when rolling. In a sharp bend above 27 km/h the rider corners as real riders do, on the owner's request: just off the saddle, low in the drops, with the outer foot down and the weight on it, the inner knee out, and the bike leaning more than the body. The legs rest until the bend is over, also if the rider pedals on, and the trainer does not notice.

**Road surfaces** were added on the owner's request in December 2026, and are built, but the feeling is not yet checked on a real trainer. A road is tarmac, gravel or cobbles.

- Where: a route can have a list `surfaces` in its segment (`src/core/route/surface.ts`), made from OpenStreetMap by the tools. A route without that list, such as an imported ride, gets gravel where the map of the land says "unpaved"; that map does not know cobbles. The French Grand Tour never gets gravel, because a race rides on paved roads.
- Look and sound: `src/render/tarmac.ts`, no painted lines on gravel and cobbles, a small shake, and a sound of its own for each surface (see "Sound").
- Speed: gravel and cobbles roll slower (Crr 0.008 and 0.0065, tarmac 0.004), with or without a trainer.
- Feeling (`src/core/ride/road-feel.ts`): only on a Tacx Neo, with FE-C page 0xFC on the connection that is already used. The message is not official; it is known from the open project pycycling (MIT). It never goes to other trainers. "Road feel" in the menu sets how strong, and 0 is off. The most is 40 % of what the trainer can do, because 50 % is said to feel intense and 100 % may damage it. It is off while a training program or anything else holds a target power, on Release, Pause, a hidden page, standing still, and when the trainer is disconnected.

**Time of day** was added on the owner's request in December 2026. It has two parts, and both are built. Part 1: a whole day passes in an hour of riding (35 minutes of day, 8 of sunset, 10 of night, 7 of sunrise). Every ride starts in the morning, and a pause stops the sun. `src/core/ride/day.ts` says where the sun is, and `src/render/daylight.ts` which light and colours belong to that; everything blends, and nothing may jump. At night there are a moon with its own shadows, stars and the Milky Way, birds are silent, and the road stays easy to see. In the menu a rider can choose "Always day", "Always sunset" or "Always night" instead, and the sun then glides there in 5 seconds. Part 2: at dusk the lamps go on slowly: a white headlight that turns with the handlebars and, like a good bike lamp, shines down on the road, is cut off at the top so that it blinds nobody, and has stronger and weaker parts, a red taillight, and, one by one, a bit more than half of the windows. Villages have street lamps every 34 metres, planned in `src/world/roadside.ts`; the ten nearest really light what is around them, and fade in and out with the distance. `lamps` in `src/render/daylight.ts` says how far they are on. The light of all lamps is made in `src/render/lamps.ts`, because those of Three.js made each picture take 45 % longer, also by day; only leaves of trees are left out. After that the owner wants, in this order: a graphics setting (Simple, Nice, Beautiful, Automatic) with light effects, and better textures. There stays one version of the game for the browser and the app.

**Weather** was added on the owner's request in December 2026, before those. Showers of 4 to 9 minutes come and go, differently in each ride, and every ride starts dry: `src/core/ride/weather.ts`. First the sky turns grey (`overcast` in `src/render/daylight.ts`), then it rains (`src/render/precipitation.ts`), and the road stays wet for some minutes. From about 500 metres below the tree line, which is lower in the north, it snows instead, and snow stays on land, trees and roofs (`src/render/weathered.ts`), but not where wheels go. In the menu a rider can choose "Always dry", "Always rain" or "Always snow". It is only for the eye: weather never changes speed or resistance. Rain can be heard, and snow is silent.

**Sound** was added on the owner's request in December 2026, and is built. The sound of the tyres comes from recordings of real bikes on tarmac, gravel and cobbles, because the owner found the first, made-up versions bad ("static", "bubbles popping"). They are from Freesound, all CC0 (sounds 524115, 528158 and 475432, and 50062 for the rain), and are in `src/adapters/sound/recordings/`. Their loudness is evened out. The tarmac one had knocks of the bike in it, so only its typical tone was kept, and made into a smooth sound again. The game plays random pieces of them that fade into each other, so that nothing repeats (`surface-sound.ts`). All other sounds it makes itself from noise and whistles: wind that follows the speed, the freewheel while the rider rolls without pedalling, and birds. A click for gear changes was tried and taken out, because the owner did not like it. `src/core/ride/ride-sounds.ts` decides what there is to hear. Birds sing most near woods, less in towns and high up, and not in tunnels. "Sound" in the menu sets how loud it is, and 0 is off. Browsers allow sound only after the first click or key.

**Training programs** are the first part of Milestone 4 that is built, on the owner's request. A rider adds a ZWO, ERG, MRC or FIT file (Intervals.icu exports all four), gives their FTP (in their profile, or when the program starts: it is the same number), and starts it on any route. Decisions:

- The trainer holds the target power and the hills are scenery. In a step without power, and after the end, the hills are back.
- The clock of the program only runs while the rider pedals: it starts after 3 seconds of steady pedalling, and waits when they stop, pause or press Release.
- Targets stay within the 400 W limit of 3.6, and the app says so if a program goes higher.
- The program is part of the panel with the rider's numbers: target, time left, whether the rider is on target (in words, not only colour), and the whole plan.
- If the road is shorter than the program, the rider turns round at its end and rides back, as often as needed, so that every program fits on every route. The recorded ride stays one line, and a climb becomes a descent. There is a roundabout past both ends of every road that is not a loop (`src/core/route/turning-place.ts`), with a giant snack of the country on its island. It is part of the road, so land, trees, houses and side roads make room for it. If another road is in the way, the short road to it bends. Riders brake for it by themselves, and keep right, or left where people ride on the left. Without a program, the finish is at the end of the road: the ride is saved and celebrated there, and nobody stops. The rider goes on over the roundabout and back, and what they ride after the finish is added to the same ride (asked by the owner in January 2027). If the program ends on the way back, the finish is at the start. Planned next, after the owner's go-ahead: say beforehand how often the road is ridden and suggest routes that fit.
- Without a trainer that can hold power, the panel shows the target and the rider follows it.
- Programs and FTP are kept in this browser only.
- The game never opens with a program (owner's decision): the rider starts one each time. Only choosing another route or changing the user settings, for which the game loads its page again, keeps the program that was on.
- Files are recognised by what is in them. Steps in percent follow the rider's FTP; steps in watts are used as they are, unless an ERG file says for which FTP it was made. A range of power becomes its middle, and a zone the middle of the usual zone. FIT steps without a fixed time are refused, with an explanation.
- Not built yet: connecting to an Intervals.icu account, making programs in the game, and sharing.

**FTP test and training collections** were asked for by the owner in December 2026. They were built in four steps, and all are done: 1, a ramp test, 2, the menu with collections, and Raise the Roof as the first, 3, a 20-minute test, and 4, the other eight collections. They wait for a check on the real trainer.

*Nothing is copied* (owner's rule). Other games and trainers are only looked at for ideas about what kinds of plans riders like. Every ride, its steps, names and texts are made by us from general training knowledge, never taken from another plan, and a collection never gets a name that another product uses.

*Ramp test* (`src/core/workout/ftp-test.ts`): 5 minutes of warm-up, then harder every minute, from 100 W by 20 W, or in the light test from 50 W by 10 W. FTP is 75 % of the best whole minute after the warm-up. The steps are in watts, because the FTP is what we look for. After the warm-up the first stop, pause or release ends the test, because a rest would spoil it, and the trainer becomes easy. Estimated power gives no result, and neither does a lost connection. The rider sees the result and chooses whether to use it: nothing changes by itself. Before the test there is a warning that it is a maximal effort. The limit of 400 W (3.6) stays, so the highest FTP it can find is 300 W, and it says so if a rider gets there. Stronger riders need the 20-minute test, where they set the power themselves.

*20-minute test* (same file): a warm-up of 27 minutes in percent of FTP, with 5 hard minutes in it, and then 20 minutes as hard as the rider can hold. FTP is 95 % of the average. During the 20 minutes the trainer does not hold a power. It feels like a slope of 1 %, the same on every road and for every "Hill feel", and the rider sets the pace with legs and gears. The panel shows the average so far. All 20 minutes are needed, of which at most one may be without measured power. The game suggests this test from an FTP of 280 W, and the light ramp test below 170 W, or below 60 kg if the FTP is not known.

*Collections*, with all steps in percent of FTP. The level is always written as a word and also has a colour: Easy is green, Medium is yellow, and Advanced is red. FTP already makes the watts right for each rider, so the level is about the rest: how long and how often you sit on the bike, how many hard efforts there are and how hard they are, and how much experience is needed.

| Collection | Level | Weeks | Rides a week | Minutes a ride | Goal |
|---|---|---|---|---|---|
| First Weeks | Easy | 4 | 3 | 30 to 40 | Getting started |
| Easy Does It | Easy | 6 | 3 | 30 to 45 | Fitter without very hard efforts |
| Short on Time | Medium | 6 | 2 | 30 to 40 | Fit with little time |
| Raise the Roof | Medium | 6 | 4 | 45 to 75 | A higher FTP |
| Mountain Legs | Medium | 6 | 3 | 45 to 75 | Long climbs |
| Slow Cooker | Medium | 8 | 3 | 60 to 90 | A calm base |
| The Long Build | Advanced | 12 | 4 | 40 to 90 | A much higher FTP |
| The Big Day | Advanced | 8 | 3 | 45 to 120 | One long event |
| Pop the Cork | Advanced | 4 | 3 | 40 to 60 | Sprints and short hills |

The rides are in `src/core/workout/collections/`, one file for each collection. The menu shows only collections that are complete. A finished ride gets a tick, and the menu suggests the next one, but every ride can be chosen at any time. A rider can also tick a ride by hand, take a tick away, or start a collection again. The ticks are in `done` in the rider's data, with the id of the ride, so an id or the order of rides must never change after it is online. An FTP test in a collection lets the rider choose which test. The names were looked up in December 2026. Slow Cooker and Pop the Cork first had names that coaches already use for plans, so they were changed.

*Your training*: a rider follows one collection at a time. It is the one of which they last started a ride, or the one that they chose with "Make this my training" (`trainingId` in the settings, empty after "Stop following"). For ticks from before this existed, it is the collection that was ridden last. Training programs opens with it: how far they are, the last ride and how many days ago that was, and the next ride. The main menu names the next ride too. Changing to another collection keeps all ticks.

What the levels promise is checked by `tests/training.test.ts`: easy never goes above 85 % of FTP, Slow Cooker never above 80 %, and in collections of six weeks or more, week 4 is lighter.

**Celebrations** were asked for by the owner in December 2026, "fun and silly and a bit daft", and are built. The bigger the achievement, the sillier it gets:

| Finished | What happens |
|---|---|
| A route, or a training ride | Snacks of the country fall from the sky and bounce, a giant one dances beside the road, and people beside the road cheer and clap |
| An FTP test | The same, and the dancing snack is a jury with a score. Only after the rider answered the question about the new FTP |
| A week of a collection | Snacks on both sides of the road do a wave |
| A whole collection | Everything at once, with a line of dancing snacks, fireworks, and a golden trophy of its own for each collection |

Each has a card with a daft title and at most three facts, stamped by a snack. The numbers are real, and nothing is said about what was not measured: `src/core/ride/prize.ts`. The 3D party is in `src/render/party.ts`, and the cheering in `src/adapters/sound/cheering.ts`: a recording of an enthusiastic crowd at an outdoor show (Freesound 455659, CC0), chosen by the owner. A calmer crowd at a marathon sounded depressing to them. A made-up brass band and a rider with both arms in the air were tried and taken out, because the owner did not like them. Rules: it lasts 10 to 18 seconds, a click on the card ends it, it never covers Pause and Release, and it changes nothing on the trainer. If the computer is set to show less movement, there is only the card and the sound. A week or collection counts only the first time that it is complete, and only when its last ride was ridden, not ticked by hand. With `npm run dev`, `/ride.html?party=collection` (or `route`, `ride`, `test`, `week`) shows a party after 10 seconds of riding; the published game leaves that out.

**A new stage of a training program** (on the owner's request, "light, fun, and a bit silly"): the last three seconds of a stage count down in large numbers, while a snack of the country is eaten each second, with a popping sound. Then a card tells for five seconds what the new stage is, with a joke, and a slide whistle goes up for harder and down for easier (a bicycle bell for the rest). It also counts down when the program starts or goes on after standing still. Stages shorter than 8 seconds come without it. What is shown is decided in `src/core/workout/stage-cues.ts`. It changes nothing on the trainer, lets clicks through, and is silent when the sound is off. The numbers are real, and jokes are never about the body of a rider.

**Questions and answers**, added on the owner's request in December 2026: `src/ui/faq.ts`, shown on the start page and in the game, in the menu, so that both always say the same. What it says about data must be exactly true: when something new is sent or saved, change it there in the same step. As long as this is a test version, telling how it went and the first questions come right below the opening of the start page. Riders get in touch through forms on GitHub (`.github/ISSUE_TEMPLATE`), which are public.

Nothing in the menu disappears while somebody rides. What would end the ride (user settings, switching or removing a rider, another route, deleting the ride of this moment) stays in sight and asks first. The ride is saved before it ends, unless the rider deletes it. A page that opens from a list has its way back at the top, always in the same place.

**Graphics for every computer**, on the owner's request in December 2026, in two steps. Step 1 is built: in the ride panel, a rider chooses Simple, Normal or Beautiful, also during a ride. The levels are one table (`src/render/detail.ts`): the number of pixels, the size of shadows, how close trees have all their detail, grass and flowers, the blur at speed, and the points of the far hills and of the rider. The road, the villages, the snacks, the numbers, the physics and the trainer are the same at every level. The choice belongs to the computer, not to the rider: it is stored apart (`watt-fee.graphics`), and does not travel in a profile file. Step 2 is built too: Automatic, the standard (`src/core/graphics.ts`). It looks at the time between pictures, two seconds at a time, and takes the middle one, so that a hiccup does not count. Twice below 45 pictures a second: one level down. Twice smooth, while the rider stands still (before the start or in a pause): one level up, as a try, because a screen never shows how much room is left. A level that was too slow is not tried again until the game is opened again. While somebody rides, only the number of pixels goes down; the rest waits for a pause, so that nothing jumps beside the road. It starts with Normal, and later with the level that it found last time. The levels still need a try on an old computer.

**Better graphics, second round**, on the owner's request in December 2026, in five steps, each after a go-ahead: 1, light like a camera, 2, the ground beside the road, 3, surfaces that react to light, 4, trees and woods, 5, houses and rider. The style stays clean and slightly simplified. Step 1 is built (`src/render/lens.ts`): at Normal and Beautiful, the world is first drawn in a picture that can hold light brighter than a screen can show. It then gets contact shadows (soft darkness where things meet), a glow around bright light, and bright colours that fade to white slowly, as on film. Edges of leaves no longer sparkle. There is a little more haze, at every level. Simple is drawn straight on the screen, without any of this, for old computers. On the owner's Mac, in a window of 1800 by 1008, a picture at Beautiful takes 14 ms instead of 9, and at Normal 10 instead of 7. Step 2 is built too, all in code and without outside pictures: a rough verge of earth, loose stones and moss between road and grass (`src/render/verge.ts`), which stops at side roads, bridges, tunnels and walls; grass in patches that grow together, low beside the road and high at fence posts; paint that wears off, more in some places than in others; and earth and layers of rock on steep land. It is drawn at every level, with less grass at Simple and Normal. A picture at Beautiful then takes about 15 ms. After step 2, drawing was made faster, at the owner's choice before going on with step 3: shadows are drawn first, so that the large picture is made in one go (`drawShadows` in `src/render/ride-view.ts`); landscape, far hills and sky each have their own range of distances (`src/render/depth-layers.ts`); the variation in colours comes from a table instead of being worked out for every pixel (`src/render/shading.ts`); and trees far away are solid. On the owner's Mac, in a window of 1800 by 1008, a picture at Beautiful went from 15 to 11 ms (from 17 to 11 in dense woods), at Normal from 11 to 7, and at Simple from 6 to 4. Step 3 is built (`src/render/shine.ts`): surfaces mirror the colours of the sky at that time of day and the ground, and catch the sun where there is no shadow: the frame, helmet and metal of the bike, windows, water, wet roads and wet roofs, polished cobbles, and a little on dry tarmac. They do not mirror real things such as trees. Cobbles, bark, loose rocks, steep land and water also have relief, which turns the light. A picture at Beautiful takes 11 ms on an ordinary road, and at most 12 in dense woods and on wet cobbles. Of step 4, the owner chose the trees only: undergrowth, bushes and the woods themselves stay as they were. Built (`src/render/plants.ts`, and `TREE` in `src/render/landscape.ts`): spruces with uneven, bent branches, oaks and birches with uneven crowns and visible branches, trunks that get wider at the roots, birch bark with dark marks, slender and wide trees of each kind, sunlight that shines through leaves, and a little wind. A tree keeps its outline at every distance. A picture at Beautiful takes 12 to 13 ms. Step 5 is built. Houses (`src/render/village.ts`) have chimneys, gutters with pipes, ridge tiles, a shadow below the roof, and windows in the roof or dormers. In Austria and Switzerland they have wide wooden roofs, and higher ones get balconies with flowers. Flat roofs have an edge, some of these buildings have balconies, long plaster walls look like several houses in a row, and very large buildings are never of natural stone. The rider (`src/render/rider-model.ts`) has a shirt that hangs over the shorts, with folds that move in the wind, hands with fingers, smoother elbows and a helmet with clean openings, and now and then looks beside the road. The bike has deep rims, gears, two bottles and a small computer. In three villages, half a kilometre each, no picture took longer than 24 ms, and half of those at Beautiful took less than 9.

**No hitches** (the owner saw the game freeze, December 2026): the average time of a picture hides freezes, so measure the longest ones along a ride too. Land, stretches of road and side roads ahead are made in small parts (generators, `stretchInParts()` and `Land.prepare()`), for about 2 ms in each picture, and what to draw is chosen one kind of thing after another (`src/render/landscape.ts`). Whatever makes something new during a ride has to work like that. Nothing beside one stretch may ask for the height of land far away: that has to be made first. A graphics card also needs a moment for each kind of surface that is new to it, so one of everything is drawn once before the first picture, where nobody sees it (`Landscape.showSamples()`): a new kind of thing beside the road belongs there too.

**Round bends** (on the owner's request, December 2026): the road is known every 5 m, and was drawn straight from one place to the next. Now it bends between them (`between()` in `src/core/route/route.ts`): the rider follows that curve, and road, lines and verges are drawn in more pieces the sharper a bend is (`src/render/road-mesh.ts`). On the inside of a hairpin that is tighter than half the road, the road is a little narrower, or it would fold over itself.

**The loading screen** (on the owner's request, December 2026, `src/ui/loading-screen.ts`): the name, country, length and climbing of the route, and its own hills in the evening, which a rider crosses while everything loads. Below it are a joke and what is really being done. It stays until the first picture of the ride is drawn, and then fades. While the browser is too busy to move the rider, the wheels still turn.

**The menu**, rebuilt on the owner's request in December 2026. What a rider needs while riding (sensors, hill feel, road feel, sound, time of day, weather) is in a small panel, behind the button with the sliders. Everything else is behind Menu: a sheet of glass with a list on the left (`SECTIONS` in `src/ui/ride-controls.ts`). It fades in, exactly in the middle: the rider's numbers stay on its left, the small panel on its right and the road ahead below, while the world dims a little. So nothing is cut off or disappears, and Pause and Release stay free. In a window narrower than 1180 pixels it goes below the numbers. Text must stay easy to read on it. After a finish it waits until the celebration is over.

**Milestone 5: desktop app.** Package the same code for macOS, Windows and Linux. Started on the owner's request in December 2026, before Milestone 4 was finished, because Safari and Firefox cannot use Bluetooth.

1. The app on the owner's own Mac. Built with Electron (`desktop/`, `npm run app`), and waits for a check with the real trainer. Electron shows no list of Bluetooth devices, so `desktop/preload.cjs` does. The app keeps its own data, apart from the browser's: a profile moves with "Save my profile to a file". The app is strict: it only runs its own, unchanged files, asks for no permission but to keep the screen on and fill it, has no spelling checker, and opens links in the rider's own browser (`desktop/main.ts`, and the switches of Electron in `desktop/build.ts`).
2. The maps of the routes that come with the game are inside the app, so that these start without internet, in 1 to 2 seconds for a short road and 2 to 7 for a long stage, which is mostly the placing of side roads and houses. Built in December 2026. `node tools/get-maps.ts` fetches what is missing for new routes, and leaves out what the game does not use (heights are kept in steps of 25 cm, or 1 m far away). All 130 routes take about 350 MB, which makes the app about 610 MB. The maps are not in git. Other rides still load their maps from the internet.
3. A download for others, from GitHub Releases: built in December 2026 for Macs with an Apple chip, and explained on the start page. It has no signature of a paid Apple developer account, so a Mac warns the first time. To make a new one: `npm run app`, `ditto -c -k --sequesterRsrc "app/Watt Fee-darwin-arm64" watt-fee-mac.zip`, and `gh release create` with that file. The name of the file must stay the same, because the start page links to it.
4. Windows, as a test version: built in December 2026, on the owner's Mac, with `npm run app -- win32 x64`, and `zip -qr watt-fee-windows.zip "Watt Fee-win32-x64"` in the folder `app/`. Both files go in the same release, because the start page links to the latest one. Publish it as a pre-release first, and let a Windows computer of GitHub open it and ride (`desktop/try.ts`): `gh workflow run try-app.yml -f release=desktop-X.Y.Z`. Only then make it the latest. No trainer was connected yet. It is not signed, so Windows warns the first time.
5. Linux. Bluetooth is less certain there.

**Milestone 6: community library.** Anonymous profiles, reserved usernames, age confirmation, publishing and browsing routes and plans, reporting and moderation. Direct Strava upload (1.5). This is the first milestone with a server.

**Milestone 7: company.** Pace bots and ghosts of past rides, then drafting.

**Milestone 8: multiplayer.** Private rides by invite link, through a server. Read 1.10 first.

**Milestone 9: appearance.** Original art, scenery, sound, more routes, and region, terrain and season settings for generated worlds. Do not start until the earlier features work reliably. It then continues with no fixed end.

## 5. Out of scope for now

Any server, profiles, sharing or direct Strava upload (until Milestone 6), payments, phone apps, ANT+, steering devices, virtual shifting, anti-cheat and polished graphics.

## 6. Open questions

1. Answered: the owner tests with an HRM200 strap, and compares it with a watch.
2. Answered: the owner's Mac, with Chrome, near the trainer.
3. Answered: the owner pays for and moderates the server, but only once the game is ready (see Sharing routes online, under Milestone 3).
4. Is "Watt Fee?" the final name? Check trademark registers, web addresses and app stores before the code is public.
5. Who holds the Strava API app and its paid subscription? Needed before Milestone 6.
