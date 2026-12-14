/**
 * Import Windows and macOS layouts from the Unicode CLDR keyboard repository.
 *
 * CLDR shipped hardware keyboard data (LDML keyboard XML, one file per layout)
 * up to release 43, under `keyboards/{windows,osx,und}`. Get it with:
 *
 *   git clone --depth 1 --branch release-43 --filter=blob:none --sparse \
 *     https://github.com/unicode-org/cldr ../cldr
 *   git -C ../cldr sparse-checkout set keyboards
 *
 * Then run:  npm run data:cldr -- ../cldr/keyboards
 *
 * Output: src/data/windows.json and src/data/macos.json
 */
import { readdirSync, readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { XMLParser } from 'fast-xml-parser';
import type {
  DeadKeyTable,
  KeyCode,
  KeyOutput,
  LayoutData,
  Level,
  Platform,
  PlatformBundle,
} from '../src/lib/model/types.ts';
import { ISO_TO_CODE, guessForm, isPrintable } from './lib/common.ts';
import { writeBundle } from './lib/write.ts';

const root = resolve(process.argv[2] ?? process.env.CLDR_KEYBOARDS_DIR ?? '../cldr/keyboards');
if (!existsSync(join(root, 'windows'))) {
  console.error(`CLDR keyboards directory not found at ${root}. See the header of this script.`);
  process.exit(1);
}

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '',
  processEntities: true,
  trimValues: false,
  parseAttributeValue: false,
  isArray: (name) => ['keyMap', 'map', 'transform', 'transforms', 'name'].includes(name),
});

/** CLDR escapes: `\u{22}` or `\u{1F600 301}` (space-separated code points). */
function unescape(s: string): string {
  return s.replace(/\\u\{([0-9a-fA-F ]+)\}/g, (_m, hex: string) =>
    hex
      .trim()
      .split(/\s+/)
      .map((h) => String.fromCodePoint(parseInt(h, 16)))
      .join(''),
  );
}

type Mod = 'shift' | 'alt';

/**
 * Turn a CLDR `modifiers` attribute into the text levels it reaches.
 * The attribute is a space separated list of alternatives; each alternative is
 * `+`-joined modifier names, with `?` marking "may or may not be held".
 * We keep only the combinations that type text: none, Shift, AltGr/Option and
 * AltGr/Option+Shift. Caps Lock, Ctrl and Cmd combinations are skipped.
 */
function levelsFor(modifiers: string | undefined, platform: Platform): Map<Level, number> {
  const out = new Map<Level, number>();
  if (!modifiers) return out.set(0, 0);
  for (const alt of modifiers.trim().split(/\s+/)) {
    const required = alt
      .split('+')
      .filter((m) => m && !m.endsWith('?'));
    const mods = new Set<Mod>();
    let ok = true;
    const has = (re: RegExp) => required.some((m) => re.test(m));
    const ctrl = has(/^ctrl[LR]?$/);
    const altKey = has(/^alt[LR]?$/);
    for (const m of required) {
      if (/^shift[LR]?$/.test(m)) mods.add('shift');
      else if (platform === 'macos' && /^opt[LR]?$/.test(m)) mods.add('alt');
      else if (platform === 'windows' && m === 'altR') mods.add('alt');
      else if (platform === 'windows' && ctrl && altKey && /^(alt[LR]?|ctrl[LR]?)$/.test(m)) mods.add('alt');
      else ok = false; // caps, cmd, plain ctrl, left alt alone...
    }
    if (!ok) continue;
    // Rank how "canonical" this alternative is: macOS layouts sometimes list odd
    // combinations such as right-Option + left-Shift under the plain Shift map.
    const sides = new Set(required.map((m) => m.slice(-1)).filter((c) => c === 'L' || c === 'R'));
    const rank = sides.size === 0 ? 0 : sides.size === 1 ? 1 : 2;
    const level = ((mods.has('shift') ? 1 : 0) + (mods.has('alt') ? 2 : 0)) as Level;
    out.set(level, Math.min(out.get(level) ?? 9, rank));
  }
  return out;
}

interface ParsedMap {
  code: KeyCode;
  to: string;
  noTransform: boolean;
}

