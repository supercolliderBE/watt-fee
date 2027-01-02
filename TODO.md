# Still to do

What is left, in the order that seems best. Details and decisions are in [SPEC.md](SPEC.md). Nothing starts before the owner says so.

## 1. Check on real equipment

On 2 January 2027 the owner rode on the real trainer, with heart rate sent by a Garmin watch: all works really well. What is below was not named one by one.

- [ ] A short training program on the real trainer, then Save the log
- [ ] Day and night: is the road easy to see from the bike at night, and is an hour for a whole day right?
- [ ] After the finish the rider goes on, over the roundabout and back: does that feel right, also after a sprint?
- [ ] A program that is longer than the road (Koppenberg is 730 m): does turning round on the roundabout feel right?
- [ ] A sprint, and a ride to a finish
- [ ] Upload a recorded ride to Garmin Connect and to Strava
- [ ] A ride of 20 minutes, with its log
- [ ] Training programs downloaded from real websites: ZWO, ERG, MRC and FIT
- [ ] Friends: other trainers, power meters, speed and cadence sensors, Windows, Edge, Android

- [ ] Graphics: look at Automatic and Simple on an old or slow computer
- [x] Graphics that adjust themselves
- [ ] Better graphics, step 1 (light like a camera): built, look at it by day, at sunset and at night
- [ ] Better graphics, step 2 (the ground beside the road): built, look at it on some known roads
- [ ] Better graphics, step 3 (surfaces that react to light): built, look at it in the rain and at sunset, and watch for flicker
- [ ] Better graphics, step 4 (trees only): built, look at them while riding: the wind, and trees that change as you come closer
- [ ] Freezes during a ride: the big ones are gone in measurements, check it in a real ride, also in the apps after their next version
- [ ] Better graphics, step 5 (houses and rider): built, look at some villages, and at the rider while riding
- [ ] Page before a ride: built. Connect the real trainer there, click Ride, and check that it stays connected while the land loads
- [ ] New loading screen: built, look at it on a few routes, also a long stage
- [ ] Save for offline: save a route online, turn off Wi-Fi, and ride it. Also in Safari and Firefox

## 2. More browsers

The game needs the browser to pass on Bluetooth. Chrome, Edge and Opera do; Firefox and Safari do not.

- [ ] Try Opera, Brave and Vivaldi, which are related to Chrome, and list those that work on the start page
- [ ] Try Firefox with the add-on WebBT, which also needs a small helper program
- [x] Make sure that everything except the sensors works in Safari: looking around, routes, profiles, My rides (Safari 26.6 on a Mac)
- [x] The same in Firefox (162 on a Mac)
- [ ] A desktop app for Mac and Windows (Milestone 5). It needs no browser at all, so it is the real answer for everybody else
  - [x] The app on the owner's own Mac (`npm run app`)
  - [ ] Check it with the real trainer and heart rate strap
  - [x] Put the maps of all routes in the app, so that they start without internet
  - [x] Long stages took long to start: placing the side roads and houses along the whole stage now takes less than half the time
  - [ ] If long stages still feel slow: work out the side roads and houses only for the first part, and the rest during the ride
  - [x] A download for Macs with an Apple chip, with an explanation on the start page
  - [x] A folder that the app and Chrome or Edge share, so that both show the same
  - [ ] Check the shared folder in the real Chrome, with the window to choose a folder
  - [x] The app for Windows, as a test version
  - [ ] Check the Windows app with a real trainer: needs somebody with a Windows PC
  - [ ] The app for Linux, and for Intel Macs
  - [ ] Decide on a paid Apple developer account (about $99 a year), so that Macs do not warn
- [ ] An app for iPad and iPhone, after the desktop app. It needs a paid Apple developer account

## 3. Finish the famous roads

- [x] At least five for each of the fifteen countries: 109 in all, with Svalbard and Antarctica
- [ ] Ride them, and correct what does not look right

## 4. Ten collections

1. [x] French Grand Tour 2026
2. [ ] European Divide: from the north of Norway to the south-west of Portugal, about 7,600 km in 37 stages. Its maker has to agree first: the route is marked as theirs. They have a contact form at https://europeandividetrail.com/contact/. Its place was taken by Along the Atlantic (number 12), so this is only for later
3. [ ] Italian Grand Tour
4. [ ] Spanish Grand Tour
5. [x] Cobbled classics of Belgium and northern France: 13 roads
6. [x] Giants of the Alps: 16 climbs
7. [x] Along the Rhine: 21 stages on the official cycle route (EuroVelo 15, open data)
8. [ ] Across the Pyrenees, from sea to sea
9. [x] Volcanoes of the world: 9 roads, with lava, black land and smoke
10. [x] Coast roads: 13 round the world
    [x] To the ends of the earth: 5 roads in the Arctic and in Antarctica, with polar bears and penguins
11. [ ] Lunch rides: short routes of 20 to 40 minutes
12. [x] Along the Atlantic: 30 stages of the official cycle route (EuroVelo 1, open data)
    [ ] The owner looks at it

The others are suggestions. Names of races are often protected, so collections get names of their own.

