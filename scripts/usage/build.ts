/**
 * Estimate how many people use each layout, from the snapshots in
 * `scripts/usage/sources/` (see fetch-sources.ts), and write
 * `src/data/usage.json` plus a human-readable report.
 *
 * Model, per territory T (country), language L and platform P:
 *
 *   users(T)        = population(T) × internet%(T) × desktopShare(T)
 *   share(L | T)    = CLDR population share of the official languages of T
 *   share(P | T)    = StatCounter desktop OS share (Windows, macOS, Linux)
 *   layout(T, L, P) = the platform's own default for that locale:
 *                       Windows: Microsoft's default input profile table
 *                       Linux:   Debian's installer (keyboard-configuration)
 *                       macOS:   layout named for the locale (no public table)
 *
 * The default layout gets (1 − ALT_SHARE) of those users; the rest is spread
 * evenly over the other layouts for language L on P (Dvorak, "extended",
 * legacy, …). Full rationale and limitations: docs/usage-weighting.md.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { LayoutData, Platform, PlatformBundle } from '../../src/lib/model/types.ts';
import type { UsageData } from '../../src/lib/data/usage.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SRC = join(ROOT, 'scripts', 'usage', 'sources');

/**
 * Share of a language's users who use some layout other than their platform's
 * default. From the 136M Keystrokes data set (Dhakal et al., CHI 2018): of the
 * 122,708 participants in the US, UK, Canada and Australia typing on a
 * physical keyboard, 1.1 % reported a layout other than QWERTY (QWERTZ,
 * AZERTY or Dvorak). See docs/usage-weighting.md.
 */
export const ALT_SHARE = 0.011;

/** CLDR official statuses that count as "a language this country computes in". */
const OFFICIAL = new Set(['official', 'de_facto_official', 'official_regional']);

/**
 * Windows keyboards whose display name in Microsoft's table differs from the
 * CLDR name, keyed by KLID (the part after the colon). Only exact equivalents.
 */
const WINDOWS_KLID_ALIAS: Record<string, string> = {
  '0000042C': 'windows/az', // Azerbaijani Latin = "Azeri Latin"
  '0000082C': 'windows/az-Cyrl', // Azerbaijani Cyrillic = "Azeri Cyrillic"
  '00000445': 'windows/bn-qwerty', // Bangla = "Bengali"
  '00020445': 'windows/bn', // Bangla - INSCRIPT = "Bengali - INSCRIPT"
  '0001042F': 'windows/mk', // Macedonian - Standard = "Macedonian (FYROM) - Standard"
};

/**
 * Input method editors type on top of an underlying keyboard; CLDR records
 * that keyboard as its own layout. The IME is identified by its language.
 * Vietnamese Telex is typed on the US keyboard.
 */
const WINDOWS_IME_LAYOUT: Record<string, string> = {
  'zh-CN': 'windows/zh',
  'zh-TW': 'windows/zh-Hant',
  'ja-JP': 'windows/ja',
  'ko-KR': 'windows/ko',
  'vi-VN': 'windows/en',
};

// ---------------------------------------------------------------------------

interface Snapshot<T> {
  data: T;
  source: string;
  retrieved: string;
  url?: string;
  urls?: string[];
  license?: string;
}

const read = <T>(name: string): Snapshot<T> => JSON.parse(readFileSync(join(SRC, name), 'utf8'));

type Cldr = Record<string, { population: number; languages: { tag: string; populationPercent: number; writingPercent?: number; officialStatus?: string }[] }>;
type WorldBank = Record<string, { name: string; population?: number; internetPercent?: number; internetYear?: number }>;
type StatCounter = Record<string, { os: Record<string, number>; platform: Record<string, number> }>;
type WinRow = { name: string; primary: WinProfile[]; secondary: WinProfile[] };
type WinProfile = { tag: string; keyboard: string; id: string };
type DebianCase = { patterns: string[]; layout: string; variant: string };

const cldr = read<Cldr>('cldr-territory-info.json');
const wb = read<WorldBank>('worldbank.json');
const sc = read<StatCounter>('statcounter.json');
const win = read<WinRow[]>('windows-input-locales.json');
const deb = read<DebianCase[]>('debian-locale-layouts.json');

const layouts: LayoutData[] = (['windows', 'macos', 'linux'] as Platform[]).flatMap(
  (p) => (JSON.parse(readFileSync(join(ROOT, 'src', 'data', `${p}.json`), 'utf8')) as PlatformBundle).layouts,
);
const byId = new Map(layouts.map((l) => [l.id, l]));

const langName = new Intl.DisplayNames('en', { type: 'language', languageDisplay: 'standard' });
const dn = (tag: string) => {
  try {
    return langName.of(tag) ?? tag;
  } catch {
    return tag;
  }
};
const baseLang = (tag: string) => tag.split('-')[0]!;

