# rage.tools

A modding reference for games on Rockstar's RAGE engine, starting with GTA VI: every script native with its hash, its handler and how its name was found, a joaat hash calculator, and links to other references. Vehicles, weapons, peds, objects and animations are planned.

The natives data comes from the research of [OpenRage](https://github.com/openragee/openrage).

## Contribute a native's name

Open a native on the site and press "Suggest a name", or open an issue here with the "Submit a native's name" form. An accepted name is shown with your credit: your GitHub username, another name, or anonymous. [CONTRIBUTING.md](CONTRIBUTING.md) has the rules and the entry format.

## How the site is built

It is a static site: `index.html` and the files under `data/`. There is no build step, no backend and no request to another host.

- Serve the folder with any static host. Opening `index.html` from disk does not work, because the page fetches its data.
- `data/gta6/natives.json` is the research's merged natives list, and `handlers.tsv` beside it adds how many scripts call each native. Updating the site is copying those two files.
- `data/gta6/contributions.json` holds the accepted submissions. The site lays them over the research list.
- `index.html?selftest` runs the page's checks and reports failures in the console.
- [PRODUCT.md](PRODUCT.md) says who the site is for and what must stay true; [DESIGN.md](DESIGN.md) describes its look.

## Licence

MIT, see [LICENSE](LICENSE). By submitting a name you agree it is published under that licence.

## The catalogue

Vehicles, weapons, peds, objects and animations are listed from the game's own file tables: each row is a model or a clip dictionary with its hashes, its group, its path and its archive. An object also has its box, sphere, LOD distance and flags, and a clip dictionary lists its clips with their length in seconds and frames. `scripts/catalogue.mjs` builds the five files under `data/gta6/` from the output of three `openrage-cli` commands: `rpf9 tree-install <build>`, `rpf9 catalogue archetypes <build>` and `rpf9 catalogue clips <build>`. It ships names and paths only, never a game file.