- [ ] Search in the routes menu, once there are many more
- [ ] **Real houses in the style of each country**: the owner's look, in a few countries
- [ ] **A real rider**: the owner's look at all three, while riding, sprinting, tucking and standing still
- [ ] **Photographed grass, trees and road in all countries**: the owner's look; a try on an old computer
- [ ] **Realistic clouds**: the owner's look, by day, at sunset and at night
- [x] **Trial of a realistic look in the Burren:** liked, and now in all countries and online. Photographs are only kept in a browser when they were used, or with Save for offline
- [ ] **Feeling that you are there** (SPEC.md, under Milestone 3): [x] 1, real names on signs, [x] 2, lines and posts of the road, and riding on the left (waits for the owner's look), [x] 3, land that belongs to the place (waits for the owner's look), [x] 4, things and sounds that are only there (waits for the owner's look and ear)
- [ ] Before the next version of the apps: delete the street maps in `maps/` (they were saved without names and parks) and run `node tools/get-maps.ts`
- [x] **Road surfaces:** gravel and cobbles that you see, hear and feel (SPEC.md, under Milestone 4)
- [ ] Check the road feel on the real Tacx Neo 2T: Koppenberg, starting with "Road feel" low. Does it shake on the cobbles, stop on tarmac, and stop with Release, Pause and a training program?
- [x] **Climates:** trees and colours that fit the place (SPEC.md, under Milestone 3)
- [x] **Houses of each region:** 23 ways of building (SPEC.md, under Milestone 3)
- [x] **Signs, fences, lamps and plants of each region**, and places in the names of roads (SPEC.md, under Milestone 3)
- [x] **Countdown to a new stage of a training program** (SPEC.md, under Milestone 4)
- [ ] Owner: ride a program and hear the pops and the slide whistle
- [ ] Climates, later: eucalyptus trees in Australia, rain and seasons that fit the place

- [ ] **Towns and cities** (SPEC.md 1.6): built, look at Barcelona (French Grand Tour, stages 1 and 2), Rotterdam (Along the Rhine, stage 20) and some small towns
- [x] Bingen (Along the Rhine, stage 13, km 0.9): land showed through the road in a very sharp turn
- [ ] Paris (French Grand Tour, stage 21, km 12.75): a small piece of paving lies on the road in a sharp turn that is ridden more than once
- [ ] **House fronts and landmarks** (SPEC.md 1.6): built, look at Barcelona (French Grand Tour, stage 1), Paris (stage 21), the castles along the Rhine (stage 13), Cologne (stage 15), Kinderdijk (stage 20) and Lisbon (Along the Atlantic, stage 28)
- [ ] **Real road widths, all houses and pavements on all routes** (SPEC.md 1.6): step 1 is built, look at the Oude Kwaremont, the Koppenberg, the Muur and a stage along the Rhine. Step 2, parks, sports fields and squares, is built too: look at Barcelona (stage 1 of the French Grand Tour) and the Rhine. Step 3, houses, is built: look at Huy, stage 14 (Alsace), Atlantic stages 11 (Ireland) and 18 (Brittany). The measured widths still have to be put in the routes with `tools/get-widths.ts`
- [ ] **Narrow streets** (SPEC.md 1.6): step 1 is built, look at the Mur de Huy, from the start. Step 2, its houses, and step 3, garden walls and parked cars, are built too

## 5. Better rides

- [x] Faster first visit to a route: the maps of woods and water of all routes in the game now come with the game. Routes that riders add themselves still wait for Microsoft
- [ ] Streams and waterfalls: built, look at Trollstigen (around km 6 and 7.8) and the Stelvio
- [x] Sound: tyres, freewheel, wind and birds, with a slider in the menu
- [x] Put recorded rides in the file with a rider's profile
- [x] History: weekly totals and personal bests (Menu, My rides)
- [ ] History: bests on climbs, and a look at it with the owner's own rides
- [x] A test to find your FTP: ramp test, normal and light
- [ ] Try the ramp test on the real trainer: does it stop well when you cannot go on, and is the result believable?
- [x] Training collections: the menu with levels (easy, medium, advanced), and Raise the Roof as the first
- [x] A 20-minute FTP test, for riders above 300 W and for those who like it better
- [x] Your training: the menu remembers which collection you follow, what you did last and what comes next
- [x] A more natural cyclist: hips that stay on the saddle, and a better sprint
- [x] Celebrations: snacks from the sky, daft prizes, trophies and people who cheer
- [x] The other eight training collections (the list is in SPEC.md, under Milestone 4)
- [ ] Try the 20-minute test on the real trainer: can you set any power with your gears on the 1 % slope?
- [ ] Ride some of the training collections, and correct what is too hard, too easy or boring. Perhaps ask a coach to look at them
- [ ] Import FIT and TCX rides as routes, not only GPX
- [ ] Get planned training from Intervals.icu
- [ ] Flags on Windows, which shows letters instead

## Safe and private

From a check of the whole project in January 2027. Nobody's data is known to have leaked. In order:

- [x] Give the game a web address that it does not share with other pages: the other page is offline. Never put another page online under the same GitHub name
- [x] Let the browser itself refuse contact with anything but GitHub and the map services (a Content Security Policy)
- [x] The desktop app: no spelling checker, stricter settings, and the newest version of Electron
- [x] Training files: refuse damaged or extremely long ones at once
- [x] Deleting a saved route should also remove its maps from the browser's own memory
- [x] GitHub: turn on its warnings and private reports, and fix the versions of the tools that build the game
- [x] Update the build tools that have known warnings
- [x] Explain on the start page what the map services can see: an internet address, and roughly where a route is

## 6. Later, and only with a server

- [ ] Share routes with other riders: a choice for each route, with a report button, on a small server in the EU
- [ ] Send rides to Strava without a file
- [ ] Ride together

## Before sharing widely

- [x] Questions and answers, on the start page and in the game, and forms on GitHub for problems, ideas, roads and trainers
- [ ] A way to get in touch without a GitHub account, perhaps a mail address only for the game
- [ ] Check whether the name "Watt Fee?" is free to use
