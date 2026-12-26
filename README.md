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

## Libraries

Used for development only:

- `typescript`: checks the code for type errors.
- `vitest`: runs the tests.
- `@types/node`: tells TypeScript about Node.js, for the terminal program.

## Licence

GNU Affero General Public License, version 3 or later. See [LICENSE](LICENSE).
