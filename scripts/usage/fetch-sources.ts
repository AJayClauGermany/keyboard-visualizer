/**
 * Download the public data sets behind the usage weights and store compact,
 * reviewable snapshots in `scripts/usage/sources/`. `build.ts` turns those
 * snapshots into `src/data/usage.json` without touching the network, so the
 * weights are reproducible from what is committed.
 *
 *   npm run data:usage:fetch          # refresh the snapshots (network)
 *   npm run data:usage                # rebuild src/data/usage.json (offline)
 *
 * See docs/usage-weighting.md for what each source is used for and why.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { XMLParser } from 'fast-xml-parser';

const OUT = join(dirname(fileURLToPath(import.meta.url)), 'sources');

/** Pinned versions, so a refresh is a deliberate change. */
export const CLDR_TAG = 'release-49';
export const DEBIAN_TAG = 'debian/1.216';
export const STATCOUNTER_YEAR = 2025;

const URLS = {
  cldr: `https://raw.githubusercontent.com/unicode-org/cldr/${CLDR_TAG}/common/supplemental/supplementalData.xml`,
  wbCountries: 'https://api.worldbank.org/v2/country?format=json&per_page=400',
  wbIndicator: (id: string) => `https://api.worldbank.org/v2/country/all/indicator/${id}?format=json&per_page=20000&mrnev=1`,
  windows:
    'https://learn.microsoft.com/en-us/windows-hardware/manufacture/desktop/default-input-locales-for-windows-language-packs?view=windows-11',
  debian: `https://salsa.debian.org/installer-team/console-setup/-/raw/${DEBIAN_TAG}/debian/keyboard-configuration.config`,
  statcounter: (stat: 'os_combined' | 'comparison', device: string, region: string) =>
    `https://gs.statcounter.com/chart.php?device_hidden=${encodeURIComponent(device)}&statType_hidden=${stat}` +
    `&region_hidden=${region}&granularity=yearly&fromInt=${STATCOUNTER_YEAR}&toInt=${STATCOUNTER_YEAR}` +
    `&fromYear=${STATCOUNTER_YEAR}&toYear=${STATCOUNTER_YEAR}&csv=1`,
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function get(url: string, tries = 4): Promise<string> {
  for (let i = 0; ; i++) {
    try {
      const res = await fetch(url, { headers: { 'user-agent': 'keyboard-visualizer data importer' } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.text();
    } catch (e) {
      if (i + 1 >= tries) throw new Error(`${url}: ${e}`);
      await sleep(1000 * 2 ** i);
    }
  }
}

function write(name: string, meta: Record<string, unknown>, data: unknown) {
  mkdirSync(OUT, { recursive: true });
  const body = JSON.stringify({ ...meta, retrieved: new Date().toISOString().slice(0, 10), data }, null, 1);
  writeFileSync(join(OUT, name), body + '\n');
  console.log(`wrote sources/${name}`);
}

// ---------------------------------------------------------------------------
// CLDR territory info: population share of each language per territory.

export interface CldrLanguage {
  /** CLDR language tag, underscores replaced with hyphens (e.g. `sr-Latn`). */
  tag: string;
  populationPercent: number;
  writingPercent?: number;
  officialStatus?: string;
}

async function fetchCldr() {
  const xml = await get(URLS.cldr);
  const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '', isArray: (n) => n === 'territory' || n === 'languagePopulation' });
  const doc = parser.parse(xml);
  const out: Record<string, { population: number; literacyPercent: number; languages: CldrLanguage[] }> = {};
  for (const t of doc.supplementalData.territoryInfo.territory) {
    out[t.type] = {
      population: Number(t.population),
      literacyPercent: Number(t.literacyPercent),
      languages: (t.languagePopulation ?? []).map((l: Record<string, string>) => ({
        tag: l.type!.replace(/_/g, '-'),
        populationPercent: Number(l.populationPercent),
        ...(l.writingPercent ? { writingPercent: Number(l.writingPercent) } : {}),
        ...(l.officialStatus ? { officialStatus: l.officialStatus } : {}),
      })),
    };
  }
  write('cldr-territory-info.json', { source: URLS.cldr }, out);
}

// ---------------------------------------------------------------------------
// World Bank: population and share of the population using the internet.

async function fetchWorldBank(): Promise<string[]> {
  const [, countries] = JSON.parse(await get(URLS.wbCountries)) as [unknown, { id: string; iso2Code: string; name: string; region: { value: string } }[]];
  const real = countries.filter((c) => c.region.value !== 'Aggregates' && /^[A-Z]{2}$/.test(c.iso2Code));
  const iso3to2 = new Map(real.map((c) => [c.id, c.iso2Code]));
  const ind = async (id: string) => {
    const [, rows] = JSON.parse(await get(URLS.wbIndicator(id))) as [unknown, { countryiso3code: string; date: string; value: number | null }[]];
    const m = new Map<string, { value: number; year: number }>();
    for (const r of rows ?? []) {
      const iso2 = iso3to2.get(r.countryiso3code);
      if (iso2 && r.value !== null) m.set(iso2, { value: r.value, year: Number(r.date) });
    }
    return m;
  };
  const pop = await ind('SP.POP.TOTL');
  const net = await ind('IT.NET.USER.ZS');
  const out: Record<string, { name: string; population?: number; populationYear?: number; internetPercent?: number; internetYear?: number }> = {};
  for (const c of real) {
    const p = pop.get(c.iso2Code);
    const n = net.get(c.iso2Code);
    out[c.iso2Code] = {
      name: c.name,
      ...(p ? { population: p.value, populationYear: p.year } : {}),
      ...(n ? { internetPercent: n.value, internetYear: n.year } : {}),
    };
  }
  write(
    'worldbank.json',
    {
      source: 'World Bank World Development Indicators: SP.POP.TOTL (population), IT.NET.USER.ZS (individuals using the internet, % of population); most recent non-empty value',
      license: 'CC BY 4.0',
      urls: [URLS.wbIndicator('SP.POP.TOTL'), URLS.wbIndicator('IT.NET.USER.ZS')],
    },
    out,
  );
  return real.map((c) => c.iso2Code);
}

// ---------------------------------------------------------------------------
// StatCounter: desktop OS share and desktop share of page views, per country.

function parseStatCounterCsv(csv: string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const line of csv.trim().split('\n').slice(1)) {
    const m = /^"([^"]*)",([\d.]+)/.exec(line.trim());
    if (m) out[m[1]!] = Number(m[2]);
  }
  return out;
}

