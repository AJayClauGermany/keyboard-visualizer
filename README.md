# Keyboard Visualizer

Where does a character live on someone else's keyboard, and how hard is it to type?

**Use it in the browser: https://ajayclaugermany.github.io/keyboard-visualizer/** (nothing to install).

Keyboard Visualizer maps **physical keys** (positions on the board) to the **logical output** each keyboard layout
gives them, for ~950 Windows, macOS and Linux layouts in about 300 languages. Give it a list of characters (or paste
some code) and it shows, for every layout:

- which key(s) and modifiers produce each character, drawn on the keyboard,
- how much effort that takes (distance from the home row + modifiers + dead-key sequences),
- which layouts cannot type it at all.

The motivating question: *if my programming language uses `⟨`, `|>` or `~`, how hard is that for a programmer on a
German, French, Brazilian or Japanese keyboard?*

## Features

- **Characters to check**: free text box (graphemes are split and normalised) with presets for ASCII symbols,
  operators, math/arrows, accented Latin, currency, quotes. Each character is coloured by how hard it is on the selected
  layout; click one to locate it.
- **Layout browser**: filter by platform, language and name; keep only layouts where every character is reachable with
  at most *Shift* / *AltGr* / no dead keys, etc.; sort by ease for your characters.
- **Keyboard view**: all four levels on each keycap (base, Shift, AltGr/Option, AltGr/Option+Shift), dead keys marked,
  the keys and modifiers needed for the focused character numbered in order. Switch the physical board between ANSI,
  ISO, ABNT2 and JIS.
- **Effort, not just modifiers**: rate difficulty by *Total effort* (how far the key is from the home row plus modifiers
  and extra steps) or by *Modifiers needed* only; colours, ranking, portability report and matrix follow. Key caps are
  shaded by how much harder they are than a home-row key, and every score is broken down into its parts.
- **Adjustable effort**: sliders for the number, top and bottom rows, sideways stretch, weak fingers, each modifier, dead
  keys and layout switches, with presets such as *Avoid the number row*, *Key reach only* and *Modifiers only*. The same
  weights apply to every layout and board.
- **Key inspector**: click a key, or press one on your own keyboard, to see what that physical key produces on every
  layout in the filter.
- **Portability report**: per character, the distribution of methods across all filtered layouts (overall and per
  platform), share that need at most Shift, share that are missing, and the hardest layouts.
- **Matrix**: layouts × characters heat map.
- **Usage weighting** (optional): count each layout by its estimated number of users instead of once, so the
  portability numbers read as "share of people" and you can see what share of users a difficulty filter keeps. Built
  from World Bank, StatCounter, Unicode CLDR, Microsoft's and Debian's default-layout tables and a 168,000-person typing
  study; see [docs/usage-weighting.md](docs/usage-weighting.md).
- **Paired layouts** (optional): treat a character missing from a non-Latin layout (Russian, Greek, Hindi, …) as a
  *layout switch* when the Latin layout installed with it (usually US) has it.
- **Shareable state**: everything lives in the URL hash.

## Getting started

```bash
npm install
```

```bash
npm run dev
```

Other scripts: `npm run build`, `npm run preview`, `npm test` (Vitest), `npm run check` (svelte-check / TypeScript).

## Deployment

`.github/workflows/ci.yml` type-checks, tests and builds every pull request. On every push to `main` it also
publishes `dist/` to GitHub Pages. One-time setup: **Settings → Pages → Build and deployment → Source: GitHub
Actions**. The build uses relative asset paths, so it works from the `/keyboard-visualizer/` sub-path (or any other).

## How it works

### Physical keys

Keys are identified by their W3C [`KeyboardEvent.code`](https://www.w3.org/TR/uievents-code/) value (`KeyQ`,
`Digit1`, `IntlBackslash`, …). Those names describe a *position*, not a legend, so they are the physical half of the
mapping and they let the app match a real key press. Geometry, finger assignment and per-key reach for ANSI, ISO,
ABNT2 and JIS boards live in `src/lib/model/geometry.ts`.

Apple ISO keyboards swap the codes of the key left of `1` and the key left of `Z` relative to PC keyboards; the
geometry accounts for that on macOS.

### Layout data (`src/data/*.json`, generated)