/** True when a layout types the Latin alphabet on its base/Shift levels. */
function isLatin(l: LayoutData): boolean {
  let n = 0;
  for (const outs of Object.values(l.keys)) {
    for (const o of outs?.slice(0, 2) ?? []) if (typeof o === 'string' && /^[a-z]$/i.test(o)) n++;
  }
  return n >= 40;
}

// ---- Windows ----------------------------------------------------------------

const winByName = new Map<string, string>();
for (const l of layouts) if (l.platform === 'windows') winByName.set(norm(l.name), winByName.get(norm(l.name)) ?? l.id);
function norm(s: string) {
  return s.toLowerCase().replace(/[’`]/g, "'").trim();
}

function winLayout(p: WinProfile): string | undefined {
  const klid = p.id.split(':')[1] ?? '';
  if (klid.startsWith('{')) return WINDOWS_IME_LAYOUT[p.tag];
  return WINDOWS_KLID_ALIAS[klid] ?? winByName.get(norm(p.keyboard));
}

const regionName = new Intl.DisplayNames('en', { type: 'region' });

/**
 * The row of Microsoft's table for language `lang` in territory `t`. Rows are
 * keyed by display name ("German (Switzerland)"); Microsoft's language names
 * sometimes differ from ICU's ("Kiswahili", "isiZulu", "Bengali (India)").
 */
function windowsRow(lang: string, t: string): WinRow | undefined {
  const full = `${lang}-${t}`;
  const base = baseLang(lang);
  const rows = win.data;
  // Microsoft names a language's default region with the bare language name ("German", "Kiswahili").
  const bareRows = rows.filter((r) => !r.name.includes('(') && r.primary[0] && baseLang(r.primary[0].tag.toLowerCase()) === base);
  // ICU's names first: other languages typed with this one's keyboard also have bare rows ("Bodo" → hi-IN).
  const langNames = [...new Set([dn(lang), dn(base), ...bareRows.map((r) => r.name)])];
  const pick = (ok: (r: WinRow, name: string) => boolean) => {
    for (const n of langNames) {
      const r = rows.find((x) => ok(x, n));
      if (r) return r;
    }
    return undefined;
  };
  const byName =
    rows.find((r) => r.name === dn(full)) ?? pick((r, n) => r.name === `${n} (${regionName.of(t)})`);
  if (byName) return byName;
  const bare = pick((r, n) => r.name === n && !!r.primary[0] && regionOf(r.primary[0].tag) === t);
  if (bare) return bare;
  const tags = [full.toLowerCase(), `${base}-${t}`.toLowerCase()];
  const byTag = rows.filter((r) => r.primary[0] && tags.includes(r.primary[0].tag.toLowerCase()));
  if (byTag.length) return byTag.find((r) => langNames.some((n) => r.name.startsWith(n))) ?? byTag[0];
  // No row for this locale: Windows falls back to the language's default (English in Nigeria → US).
  return pick((r, n) => r.name === n);
}

function regionOf(tag: string): string | undefined {
  return tag.split(/[-_]/).find((p) => /^[A-Z]{2}$/.test(p));
}

// ---- Linux -------------------------------------------------------------------

function globToRegExp(g: string): RegExp {
  return new RegExp('^' + g.replace(/[.+^${}()|\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$');
}
const debCases = deb.data.map((c) => ({ ...c, res: c.patterns.map(globToRegExp) }));

function linuxIds(lang: string, t: string): { primary?: string; pair?: string } {
  const locale = `${baseLang(lang)}_${t}.UTF-8`;
  const c = debCases.find((x) => x.res.some((r) => r.test(locale)));
  if (!c) return {};
  const ls = c.layout.split(',');
  const vs = c.variant.split(',');
  const groups = ls.map((l, i) => {
    const v = vs[i] ?? '';
    const id = v && byId.has(`linux/${l}-${v}`) ? `linux/${l}-${v}` : `linux/${l}`;
    return byId.has(id) ? id : undefined;
  });
  const primary = groups.find((g, i) => g && ls[i] !== 'us') ?? groups[0];
  const pair = primary !== 'linux/us' && ls.includes('us') ? 'linux/us' : undefined;
  return { primary, pair };
}

// ---- macOS -------------------------------------------------------------------

function macId(lang: string, t: string, windowsPrimary?: string): string | undefined {
  const exact = `macos/${lang}-${t}`;
  if (byId.get(exact)?.locale === `${lang}-${t}`) return exact;
  if (byId.has(`macos/${lang}`) && new Intl.Locale(lang).maximize().region === t) return `macos/${lang}`;
  // Where Windows defaults to the US arrangement (alone or under an IME), so does the Mac ("U.S." / "ABC").
  const w = windowsPrimary && byId.get(windowsPrimary);
  if (w && (w.id === 'windows/en' || / - US$/.test(w.name))) return 'macos/en';
  return undefined;
}

const US_LAYOUT: Record<Platform, string> = { windows: 'windows/en', macos: 'macos/en', linux: 'linux/us' };

// ---- Build ---------------------------------------------------------------------

interface Assignment {
  t: string;
  lang: string;
  platform: Platform;
  users: number;
  layout?: string;
  pair?: string;
}

const assignments: Assignment[] = [];
const ww = sc.data.ww!;
let worldUsers = 0;
let chromeOsUsers = 0;

function osShares(os: Record<string, number>) {
  const w = os.Windows ?? 0;
  const m = (os['OS X'] ?? 0) + (os.macOS ?? 0);
  const l = os.Linux ?? 0;
  const sum = w + m + l;
  return { shares: { windows: w / sum, macos: m / sum, linux: l / sum } as Record<Platform, number>, chrome: (os['Chrome OS'] ?? 0) / 100 };
}

for (const [t, info] of Object.entries(wb.data)) {
  if (!info.population || info.internetPercent === undefined) continue;
  const stats = sc.data[t] ?? ww;
  const p = stats.platform;
  const desktop = (p.Desktop ?? 0) / ((p.Desktop ?? 0) + (p.Mobile ?? 0) + (p.Tablet ?? 0) || 1);
  const users = info.population * (info.internetPercent / 100) * desktop;
  const { shares, chrome } = osShares(Object.values(stats.os).some((v) => v > 0) ? stats.os : ww.os);
  worldUsers += users;
  chromeOsUsers += users * chrome;

  const terr = cldr.data[t];
  if (!terr) continue;
  const weight = (l: Cldr[string]['languages'][number]) => l.populationPercent * ((l.writingPercent ?? 100) / 100);
  let langs = terr.languages.filter((l) => l.officialStatus && OFFICIAL.has(l.officialStatus));
  if (!langs.length) langs = [...terr.languages].sort((a, b) => weight(b) - weight(a)).slice(0, 1);
  // CLDR lists a script-specific entry next to its language (iu + iu-Latn, yue + yue-Hans); keep the most specific per language once.
  const seen = new Set<string>();
  langs = langs.filter((l) => !seen.has(baseLang(l.tag)) && seen.add(baseLang(l.tag)));
  const total = langs.reduce((s, l) => s + weight(l), 0);
  if (!total) continue;

  for (const l of langs) {
    const share = weight(l) / total;
    const row = windowsRow(l.tag, t);
    const winPrimary = row?.primary[0] && winLayout(row.primary[0]);
    // Only a non-Latin layout gets a partner to switch to; two Latin layouts (Swiss German + Swiss French) are alternatives.
    const nonLatin = (id?: string) => !!id && !isLatin(byId.get(id)!);
    const winPair = nonLatin(winPrimary) ? row?.secondary.map(winLayout).find((id) => id && isLatin(byId.get(id)!)) : undefined;
    const lin = linuxIds(l.tag, t);
    const ids: Record<Platform, { layout?: string; pair?: string }> = {
      windows: { layout: winPrimary, pair: winPair },
      macos: { layout: macId(l.tag, t, winPrimary) },
      linux: { layout: lin.primary, pair: nonLatin(lin.primary) ? lin.pair : undefined },
    };
    for (const platform of ['windows', 'macos', 'linux'] as Platform[]) {
      const u = users * (1 - chrome) * share * shares[platform];
      if (!(u > 0)) continue;
      assignments.push({ t, lang: l.tag, platform, users: u, ...ids[platform] });
    }
  }
}

// `npm run data:usage -- CH IN` prints how those territories were assigned.
for (const t of process.argv.slice(2)) {
  for (const a of assignments.filter((x) => x.t === t)) {
    console.log(`${t} ${a.lang.padEnd(8)} ${a.platform.padEnd(8)} ${(a.users / 1e6).toFixed(2).padStart(8)} M → ${a.layout ?? '(none)'}${a.pair ? ` + ${a.pair}` : ''}`);
  }
}

// Every layout that is nobody's default is an alternative for its language on its platform, and shares ALT_SHARE
// of that language's users. A layout made for one country (its locale names a region: `en-GB` "UK Extended",
// `linux/us-dvorak` = en-US) is an alternative only there.
const defaults = new Set(assignments.map((a) => a.layout).filter(Boolean) as string[]);
const alternatives = new Map<string, { id: string; region?: string }[]>();
for (const l of layouts) {
  if (defaults.has(l.id)) continue;
  for (const lang of l.languages) {
    const k = `${l.platform}|${lang}`;
    alternatives.set(k, [...(alternatives.get(k) ?? []), { id: l.id, region: regionOf(l.locale) }]);
  }
}

const users = new Map<string, number>();
const add = (id: string, u: number) => users.set(id, (users.get(id) ?? 0) + u);
const pairs = new Map<string, string>();
let unassigned = 0;
const unassignedBy = new Map<string, number>();
for (const a of assignments) {
  if (!a.layout) {
    unassigned += a.users;
    const k = `${a.platform} ${a.lang}-${a.t}`;
    unassignedBy.set(k, (unassignedBy.get(k) ?? 0) + a.users);
    continue;
  }
  const alts = (alternatives.get(`${a.platform}|${baseLang(a.lang)}`) ?? []).filter((x) => !x.region || x.region === a.t).map((x) => x.id);
  const altShare = alts.length ? ALT_SHARE : 0;
  add(a.layout, a.users * (1 - altShare));
  for (const id of alts) add(id, (a.users * altShare) / alts.length);
  if (a.pair && !pairs.has(a.layout)) pairs.set(a.layout, a.pair);
}

// Non-Latin layouts that are nobody's default still come with a Latin layout to switch to: assume the platform's US layout.
for (const l of layouts) {
  if (!pairs.has(l.id) && !isLatin(l)) pairs.set(l.id, US_LAYOUT[l.platform]);
}

const assigned = [...users.values()].reduce((s, u) => s + u, 0);
const out: UsageData = {
  about:
    'Estimated desktop/laptop internet users per layout. Generated by scripts/usage/build.ts; method and sources in docs/usage-weighting.md.',
  totalUsers: Math.round(worldUsers),
  assignedUsers: Math.round(assigned),
  altShare: ALT_SHARE,
  sources: [cldr, wb, sc, win, deb].map((s) => ({ source: s.source, url: s.url ?? s.urls?.[0] ?? '', retrieved: s.retrieved, ...(s.license ? { license: s.license } : {}) })),
  layouts: Object.fromEntries(
    layouts
      .map((l) => l.id)
      .sort()
      .map((id) => {
        const u = Math.round(users.get(id) ?? 0);
        const pair = pairs.get(id);
        return [id, pair ? { users: u, pair } : { users: u }];
      }),
  ),
};
writeFileSync(join(ROOT, 'src', 'data', 'usage.json'), JSON.stringify(out, null, 0).replace(/\],"/g, '],\n"').replace(/\},"/g, '},\n"') + '\n');

// ---- Report ----------------------------------------------------------------------

const fmt = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)} M` : n >= 1e3 ? `${(n / 1e3).toFixed(0)} k` : n.toFixed(0));
const pct = (n: number, d: number) => `${((100 * n) / d).toFixed(2)} %`;
const lines: string[] = [];
lines.push('# Usage weights: generated report', '');
lines.push('Generated by `npm run data:usage` from the snapshots in `scripts/usage/sources/`. Do not edit by hand.', '');
lines.push(`- Estimated desktop/laptop internet users, worldwide: **${fmt(worldUsers)}**`);
lines.push(`- Of those on ChromeOS (no layout data here, left out): ${fmt(chromeOsUsers)} (${pct(chromeOsUsers, worldUsers)})`);
lines.push(`- Assigned to a layout in this data set: **${fmt(assigned)}** (${pct(assigned, worldUsers)})`);
lines.push(`- Locale has no matching layout in this data set: ${fmt(unassigned)} (${pct(unassigned, worldUsers)})`, '');
for (const platform of ['windows', 'macos', 'linux'] as Platform[]) {
  const pu = [...users].filter(([id]) => byId.get(id)!.platform === platform);
  const tot = pu.reduce((s, [, u]) => s + u, 0);
  const zero = layouts.filter((l) => l.platform === platform && !(users.get(l.id) ?? 0)).length;
  lines.push(`## ${platform}: top layouts`, '');
  lines.push(`${fmt(tot)} users; ${zero} layouts have no estimated users (no country defaults to them and their language has no official status anywhere).`, '');
  lines.push('| Layout | Id | Users | Share of platform | Share of all |', '| --- | --- | ---: | ---: | ---: |');
  for (const [id, u] of pu.sort((a, b) => b[1] - a[1]).slice(0, 25)) {
    lines.push(`| ${byId.get(id)!.name} | \`${id}\` | ${fmt(u)} | ${pct(u, tot)} | ${pct(u, assigned)} |`);
  }
  lines.push('');
}
lines.push('## Largest unassigned locales', '');
lines.push('| Platform, locale | Users |', '| --- | ---: |');
for (const [k, u] of [...unassignedBy].sort((a, b) => b[1] - a[1]).slice(0, 30)) lines.push(`| ${k} | ${fmt(u)} |`);
lines.push('');
writeFileSync(join(ROOT, 'docs', 'usage-report.md'), lines.join('\n'));
console.log(`assigned ${fmt(assigned)} of ${fmt(worldUsers)}; unassigned ${fmt(unassigned)}; wrote src/data/usage.json, docs/usage-report.md`);
