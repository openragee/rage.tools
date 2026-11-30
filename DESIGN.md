---
name: rage.tools
description: A dark, dense modding reference that sits beside Forge by Pleb Masters and the Cfx.re natives docs.
colors:
  ground: "#101216"
  panel: "#171a1f"
  raised: "#1f232a"
  line: "#2a2f38"
  line-soft: "#20242b"
  text: "#e8ebf1"
  text-dim: "#9aa3b2"
  rage-red: "#ff4d6a"
  rage-red-ink: "#1c060a"
  selected: "#2a1a21"
  named-green: "#35c48d"
  tentative-amber: "#f0b243"
  unnamed-slate: "#5d6675"
typography:
  page-title:
    fontFamily: "system-ui, Segoe UI Variable Text, Segoe UI, -apple-system, Helvetica Neue, sans-serif"
    fontSize: "26px"
    fontWeight: 650
    lineHeight: 1.2
    letterSpacing: "-0.01em"
  panel-title:
    fontFamily: "system-ui, Segoe UI Variable Text, Segoe UI, -apple-system, Helvetica Neue, sans-serif"
    fontSize: "15px"
    fontWeight: 650
    lineHeight: 1.3
    letterSpacing: "-0.01em"
  body:
    fontFamily: "system-ui, Segoe UI Variable Text, Segoe UI, -apple-system, Helvetica Neue, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.45
    letterSpacing: "0em"
  data:
    fontFamily: "Cascadia Mono, SF Mono, JetBrains Mono, Consolas, Menlo, monospace"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.45
    letterSpacing: "0em"
  meta:
    fontFamily: "system-ui, Segoe UI Variable Text, Segoe UI, -apple-system, Helvetica Neue, sans-serif"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: 1.4
    letterSpacing: "0em"
rounded:
  dot: "3px"
  control: "6px"
  field: "7px"
  panel: "10px"
  pill: "99px"
spacing:
  xs: "6px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
components:
  button:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.text-dim}"
    rounded: "{rounded.control}"
    padding: "5px 11px"
  button-hover:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.text}"
  chip:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.text-dim}"
    rounded: "{rounded.pill}"
    padding: "3px 11px"
  chip-active:
    backgroundColor: "{colors.rage-red}"
    textColor: "{colors.rage-red-ink}"
  rail-item:
    textColor: "{colors.text-dim}"
    rounded: "{rounded.field}"
    padding: "8px 10px"
  rail-item-active:
    backgroundColor: "{colors.selected}"
    textColor: "{colors.text}"
  panel:
    backgroundColor: "{colors.panel}"
    rounded: "{rounded.panel}"
  list-row:
    textColor: "{colors.text}"
    typography: "{typography.data}"
    height: "31px"
  list-row-selected:
    backgroundColor: "{colors.selected}"
    textColor: "{colors.rage-red}"
  search-field:
    backgroundColor: "{colors.ground}"
    textColor: "{colors.text}"
    rounded: "{rounded.field}"
---

# Design System: rage.tools

## Overview

rage.tools is a working reference, used at night beside a dark editor, a disassembler and the game, so it is dark and dense. The owner chose the familiar look of the category on purpose (2026-11-29): it should sit beside Forge by Pleb Masters and the Cfx.re natives docs and feel like a modern product, not a concept. Their craft is the bar.

The shell is a fixed header and a section rail that always shows the whole hub, including the sections still planned. Everything in the content area is a panel, a toolbar or a list.

The one thing the site owns is how sure a name is. Three status colours carry it everywhere: in list rows, in the detail panel, and in the home page's map with one square per native.

## Colors

### Primary

- **Rage red** marks the brand dot, the active section's icon, the selected native, the active namespace chip, search matches, the focus ring and the text selection. It never colours a status.

### Neutral

- **Ground** is the page, and the inside of fields and code blocks.
- **Panel** is the header, the rail and every container; **raised** is a control or a hovered row.
- **Line** separates panels and controls; **line-soft** separates rows inside a panel.
- **Text** and **text-dim** are the only two text colours. Dim text is for secondary data, never made dimmer with opacity.
- **Selected** is the tint behind the selected row and the active rail item.

### Status

- **Named green**: a name with settled evidence.
- **Tentative amber**: a name that was guessed, inferred or rests on medium evidence. The guess box in the detail panel is tinted from it.
- **Unnamed slate**: no name yet.

### Named Rules

- **Status is never red.** Red means "this is where you are", not "this is wrong".
- **Three status colours, always together.** A new status needs a colour of its own and a legend entry.

