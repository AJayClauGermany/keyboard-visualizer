# Weighting layouts by usage

By default every layout counts once: Gothic, Dvorak-for-left-hand and the US layout each get one vote. That's the
right default for "which layouts exist", but it's the wrong question when you want to know whether a character is
acceptable to require: a character that's missing on 40 layouts nobody uses matters less than one that needs a dead key
on German.

**Count each layout → By estimated users** weights every layout by an estimate of how many people type on it. The
Portability shares, the bar charts and the layout list then answer "what share of *people*", and the layout list shows
what share of users the current difficulty filter keeps.

This page explains where the numbers come from and how far to trust them. The generated
[usage report](usage-report.md) lists the largest layouts and what couldn't be assigned.

## What comes out

About 2.26 billion people are estimated to browse from a desktop or laptop; 95 % of them are assigned to a layout in
this project's data. The biggest layouts are the US arrangement under Chinese input methods (≈ 26 % of everyone),
US (≈ 15 %), then Latin American, Russian and Brazilian ABNT (3.8–5.2 % each). Exact figures, per platform, are in the
[report](usage-report.md).

## The short version

Nobody publishes keyboard layout usage. Windows, macOS and Linux don't report it, and the surveys that exist are small
and self-selected. What *is* published, carefully, is:

1. how many people in each country use the internet, and what share of browsing happens on a desktop or laptop,
2. which desktop operating system they use, per country,
3. which languages are official in each country, and how many people speak them,
4. which keyboard layout each operating system sets up for a given language and country.

Multiplying those gives an estimate of the number of people whose **default** layout is each layout. A small,
measured share is then moved to the non-default layouts for the same language.

## The model

For each country *T*, each official language *L* of *T*, and each platform *P* (Windows, macOS, Linux):

```
users(T, L, P) = population(T) × internet%(T) × desktop%(T) × share(L | T) × share(P | T)
```

That number of people is given to the layout *P* sets up by default for locale *L*-*T*. Each default layout then hands
**1.1 %** of its users to the other layouts of language *L* on *P* (split evenly), for the people who switch to Dvorak,
Colemak, a "programmer" or "extended" variant, and so on.