async function fetchStatCounter(countries: string[]) {
  const one = async (region: string) => {
    const os = parseStatCounterCsv(await get(URLS.statcounter('os_combined', 'desktop', region)));
    await sleep(250);
    const platform = parseStatCounterCsv(await get(URLS.statcounter('comparison', 'desktop+mobile+tablet', region)));
    await sleep(250);
    return { os, platform };
  };
  const out: Record<string, { os: Record<string, number>; platform: Record<string, number> }> = {};
  out.ww = await one('ww');
  for (const [i, c] of countries.entries()) {
    const r = await one(c);
    if (Object.values(r.os).some((v) => v > 0)) out[c] = r;
    if (i % 20 === 0) console.log(`statcounter ${i}/${countries.length}`);
  }
  write(
    'statcounter.json',
    {
      source: `StatCounter Global Stats, ${STATCOUNTER_YEAR} yearly: desktop OS market share and desktop vs mobile vs tablet share of page views, per country ("ww" = worldwide)`,
      license: 'CC BY-SA 3.0 (attribution: StatCounter Global Stats, gs.statcounter.com)',
      url: URLS.statcounter('os_combined', 'desktop', 'ww'),
    },
    out,
  );
}

// ---------------------------------------------------------------------------
// Microsoft: the keyboard Windows sets up for each language/region.