## Typography

The interface uses the platform's own sans, since no outside font request is allowed and no face is self-hosted yet. Native names, hashes, addresses and declarations are code, so they are set in the monospace stack. Numbers are tabular everywhere.

### Hierarchy

- **Page title** opens Home, Hash and Links.
- **Panel title** heads each panel.
- **Body** is interface text; **meta** is counts, column heads and notes.
- **Data** is every identifier the visitor may copy.

### Named Rules

- **Monospace means copyable.** Prose and labels never use it.

## Layout

- A 52px header and a 208px rail are fixed; the content scrolls beside them.
- Natives: a sticky toolbar (namespace, status, sort, count, then chips of the largest namespaces), the list in a panel, and a 430px detail panel that stays in view.
- Home: the map panel beside a column of the Sections and Data panels.
- Vehicles, weapons, peds and objects: a grid of picture cards, `repeat(auto-fill, minmax(168px, 1fr))` with 12px gaps (140px and 10px under 700px, two columns on a phone). Nothing selected, the grid takes the whole width; a selected card opens a 440px detail column beside it, and under 1280px a drawer over the right edge. Pictured models come first. A section with up to 60 groups filters by a row of chips, largest first; more groups are typed into.
- Parser: a narrow list (300 to 420px, 260 to 340px under 1280px) beside a wide reading pane, because a structure's members are what is read. With nothing selected the pane shows how much of the schema is named and the most used structures.
- Builds: a row of cards, one per game, each showing its latest build; the selected card takes the selected tint and a red border, and its game's builds fill one panel below, newest first under a band per year. A build that added a DLC pack has its update name in full text weight, a patch in dim. The notes and sources fold away under the list. On a phone a build is a block: number and date, update, packs, then the labelled rest.
- Under 1280px the home column drops below the map. Under 1040px the rail shrinks to icons and the detail panel opens over the list. Under 700px the search moves to a second header row, the rail becomes a bottom bar of the open sections, and list rows wrap.
- Rows are 31px with 13px data type; a screen of the natives list holds about thirty rows.

## Elevation & Depth

The site is flat: depth is a one-step change of surface (ground, panel, raised) and a 1px line. The only shadows are under the map's tooltip and the detail drawer, because they float over content.

## Shapes

Small radii throughout: 3px on a status square, 6 to 7px on controls and fields, 10px on panels, and a full pill only on chips and state tags.

## Components

### Buttons

One button: raised surface, line border, dim text that brightens on hover. Download buttons carry the download icon. There is no filled primary button; nothing on the site is a call to action.

### Chips

Pills for the largest namespaces. The active chip is filled rage red with dark ink, and pressing it again clears the filter.

### Cards / Containers

A panel has a line border, a 10px radius, and an optional header row with its title. Panels are never nested.

### Inputs / Fields

The search field sits on the ground colour inside the header, with a search icon and the `/` key hint; its border turns red when focused. Selects are native, restyled with a chevron.

### Navigation

The rail lists every section with a drawn icon, one stroke weight. The current section has the selected tint and a red icon. A planned section is plain text with a "soon" tag and is not a link.

### Status mark

A 9px rounded square in a status colour. It leads each list row, sits beside the status in the detail panel, labels the legend, and is the unit of the home map.

### Picture card

A panel with a picture frame over a caption. The frame is a soft radial gradient from raised to panel, square, but 4:3 for weapons, where the square render is cropped to the long subject. Until a picture loads, or where none was made, the frame shows the section's icon in a dim stroke; a picture fades in over 0.3s and grows 5% under the pointer. The caption is the model name in the data face and a meta line: the group and, for vehicles and weapons, the part count. The selected card takes the selected tint and a red border and name. Arrow keys move through the grid by card and by row.

### Native map

One block per namespace, one 5px square per native, named first, drawn on canvas. Natives with no namespace close the map as one full-width block. A tooltip follows the cursor; a click opens the native. The blocks fill in once on load, and not at all under reduced motion.

## Do's and Don'ts

### Do:

- Show the status mark wherever a native's name appears.
- Keep every identifier copyable and in the data face.
- Put new sections in the rail, and new filters in the toolbar.
- Keep planned sections visible and honestly labelled.

### Don't:

- Add a hero, a slogan or any section that sits between the visitor and the data.
- Load a font, script or image from another host.
- Use red for errors or statuses, or add a second accent.
- Dim text with opacity, or mark selection with a bar down one side.
