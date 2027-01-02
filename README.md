# Watt Fee?

A free, original indoor cycling game: ride through a 3D world, where your power moves the rider and the hills change the resistance of a smart trainer.

Early development. There is a first 3D loop to ride with a trainer, or with a pretend rider, and you can turn your own rides (GPX files) into routes. Imported routes stay in your browser. With “Profiles” in the menu you can take them, your settings and your training programs to another computer in one file. More riders can share a browser, each with their own data. They get the real hills and mountains of the place where you rode. 88 famous roads from fifteen countries come with the game. The plan is in [SPEC.md](SPEC.md).

## Why

Made by [supercolliderBE](https://github.com/supercolliderBE), because indoor cycling should be free for everyone, private, and open for everybody.

## Play

Open **https://supercolliderbe.github.io/watt-fee/** in Chrome or Edge on a computer. Nothing to install, and no account.

## Questions, problems and ideas

The [questions and answers](https://supercolliderbe.github.io/watt-fee/#faq) say what is sent to the internet, how to save things, and what does not work yet. They are in the menu of the game too. [Report a problem, suggest something, ask for a road, or tell how your trainer did](https://github.com/supercolliderBE/watt-fee/issues/new/choose).

## Commands

You need [Node.js](https://nodejs.org) 22.18 or newer (even-numbered versions). Run these in the project folder:

| Command | What it does |
|---|---|
| `npm install` | Installs the project's libraries. Needed once |
| `npm test` | Checks the types and runs the tests |
| `npm run sim` | Starts the simulated trainer in the terminal. Type `q` to stop |
| `npm run dev` | Starts the pages below. Press Ctrl+C to stop |
| `npm run build` | Makes the files for the website, in `dist`. GitHub does this after every push |
| `npm run app` | Makes the desktop app for this computer, in `app` |

Pages, to open in Chrome while `npm run dev` runs:

- http://localhost:5173: the start page, which leads to the game
- http://localhost:5173/ride.html: the game itself
- http://localhost:5173/trainer.html: the trainer test page

## Tested devices

| Model | Firmware | Protocol | Tested by | What works |
|---|---|---|---|---|
| Tacx Neo 2T | 2.7.0 | Tacx FE-C over Bluetooth | Project owner, December 2026 | Connecting, live data, gradient, target power, resistance, Release, the automatic release, and reconnecting with one click |
| HRM200 heart rate strap | – | Standard Bluetooth heart rate | Project owner, December 2026 | Live heart rate |

Riding without a smart trainer is also possible, with a Bluetooth power meter, speed sensor or cadence sensor. These have only been tested with simulated devices so far.

Trainers that use the standard FTMS protocol should also work, but **none has been tested yet**. Still to check on a real one: how it reads resistance levels, which trainers do differently.

## Find your FTP

Menu, Training programs, Find your FTP has three tests. In a ramp test (20 minutes, normal or light) it gets harder every minute until you cannot go on. In the 20-minute test (50 minutes with the warm-up) you set the pace yourself. Then you see your result, and choose whether to use it. It is a maximal effort: read the warning first.

## Training collections

Menu, Training programs has series of rides for several weeks, made for this game. Each is easy, medium or advanced, and follows your FTP. There are nine, from First Weeks for beginners to The Long Build of 12 weeks. The game remembers what you have done and suggests the next ride. Your own files are under My programs.

## Training programs longer than the road

If a training program is longer than the road, you turn round on a roundabout at the end and ride back, until the program is done.

## Your rides

Every ride is recorded once per second, the same as the most detailed setting of Garmin devices, and kept in your browser. Menu, My rides saves it as a FIT file for Garmin Connect, Strava and other training websites. Estimated power is left out.

## Desktop app

`npm run app` makes the game into an app for this computer, in the folder `app/`. It needs no Chrome. Run `node tools/get-maps.ts` first to put the maps of all routes in the app (about 700 MB to download, 350 MB on disk), and again after adding routes; without them, the app loads maps from the internet. It is new, and not yet tested with a real trainer. The app keeps riders and rides in the folder `watt-fee` in your Documents. Choose the same folder in Chrome or Edge, under Profiles, and both show the same. `npm run app -- win32 x64` makes the one for Windows, also on a Mac. Ready-made apps for Macs with an Apple chip and for Windows (a test version) are under Releases.

## Road surfaces

Some roads have cobbles or gravel. You see and hear them, and they are slower. On a Tacx Neo you should feel them too: “Road feel” in the ride settings (the button with the sliders) makes it stronger, softer or silent. It is off during a training program that sets your power. Try the Koppenberg.

## Day and night

The graphics adjust themselves to the computer. You can also choose Simple, Normal or Beautiful under “Graphics” in the ride settings (the button with the sliders).

A whole day passes in an hour of riding, with sunset after about 25 minutes. With “Time of day” in the ride settings (the button with the sliders) it can also always be day, sunset or night. At dusk the lamps on the bike, in the houses and along the village streets go on. Showers come and go, with snow high in the mountains. With “Weather” in the ride settings (the button with the sliders) it can also always be dry, rain or snow.

## Sound

You hear the tyres (recordings of real bikes on tarmac, gravel and cobbles), the wind, the freewheel, the birds and the rain (a recording too). “Sound” in the ride settings (the button with the sliders) makes it louder, softer or silent.

## Libraries

Used in the app:

- `three` (MIT licence): draws the 3D world.
- `@rapideditor/country-coder` (ISC licence): knows the borders of countries, to group routes by country.

Used for development only:

- `typescript`: checks the code for type errors.
- `vitest`: runs the tests.
- `@types/node`: tells TypeScript about Node.js, for the terminal program.
- `vite`: serves the page on your own computer.
- `electron` and `@electron/packager`: make the desktop app.
- `@types/web-bluetooth`: tells TypeScript about the browser's Bluetooth functions.
- `@types/three`: tells TypeScript about `three`.

## Map data

The real hills come from [Terrain Tiles](https://registry.opendata.aws/terrain-tiles) by Mapzen, hosted by Amazon Web Services. The game loads the land around a route from there, so Amazon can see roughly where the route is. Woods, fields and water come from [ESA WorldCover](https://esa-worldcover.org), provided by Microsoft's [Planetary Computer](https://planetarycomputer.microsoft.com), so for a route that you add yourself Microsoft can see that too. For the routes that come with the game, these maps are in [public/covers](public/covers), made by `node tools/get-maps.ts` (© ESA WorldCover project, CC BY 4.0). Without it the game still works, with made-up woods. Buildings, bridges, tunnels, side roads and rivers come from [OpenStreetMap](https://www.openstreetmap.org/copyright), through [OpenFreeMap](https://openfreemap.org), which can see it too. Without it there are a few made-up farms. The credits for all sources behind it are in the app under Menu, Credits, and in [src/ui/credits.ts](src/ui/credits.ts).

The roads of the famous routes are © OpenStreetMap contributors. The files in [routes](routes/README.md) are under the Open Database License. To add one, put it in the list in `tools/famous-roads.ts` and run `node tools/make-routes.ts <id>`.

## Licence

GNU Affero General Public License, version 3 or later. See [LICENSE](LICENSE).