export interface WindowsProfile {
  tag: string;
  keyboard: string;
  /** `LANGID:KLID`, or the IME's GUIDs. */
  id: string;
}

export function parseWindowsTable(html: string) {
  const table = html.slice(html.indexOf('id="input-locales"'));
  const rows: { name: string; primary: WindowsProfile[]; secondary: WindowsProfile[] }[] = [];
  const text = (s: string) =>
    s
      .replace(/<[^>]+>/g, '')
      .replace(/&amp;/g, '&')
      .replace(/&#39;/g, "'")
      .replace(/&quot;/g, '"')
      .replace(/\s+/g, ' ')
      .trim();
  const profiles = (cell: string): WindowsProfile[] => {
    const out: WindowsProfile[] = [];
    const re = /([A-Za-z]{2,3}(?:[-_][A-Za-z0-9]+)*): (.+?) \(([0-9A-Fa-f]{4}:[^)]*)\)/g;
    for (const m of text(cell).matchAll(re)) {
      out.push({ tag: m[1]!, keyboard: m[2]!.replace(/ keyboard$/, ''), id: m[3]! });
    }
    return out;
  };
  for (const m of table.matchAll(/<tr>\s*<td>([\s\S]*?)<\/td>\s*<td>([\s\S]*?)<\/td>\s*<td>([\s\S]*?)<\/td>\s*<\/tr>/g)) {
    rows.push({ name: text(m[1]!), primary: profiles(m[2]!), secondary: profiles(m[3]!) });
  }
  return rows;
}

async function fetchWindows() {
  const rows = parseWindowsTable(await get(URLS.windows));
  if (rows.length < 150) throw new Error(`Windows input locale table: only ${rows.length} rows parsed`);
  write(
    'windows-input-locales.json',
    { source: 'Microsoft Learn, "Default input profiles (input locales) in Windows"', url: URLS.windows },
    rows,
  );
}

// ---------------------------------------------------------------------------
// Debian: the XKB layout the installer picks for a locale.

export function parseDebianCases(script: string) {
  const start = script.indexOf('case "$locale" in');
  const end = script.indexOf('\nesac', start);
  if (start < 0 || end < 0) throw new Error('locale case block not found');
  const block = script.slice(start, end).split('\n').slice(1);
  const out: { patterns: string[]; layout: string; variant: string }[] = [];
  let cur: { patterns: string[]; layout: string; variant: string } | null = null;
  for (const raw of block) {
    const line = raw.replace(/#.*$/, '').trim();
    if (!line) continue;
    const pat = /^([^=]+)\)$/.exec(line);
    if (pat) {
      cur = { patterns: pat[1]!.split('|').map((p) => p.trim().replace(/\\/g, '')), layout: '', variant: '' };
      continue;
    }
    if (!cur) continue;
    const kv = /^XKB(LAYOUT|VARIANT)=(\S*)/.exec(line);
    if (kv) cur[kv[1] === 'LAYOUT' ? 'layout' : 'variant'] = kv[2]!;
    if (line === ';;') {
      out.push(cur);
      cur = null;
    }
  }
  return out;
}

async function fetchDebian() {
  const cases = parseDebianCases(await get(URLS.debian));
  write(
    'debian-locale-layouts.json',
    {
      source: `Debian console-setup ${DEBIAN_TAG}, debian/keyboard-configuration.config: default XKB layout per locale (shell case patterns, first match wins)`,
      url: URLS.debian,
    },
    cases,
  );
}

const only = new Set(process.argv.slice(2));
const want = (k: string) => only.size === 0 || only.has(k);
if (want('cldr')) await fetchCldr();
if (want('windows')) await fetchWindows();
if (want('debian')) await fetchDebian();
if (want('worldbank') || want('statcounter')) {
  const countries = await fetchWorldBank();
  if (want('statcounter')) await fetchStatCounter(countries);
}