| Factor | Source | Notes |
| --- | --- | --- |
| population(T) | World Bank WDI `SP.POP.TOTL`, most recent year (2024/2025) | CC BY 4.0 |
| internet%(T) | World Bank WDI `IT.NET.USER.ZS` (ITU estimates), most recent year | CC BY 4.0 |
| desktop%(T) | StatCounter Global Stats, 2025: desktop share of page views vs mobile and tablet, per country | CC BY-SA 3.0. A share of page views, used as a proxy for the share of people who regularly type on a physical keyboard |
| share(P \| T) | StatCounter Global Stats, 2025: desktop OS share per country. Windows; "OS X" + "macOS" → macOS; Linux | ChromeOS (≈ 2 % worldwide) and "Unknown" are left out: this project has no ChromeOS layout data |
| share(L \| T) | Unicode CLDR 49 `supplementalData.xml` → `territoryInfo`: the population share of each language with official status in *T* (`official`, `de_facto_official` or `official_regional`), times its writing share where CLDR gives one, normalised to 100 % | Countries with no official language in CLDR use their most widely spoken language |
| Windows default layout | Microsoft Learn, [*Default input profiles (input locales) in Windows*](https://learn.microsoft.com/en-us/windows-hardware/manufacture/desktop/default-input-locales-for-windows-language-packs): the primary keyboard Windows sets up for each language/region | e.g. Dutch (Netherlands) → United States-International; English (India) → English (India). A locale the table doesn't list gets its language's default row (English in Nigeria → US) |
| Linux default layout | Debian `console-setup` [`keyboard-configuration.config`](https://salsa.debian.org/installer-team/console-setup/-/blob/debian/1.216/debian/keyboard-configuration.config): the XKB layout the installer picks for a locale | Also used by Ubuntu and other Debian derivatives. e.g. `ru_RU` → `us,ru` |
| macOS default layout | No public table. The layout named for the exact locale (`de-CH` → Swiss German); else the language's own layout when the country is that language's main one (`fr` in France); else U.S. where Windows also uses the US arrangement (including under Chinese input methods) | The weakest link: see limitations |
| 1.1 % on non-default layouts | Dhakal, Feit, Kristensson & Oulasvirta, [*Observations on Typing from 136 Million Keystrokes*](https://userinterfaces.aalto.fi/136Mkeystrokes/), CHI 2018 | Of the 122,708 participants in the US, UK, Canada and Australia typing on a physical keyboard, 1.1 % reported a layout other than QWERTY (QWERTZ 0.7 %, AZERTY 0.3 %, Dvorak 0.1 %) |

Input method editors (Chinese Pinyin and Bopomofo, Japanese, Korean, Vietnamese Telex) are counted on the keyboard
underneath them, which is what CLDR records as the layout.

### Paired Latin layouts

Windows and Debian both install a Latin layout next to a non-Latin one: Russian comes with US, Hindi with US, Greek
with US, and so on (Microsoft calls it the *secondary input profile*; Debian sets `XKBLAYOUT=us,ru`). People type
ASCII punctuation such as `{`, `|` or `~` there, because their own layout doesn't have them. Counting those
characters as *Not on layout* for every Russian user would overstate the problem.

**Non-Latin layouts may switch to the Latin layout installed with them** turns that on. A character that a non-Latin
layout lacks but its partner has is then reported as **Layout switch** (cost: the partner's keys + 2.5 for switching
there and back), not as *Not on layout*. Partners come from the same Microsoft and Debian tables; on macOS, and for
non-Latin layouts that are nobody's default, the platform's US layout is assumed. It's off by default so that the
plain per-layout answer stays unchanged.

## How far to trust it

The goal is the right order of magnitude: telling a layout with 300 million users from one with 3 million or 30,000.
It is not precise to the percent. Known biases:

- **It counts default layouts.** People who switch away from their country's default (programmers in Germany or
  France on a US layout, for example) are invisible except through the flat 1.1 %. The 1.1 % itself comes from mostly
  English-speaking typists taking an English typing test; the same study found 34 % of its (small, English-test-taking)
  German sample (94 of 274) on QWERTY. Treat the shares of national layouts as upper bounds and of US/US-International as lower
  bounds.
- **Language shares follow speakers, not computer use.** India is the clearest case: CLDR's official-language shares
  put about 16 % of Indian users on English (and so on the US-based "English (India)" layout), and the rest on
  Hindi, Bengali, Tamil, … layouts. In practice most Indian desktop users type on a US keyboard. The paired-layout
  option largely corrects for this when the question is ASCII punctuation. Wikimedia's per-country pageview data
  was considered as a measure of the language people actually use online and rejected: its privacy thresholds drop
  pages with few views, which badly undercounts smaller languages within a country (it put French at 1.6 % of
  Canadian views).
- **macOS defaults are inferred.** Apple doesn't publish a locale → keyboard table. Locales with no clear match are
  left unassigned rather than guessed (see the report).
- **Desktop share is a share of page views**, not of people; heavy desktop users count more.
- **Territories the World Bank doesn't report are left out**, most notably Taiwan (so Zhuyin/Bopomofo users are
  undercounted).
- **Layouts missing from this project's data** (e.g. Croatian "Standard" and Tamil 99 on Windows, Japanese on macOS)
  can't receive users; their users are reported as unassigned and left out of the shares.
- Layouts with no official-language country (Gothic, Ogham, Futhark, …) and alternative layouts of languages with few
  speakers get an estimate of zero or close to it. That's intended: this view is about people, not layouts.

### Which way the errors push the results

The biases don't all point the same way, and their direction depends on the characters you check.

| Bias | Effect on the shares | ASCII punctuation (`{ } [ ] \| ~ ^ ``) |
| --- | --- | --- |
| Indian (and similar) users put on native-script layouts | native-script layouts too high, US too low | looks **harder** than it is; with paired layouts on, mostly cancelled |
| Only default layouts counted (e.g. German programmers on US) | national layouts too high, US too low | looks **harder** (national layouts put these behind AltGr or dead keys) |
| US Spanish speakers (CLDR: official regional language) put on Latin American | Latin American too high by ≈ 10 M | looks **harder** |
| Taiwan left out | ≈ 10 M users of US-based layouts missing | looks slightly **harder** |
| macOS locales without a clear default left out (Japanese, Latin American, …) | ≈ 4.6 % of users missing, mostly on non-US layouts | looks slightly **easier** |
| Layouts missing from the data (Croatian, Tamil 99, Amharic, …) | a few million users missing | mixed, small |
| Desktop share from page views | unknown | unknown |

So for ASCII punctuation the weighted numbers are, on balance, **conservative**: a low *Hard* or *Missing* share is
probably lower still in reality, while a high one may partly be the model's bias (check *Most users affected* to see
which layouts drive it). Leave **paired layouts** on for these characters, or *Missing* is clearly overstated for
Russian, Arabic, Hindi, Greek, … users.

For **accented letters** (é, ü, ñ, …) the default-layout bias runs the other way: someone in Germany who switched to
US can't easily type ü, but is still counted on German. The weighted numbers for those characters are optimistic.

## Regenerating

The raw inputs are committed as compact snapshots in `scripts/usage/sources/`, so the weights can be rebuilt and
reviewed offline:

```bash
npm run data:usage
```

To refresh the snapshots from the network (about 450 requests to StatCounter, a few minutes):

```bash
npm run data:usage:fetch
```

Versions are pinned in `scripts/usage/fetch-sources.ts` (CLDR release, Debian tag, StatCounter year); the 1.1 % is a
constant in `scripts/usage/build.ts`.

## Attribution

- World Bank, World Development Indicators (CC BY 4.0).
- StatCounter Global Stats, gs.statcounter.com (CC BY-SA 3.0).
- Unicode CLDR, © Unicode, Inc. (Unicode License v3).
- Microsoft Learn, *Default input profiles (input locales) in Windows*.
- Debian console-setup, `keyboard-configuration.config` (only the locale → layout mapping is used).
- V. Dhakal, A. M. Feit, P. O. Kristensson, A. Oulasvirta. *Observations on Typing from 136 Million Keystrokes.* CHI
  2018. [doi:10.1145/3173574.3174220](https://doi.org/10.1145/3173574.3174220). Only the published per-country layout
  shares are used; the data set is not redistributed.
