# rage.tools

A modding reference for games on Rockstar's RAGE engine, starting with GTA VI: every script native with its hash, its handler and how its name was found, a joaat hash calculator, and links to other references. Vehicles, weapons, peds, objects and animations are planned.

The natives data comes from the research of [OpenRage](https://github.com/openragee/openrage).

## Contribute a native's name

Open a native on the site and press "Suggest a name", or open an issue here with the "Submit a native's name" form. An accepted name is shown with your credit: your GitHub username, another name, or anonymous. [CONTRIBUTING.md](CONTRIBUTING.md) has the rules and the entry format.

## How the site is built

It is a static site: `index.html` and the files under `data/`. There is no build step and no backend. The natives and the parser schema are read straight from [ragetools/vi-natives](https://github.com/ragetools/vi-natives) through raw.githubusercontent.com (`natives.json` from its `dist` branch, and `structs/latest.json` and `enums/latest.json` from `main`), and the GTA VI game data dumps (vehicles, weapons, peds, objects, animations, clips, scripts and unnamed archive entries) are read straight from [ragetools/vi-data](https://github.com/ragetools/vi-data). Site-only assets and indexes (accepted submissions, research progress, build comparisons, hash lookup shards and picture indexes) stay under `data/gta6/`.

- Serve the folder with any static host. Opening `index.html` from disk does not work, because the page fetches its data.
- `data/gta6/handlers.tsv` adds how many scripts call each native.
- `data/gta6/contributions.json` and `data/gta6/names.json` hold accepted community submissions. The site lays them over the upstream lists.
- `index.html?selftest` runs the page's checks and reports failures in the console.
- [PRODUCT.md](PRODUCT.md) says who the site is for and what must stay true; [DESIGN.md](DESIGN.md) describes its look.

## Licence

MIT, see [LICENSE](LICENSE). By submitting a name you agree it is published under that licence.

## The catalogue

Vehicles, weapons, peds, objects and animations are listed from the game's own file tables: each row is a model or a clip dictionary with its hashes, its group, its path and its archive. An object also has its box, sphere, LOD distance and flags, and a clip dictionary lists its clips with their length in seconds and frames. `scripts/catalogue.mjs` builds the five files under `data/gta6/` from the output of three `openrage-cli` commands: `rpf9 tree-install <build>`, `rpf9 catalogue archetypes <build>` and `rpf9 catalogue clips <build>`. It ships names and paths only, never a game file.

## The engine references

Formats, Namespaces and Builds are tables that hold for the engine, not for one game. Each is a file under `data/rage/` with its sources and its tables (`cols`, `rows`, and a cell that is `[text, url]` when it links out); the page draws whatever tables the file holds, so adding a row or a table is editing the JSON. In `builds.json` a table also names the game it belongs to (`tab`) and, for a list of builds, what each column is (`roles`), with its rows newest first: the Builds page shows one game at a time, groups its builds by year, and marks a build that added a DLC pack as a content update. The GTA VI build number is the `VERSION_NUMBER` of the game's own `version.txt`. They were collected from the rage.re documentation forum, which is offline and linked through its archived copy, and from a community spreadsheet of GTA V builds. The two GTA V build lists are merged into one, and that table's note says how each disagreement between them was settled; a source that calls itself a draft is marked as one.
