# Watt Fee?

A free, original indoor cycling game: ride a smart trainer through a 3D world, where your power moves the rider and the hills change the trainer's resistance.

Early development. There is nothing to ride yet. The plan is in [SPEC.md](SPEC.md).

## Commands

You need [Node.js](https://nodejs.org) 22.18 or newer (even-numbered versions). Run these in the project folder:

| Command | What it does |
|---|---|
| `npm install` | Installs the project's libraries. Needed once |
| `npm test` | Checks the types and runs the tests |
| `npm run sim` | Starts the simulated trainer in the terminal. Type `q` to stop |
| `npm run dev` | Starts the trainer page. Open http://localhost:5173 in Chrome. Press Ctrl+C to stop |

## Tested devices

| Model | Firmware | Protocol | Tested by | What works |
|---|---|---|---|---|
| Tacx Neo 2T | 2.7.0 | Tacx FE-C over Bluetooth | Project owner, December 2026 | Connecting, live data, gradient, target power, resistance, Release, the automatic release, and reconnecting with one click |
| HRM200 heart rate strap | – | Standard Bluetooth heart rate | Project owner, December 2026 | Live heart rate |

Trainers that use the standard FTMS protocol should also work, but **none has been tested yet**. Still to check on a real one: how it reads resistance levels, which trainers do differently.

## Libraries

Used for development only:

- `typescript`: checks the code for type errors.
- `vitest`: runs the tests.
- `@types/node`: tells TypeScript about Node.js, for the terminal program.
- `vite`: serves the page on your own computer.
- `@types/web-bluetooth`: tells TypeScript about the browser's Bluetooth functions.

## Licence

GNU Affero General Public License, version 3 or later. See [LICENSE](LICENSE).
