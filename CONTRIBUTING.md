# Contributing a native's name

rage.tools lists every GTA VI script native, and most have no name yet. If you worked one out, submit it and be credited.

## Submit

- **From the site:** open a native and press "Suggest a name". The form opens here with the hash filled in.
- **From GitHub:** open a new issue with the "Submit a native's name" form.
- **As a pull request:** add an entry to `data/gta6/contributions.json` (format below).

Say how you found the name: a script that calls the native, what its handler does, or the same native in another RAGE game. A name with no evidence is not accepted.

Never paste leaked source code or game files, here or in an issue.

## Credit

Choose one in the form:

- **Your GitHub username.** The site shows `@username`, linked to your profile.
- **Another name**, up to 40 characters, shown as plain text.
- **Anonymous.** The site shows "anon". The issue itself is still posted from your GitHub account, so use a pull request from another account or ask a maintainer to submit for you if that matters to you.

## What happens next

A workflow checks the submission within a minute: the hash must be a native the research has not named, the name must be written like a native name, the evidence must be there, and a `@username` credit must be your own account. A valid submission is accepted without waiting for a person: an issue is added to `data/gta6/contributions.json` and closed, and a pull request that only appends entries to that file is approved and merged. A refused one gets a comment saying what to fix, and is checked again when you edit it. Maintainers can still remove a wrong name afterwards. The site then shows it as a tentative name labelled "community", with your credit, and counts it on the Contribute page. If the research later confirms or replaces the name, the research's name is shown and your credit stays.

## Entry format

`data/gta6/contributions.json` is a list of entries:

```json
[
  {
    "hash": "0x004EEA922F2370BD",
    "name": "SET_HELI_SHOOT_RATE_MODIFIER",
    "namespace": "TASK",
    "by": "@username",
    "evidence": "Called with a heli and a float in the heli chase mission script.",
    "date": "2026-11-29"
  }
]
```

- `hash` and `name` are required. A name is upper case letters, digits and underscores.
- `namespace` is optional.
- `by` is `@username` for a GitHub account, any other text for a plain name, and `anon` or nothing for an anonymous credit.

The site ignores an entry whose name is not written that way, and never lets an entry rename a native the research has already named.

# Contributing names of archive entries

The site lists the archive entries of the GTA VI build whose names are still unknown (from [ragetools/vi-data](https://github.com/ragetools/vi-data)'s `unnamed.json`), each by the game's 64-bit hash of its name. If you know or guess a name, submit it: the hash decides, so no person reviews it.

## Submit

- **From GitHub:** open a new issue with the "Submit names of archive entries" form and write one name a line. A path is fine (only the part after the last `/` counts), case does not matter, and a plain file keeps its extension (`speech.awc`). Up to 500 names a submission.
- **As a pull request:** add entries to the end of `data/gta6/names.json` (format below), and change no other file.

The credit is chosen as for a native's name: your GitHub username, another name, or anonymous.

## What happens next

A workflow hashes each name within a minute. A name is accepted when its hash is an entry in `ragetools/vi-data`'s `unnamed.json` that nobody has named yet; the others are listed in the reply with the reason. An issue with at least one accepted name has those names added to `data/gta6/names.json` and is closed; an issue with none gets a comment and is checked again when you edit it. A pull request is approved and merged when every entry it adds is accepted.

## Entry format

`data/gta6/names.json` is a list of entries:

```json
[
  {
    "hash": "0xC5DFEB180225A12A",
    "name": "tempesta",
    "by": "@username",
    "date": "2026-11-29"
  }
]
```

- `hash` is `0x` and 16 upper-case hex digits: the low 64 bits of MurmurHash3 x64-128, seed 0, of the lower-case name.
- `name` is the leaf name in lower case, with no folder: letters, digits and `_ @ . + - [ ]`.
- `by` is `@username`, another name or `anon`, as for natives; `date` is `YYYY-MM-DD`.