| Platform | Source | Importer |
| --- | --- | --- |
| Windows, macOS | [Unicode CLDR](https://github.com/unicode-org/cldr) keyboard XML, release 43 (the last release that shipped hardware layouts) | `scripts/import-cldr.ts` |
| Linux | [xkeyboard-config](https://gitlab.freedesktop.org/xkeyboard-config/xkeyboard-config) compiled through libxkbcommon; dead keys resolved via the `en_US.UTF-8` Compose table | `scripts/import-xkb.py` |

Each layout stores, per key, the output at four levels (`[base, Shift, AltGr/Option, AltGr/Option+Shift]`); an
output is a string, `{ "d": id }` for a dead key, or `null`. Dead-key tables map *dead key + base character → result*.
Caps Lock, Ctrl and Cmd combinations are ignored because they don't type ordinary text. See
`src/lib/model/types.ts`.

Regenerating:

```bash
git clone --depth 1 --branch release-43 --filter=blob:none --sparse https://github.com/unicode-org/cldr ../cldr
```

```bash
git -C ../cldr sparse-checkout set keyboards
```

```bash
npm run data:cldr -- ../cldr/keyboards
```

```bash
npm run data:linux
```

The Linux importer needs Python 3, `libxkbcommon` ≥ 1.6, `xkb-data`, `libx11-data` and `iso-codes` (all standard on
Debian/Ubuntu).

### Usage estimates (`src/data/usage.json`, generated)

`scripts/usage/build.ts` estimates the number of desktop/laptop users of each layout from snapshots of public data
committed in `scripts/usage/sources/` (`npm run data:usage`; `npm run data:usage:fetch` refreshes the snapshots). The
method, sources and limitations are in [docs/usage-weighting.md](docs/usage-weighting.md), and the resulting numbers
in [docs/usage-report.md](docs/usage-report.md).

### Difficulty model (`src/lib/engine/analyze.ts`, `effort.ts`)

For each character the engine finds every way to produce it:

1. a single key at some level, or
2. a dead key followed by a base key, or
3. as a fallback, the decomposed form (base letter + combining marks) typed key by key.

The cost of a way is the sum of its parts. The defaults, all adjustable in the app under *Adjust effort*:

| Part | Default |
| --- | --- |
| Key press on the home row | 1 (space bar 0.8) |
| Row, on top of the press | top +0.25, bottom +0.5, number row +1 |
| Sideways stretch (centre columns, beyond the right pinky) | +0 to +1.15, depending on the key |
| Weak finger | ring +0.1, pinky +0.2 |
| Modifiers | Shift +1, AltGr +1.5, Option +1.3; +0.1 more for two at once |
| Two-step sequence (dead key, combining marks) | +0.75 |
| Layout switch (paired layouts) | +2.5 |

The cheapest way gives the character's **effort** and its **method** (Direct, Shift, AltGr/Option, AltGr/Option+Shift,
Dead key, Combining, Layout switch, Not on layout). Effort is graded *easy* (below 2), *moderate* (below 3.2), *hard*
(below 4.6) and *very hard*. The numbers are heuristics to rank and compare, not measurements.

### Out of scope (for now)

- Input methods (CJK IMEs, transliteration), the Linux Compose key, Windows Alt codes and macOS Unicode Hex Input:
  characters only reachable that way are reported as *not on layout*, with a hint.
- Shortcuts / commands (Ctrl, Cmd combos). The data model keeps platforms separate so this can be added later.
- Chained dead keys (dead key, dead key, letter).
- Layout data newer than CLDR 43 for Windows/macOS.

## Project layout

```
scripts/                 data importers (CLDR → Windows/macOS, XKB → Linux)
scripts/usage/           usage estimates: source snapshots, fetcher, builder
docs/                    usage-weighting method and generated report
src/data/                generated layout bundles + licence notices
src/lib/model/           types and physical geometry
src/lib/engine/          analysis engine (+ tests)
src/lib/data/            lazy loading of the bundles
src/lib/state.svelte.ts  app state (Svelte 5 runes), URL hash sync
src/lib/components/      UI
```

## Licence

Code: Boost Software License 1.0 (see `LICENSE`). Layout data: see `src/data/NOTICE.md`. Usage estimates: see the
attribution section of `docs/usage-weighting.md`.