function parseFile(path: string, platform: Platform, dirName: string) {
  const xml = parser.parse(readFileSync(path, 'utf8'));
  const kb = xml.keyboard;
  const localeFull: string = kb.locale; // e.g. de-BE-t-k0-windows-var
  const [locale = localeFull, ext = ''] = localeFull.split(/-t-k0-/);
  const variant = ext.split('-').slice(1).join('-'); // after "windows"/"osx"
  const name: string = unescape(kb.names?.name?.[0]?.value ?? localeFull);

  // Collect per level outputs. For each level, keyMaps are tried from the most
  // canonical modifier combination to the least; the first one defining a key wins.
  const levels: Partial<Record<KeyCode, (ParsedMap | null)[]>> = {};
  const candidates: { km: any; level: Level; rank: number; order: number }[] = [];
  (kb.keyMap ?? []).forEach((km: any, order: number) => {
    for (const [level, rank] of levelsFor(km.modifiers, platform)) candidates.push({ km, level, rank, order });
  });
  candidates.sort((a, b) => a.rank - b.rank || a.order - b.order);
  for (const { km, level } of candidates) {
    for (const m of km.map ?? []) {
      const code = ISO_TO_CODE[m.iso];
      if (!code) continue;
      const arr = (levels[code] ??= [null, null, null, null]);
      if (arr[level]) continue;
      arr[level] = { code, to: unescape(String(m.to ?? '')), noTransform: m.transform === 'no' };
    }
  }

  // Simple transforms are how CLDR expresses dead keys: "`a" → "à".
  const transforms: { from: string; to: string }[] = [];
  for (const ts of kb.transforms ?? []) {
    if (ts.type && ts.type !== 'simple') continue;
    for (const t of ts.transform ?? []) transforms.push({ from: unescape(String(t.from)), to: unescape(String(t.to)) });
  }
  const deadPrefixes = new Set<string>();
  for (const t of transforms) {
    // Only model one dead key followed by one character (the overwhelmingly common case).
    const chars = [...t.from];
    if (chars.length === 2) deadPrefixes.add(chars[0]!);
  }

  const keys: LayoutData['keys'] = {};
  const deadUsed = new Set<string>();
  for (const [code, arr] of Object.entries(levels) as [KeyCode, (ParsedMap | null)[]][]) {
    const outs: KeyOutput[] = arr.map((pm) => {
      if (!pm || !pm.to) return null;
      if (!pm.noTransform && deadPrefixes.has(pm.to)) {
        deadUsed.add(pm.to);
        return { d: pm.to };
      }
      return isPrintable(pm.to) ? pm.to : null;
    });
    while (outs.length && outs[outs.length - 1] === null) outs.pop();
    if (outs.length) keys[code] = outs;
  }

  const dead: DeadKeyTable = {};
  for (const t of transforms) {
    const [d, base, ...more] = [...t.from];
    if (!d || !base || more.length || !deadUsed.has(d) || !isPrintable(t.to)) continue;
    // A second press of a dead key is not a character press; skip those sequences.
    if (deadUsed.has(base)) continue;
    (dead[d] ??= { label: d, map: {} }).map[base] = t.to;
  }

  const id = `${platform}/${locale}${variant ? `-${variant}` : ''}`;
  const language = locale.split('-')[0]!;
  const layout: LayoutData = {
    id,
    platform,
    name,
    locale,
    languages: [language],
    form: guessForm(platform, locale, keys),
    keys,
    source: `CLDR release-43 keyboards/${dirName}/${path.split('/').pop()}`,
  };
  return { layout, dead };
}

function build(platform: Platform, dirs: string[], suffix: string): PlatformBundle {
  const bundle: PlatformBundle = { platform, generatedFrom: 'Unicode CLDR release-43', deadTables: {}, layouts: [] };
  const tableIds = new Map<string, string>();
  for (const dir of dirs) {
    const full = join(root, dir);
    for (const f of readdirSync(full).sort()) {
      if (!f.endsWith('.xml') || f.startsWith('_') || !f.includes(`-t-k0-${suffix}`)) continue;
      const { layout, dead } = parseFile(join(full, f), platform, dir);
      if (Object.keys(dead).length) {
        const sig = JSON.stringify(Object.entries(dead).sort());
        let tid = tableIds.get(sig);
        if (!tid) {
          tid = `t${tableIds.size + 1}`;
          tableIds.set(sig, tid);
          bundle.deadTables[tid] = dead;
        }
        layout.deadTable = tid;
      }
      if (bundle.layouts.some((l) => l.id === layout.id)) {
        console.warn(`duplicate id ${layout.id}, skipping ${f}`);
        continue;
      }
      bundle.layouts.push(layout);
    }
  }
  return bundle;
}

const outDir = resolve('src/data');
mkdirSync(outDir, { recursive: true });
for (const [platform, suffix] of [
  ['windows', 'windows'],
  ['macos', 'osx'],
] as const) {
  const bundle = build(platform, [suffix, 'und'], suffix);
  writeBundle(join(outDir, `${platform}.json`), bundle);
  console.log(`${platform}: ${bundle.layouts.length} layouts, ${Object.keys(bundle.deadTables).length} dead-key tables`);
}
