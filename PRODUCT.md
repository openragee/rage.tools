# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Three groups, served equally (owner, 2026-11-29):

- **Script and menu developers**, who look up a native's hash, name and parameters while they write code against the game.
- **Reverse engineers**, who want the evidence behind each name, the handler addresses, and what is still unknown.
- **Asset and map modders**, who look up model, weapon, ped and animation names with their data.

All of them arrive mid-task with a name or a hash in hand and want the answer fast, usually with other tools open beside the page.

## Product Purpose

rage.tools is a modding reference hub for games on Rockstar's RAGE engine. It starts with GTA VI and is meant to take other RAGE games later. It publishes the GTA VI script natives research, and is planned to list vehicles, weapons, peds, objects and animations with their debug data, alongside tools and links to other references.

It succeeds when a modder can find a native or a model, see how far its name can be trusted, and take the data away.

## Positioning

Against the existing references (alloc8or's native DB, Forge by Pleb Masters, the parser dump sites), the owner chose all four of these:

- **First for GTA VI.** It covers GTA VI before the others do.
- **Shows its evidence.** Every name states how sure it is and why, so nobody ships a guessed name without knowing.
- **One hub.** Natives, models, animations, tools and links in one place, across RAGE games in time.
- **Open data.** Everything downloads as files, with no account and no API key.

## Operating Context

- The natives data is OpenRage's research, published in [ragetools/vi-natives](https://github.com/ragetools/vi-natives): the site reads its `natives.json` (built from the per-native Markdown files and published on the `dist` branch) and `structs/structs.json` and `enums/enums.json` from `main` (symlinks to the latest build's files), and `data/gta6/handlers.tsv` adds per-native script counts.
- Each native carries a 64-bit hash, a handler address, argument and return cell counts, a call count, a label saying how it was named, and for some an evidence note or a best guess.
- The site sorts those labels into Named, Tentative name and Unnamed. That split is a reading of the labels made while building the site, not a ruling of the research.
- The site links to OpenRage (owner, 2026-11-29).

## Capabilities and Constraints

Built:

- A natives browser: search by name, hash or guess, namespace and status filters, sort, a detail panel with a declaration, the evidence, neighbouring handlers and copy buttons, and links that reproduce a view.
- A home page with a map of every native by namespace and status.
- A joaat hash calculator.
- A links page.
- Downloads of the natives as JSON, a C header of declarations, and CSV.

- Contributions (owner, 2026-11-29): anyone can submit a native's name through a GitHub issue form, reached from each native, or a pull request. An accepted name is laid over the research list from `data/gta6/contributions.json`, shown as a tentative community name, and credited to a GitHub username, another name, or "anon". A submission never renames a native the research has named.

- A catalogue of vehicles, weapons, ped character kits, objects and animation clip dictionaries, listed from the game's file tables: name, joaat and 64-bit name hashes, group, path, archive, and the parts or detail levels of a model. Objects carry their box, sphere, LOD distance and flags, and a clip dictionary lists its clips with their length. Weapons and vehicles have pictures; weapons carry their slots, parts and statistics, and vehicles their definition, handling and performance figures, as the game states them.

- Engine references (2026-11-29): the file formats with their platform prefixes and the games that use each, the class-name namespaces, and the PC builds of GTA V and Red Dead Redemption 2 with dates, updates and DLC packs. They are other people's work, taken from the archived rage.re forum and a community spreadsheet, shown with a link to each source. The two GTA V build lists are merged into one, and a note says how each disagreement between them was settled and where a source calls itself a draft.

- Research pages (2026-11-29): every compiled script program with the natives it calls, and on each native the scripts that call it; the parser schema's structures and enums with members, types, offsets and base classes, named where a name is recovered; the archive entries still known only by hash, with a name tester and an issue form that accepts a name on its hash alone (`data/gta6/names.json`); and a measured comparison of the Xbox Series and PlayStation 5 builds.
- Tools (2026-11-29): one search across every section (Ctrl K), a hash lookup over every name the site knows (sharded under `data/gta6/hashes/`), JSON and CSV downloads for every catalogue kind, and a chart of natives named over time.

Fixed rules (owner, 2026-11-29):

- **No person is named.** The site and its public repository, `openragee/rage.tools`, are published under the OpenRage account (owner, 2026-11-29); nothing on the site or in its files names an individual who runs it.
- **No third-party requests.** No analytics, no fonts or scripts from other hosts, no trackers.
- **Static, no backend.** Plain files on a CDN: no accounts, no database, no server code.

Undecided:

- Whether the catalogue hosts rendered images of game models. The owner did not make "no game files" a fixed rule, and the question is still open.
- Hosting and deployment. Nothing is deployed.
- Parameter types for most natives are not known; only cell counts are.

## Brand Commitments

- The name is rage.tools, on the domain of the same name.
- No logo, voice guide or other identity asset exists yet.
- The look is the category's familiar one, by the owner's choice (2026-11-29): a modern dark product that sits beside Forge by Pleb Masters and the Cfx.re natives docs, with their craft as the bar. Concept-led looks (a field guide, a parts catalogue, a lexicon) were shown and rejected as too odd.

## Evidence on Hand

- vi-natives' `natives.json`: 6,829 natives of build xboxsx-930 (GTA VI Xbox 1.0.2.1), 6,798 with rage.tools research.
- `data/gta6/handlers.tsv`: script and call counts per native.
- No catalogue data, no images, no testimonials, no usage numbers. Future work must not invent any.

## Product Principles

1. **Say how sure.** A tentative or guessed name is never shown as settled.
2. **Answer the lookup first.** The page serves someone mid-task; everything else waits behind the search.
3. **Give the data away.** Whatever the site shows, a visitor can download.
4. **Ask nothing of the visitor.** No account, no tracking, no outside request.
5. **One shape per game.** What is built for GTA VI should take another RAGE game without a redesign.
