/**
 * The analysis engine: given a layout and a physical board, work out every way
 * to type a character and how much effort each way takes.
 */
import { codesFor, geometryByCode, getGeometry, type KeyGeom } from '../model/geometry';
import {
  isDead,
  type DeadKeyTable,
  type KeyCode,
  type LayoutData,
  type Level,
  type PhysicalForm,
  type Platform,
} from '../model/types';

/** One key press, with the modifiers needed to reach `level`. */
export interface Stroke {
  code: KeyCode;
  level: Level;
  /** What the press shows on the key: a character, or a dead key's label. */
  output: string;
  dead: boolean;
}

/**
 * How a character is reached, from easiest to hardest. A way's method is the
 * hardest step it needs.
 */
export type Method = 'direct' | 'shift' | 'alt' | 'alt-shift' | 'dead' | 'decomposed' | 'switch' | 'unavailable';

export const METHOD_ORDER: Method[] = ['direct', 'shift', 'alt', 'alt-shift', 'dead', 'decomposed', 'switch', 'unavailable'];

export function methodLabel(m: Method, platform: Platform): string {
  const alt = platform === 'macos' ? 'Option' : 'AltGr';
  switch (m) {
    case 'direct':
      return 'Direct';
    case 'shift':
      return 'Shift';
    case 'alt':
      return alt;
    case 'alt-shift':
      return `${alt}+Shift`;
    case 'dead':
      return 'Dead key';
    case 'decomposed':
      return 'Combining';
    case 'switch':
      return 'Layout switch';
    case 'unavailable':
      return 'Not on layout';
  }
}

export interface Way {
  strokes: Stroke[];
  method: Method;
  /** Total effort; lower is easier. */
  cost: number;
  /** Set when the strokes are typed on the paired layout, after switching to it. */
  via?: CompiledLayout;
}

export interface CharResult {
  char: string;
  ways: Way[];
  /** Cheapest way, if any. */
  best?: Way;
  method: Method;
  cost: number;
}

/** Extra effort for holding modifiers, per platform. */
export const MODIFIER_COST: Record<Platform, Record<Level, number>> = {
  // AltGr is a single right-thumb key; Shift is the opposite pinky.
  windows: { 0: 0, 1: 1.0, 2: 1.5, 3: 2.6 },
  linux: { 0: 0, 1: 1.0, 2: 1.5, 3: 2.6 },
  // Option is on both sides of the space bar, so it is slightly easier to chord.
  macos: { 0: 0, 1: 1.0, 2: 1.3, 3: 2.4 },
};

/** Penalty for having to plan a two-press sequence (dead key, then base). */
export const SEQUENCE_COST = 0.75;

/** Penalty for switching to the paired layout and back (e.g. Win+Space twice). */
export const SWITCH_COST = 2.5;

/** Unicode code point label, e.g. `U+00E9`. */
export function codePoints(s: string): string {
  return [...s].map((c) => 'U+' + c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')).join(' ');
}

/** Split text into user-perceived characters (NFC normalised), dropping whitespace other than space. */
export function splitChars(text: string, unique = true): string[] {
  const norm = text.normalize('NFC');
  const seg = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
  const out: string[] = [];
  const seen = new Set<string>();
  for (const { segment } of seg.segment(norm)) {
    if (/^\s$/.test(segment) && segment !== ' ') continue;
    if (unique && seen.has(segment)) continue;
    seen.add(segment);
    out.push(segment);
  }
  return out;
}

const LEVEL_METHOD: Record<Level, Method> = { 0: 'direct', 1: 'shift', 2: 'alt', 3: 'alt-shift' };

function worst(a: Method, b: Method): Method {
  return METHOD_ORDER.indexOf(a) >= METHOD_ORDER.indexOf(b) ? a : b;
}

/** A layout prepared for fast lookups on a specific physical board. */
export class CompiledLayout {
  readonly layout: LayoutData;
  readonly form: PhysicalForm;
  readonly dead: DeadKeyTable;
  readonly geometry: Map<KeyCode, KeyGeom>;
  /** text → presses that type it directly */
  private readonly direct = new Map<string, Stroke[]>();
  /** dead key id → presses that activate it */
  private readonly deadStrokes = new Map<string, Stroke[]>();
  /** result text → [dead id, base text] pairs that produce it */
  private readonly composed = new Map<string, [string, string][]>();
  private readonly cache = new Map<string, CharResult>();
  /**
   * Layout to switch to for characters this one cannot type: the Latin layout
   * installed next to a non-Latin one (e.g. US next to Russian).
   */
  readonly fallback?: CompiledLayout;

  constructor(layout: LayoutData, deadTables: Record<string, DeadKeyTable>, form?: PhysicalForm, fallback?: CompiledLayout) {
    this.layout = layout;
    this.fallback = fallback;
    this.form = form ?? layout.form;
    this.dead = (layout.deadTable && deadTables[layout.deadTable]) || {};
    this.geometry = geometryByCode(getGeometry(this.form, layout.platform));
    const present = codesFor(this.form, layout.platform);
    for (const [code, outs] of Object.entries(layout.keys) as [KeyCode, LayoutData['keys'][KeyCode]][]) {
      if (!present.has(code) || !outs) continue;
      outs.forEach((o, level) => {
        if (o === null || o === undefined) return;
        if (isDead(o)) {
          const label = this.dead[o.d]?.label ?? o.d;
          push(this.deadStrokes, o.d, { code, level: level as Level, output: label, dead: true });
        } else {
          push(this.direct, o, { code, level: level as Level, output: o, dead: false });
        }
      });
    }
    for (const [id, def] of Object.entries(this.dead)) {
      if (!this.deadStrokes.has(id)) continue;
      for (const [base, result] of Object.entries(def.map)) {
        const list = this.composed.get(result) ?? [];
        list.push([id, base]);
        this.composed.set(result, list);
      }
    }
  }

  get platform(): Platform {
    return this.layout.platform;
  }

  strokeCost(s: Stroke): number {
    const effort = this.geometry.get(s.code)?.effort ?? 2;
    return effort + MODIFIER_COST[this.platform][s.level];
  }

  private single(s: Stroke): Way {
    return { strokes: [s], method: LEVEL_METHOD[s.level], cost: this.strokeCost(s) };
  }

  /** Every way to type `char`, cheapest first. */
  waysToType(char: string): Way[] {
    const ways: Way[] = [];
    for (const s of this.direct.get(char) ?? []) ways.push(this.single(s));
    for (const [id, base] of this.composed.get(char) ?? []) {
      const bases = this.direct.get(base) ?? [];
      for (const d of this.deadStrokes.get(id) ?? []) {
        for (const b of bases) {
          ways.push({
            strokes: [d, b],
            method: 'dead',
            cost: this.strokeCost(d) + this.strokeCost(b) + SEQUENCE_COST,
          });
        }
      }
    }
    return ways.sort((a, b) => a.cost - b.cost || a.strokes.length - b.strokes.length);
  }

  /** Analyse one character, falling back to typing its decomposed form (base + combining marks). */
  analyze(char: string): CharResult {
    const hit = this.cache.get(char);
    if (hit) return hit;
    let ways = this.waysToType(char);
    if (!ways.length) {
      const parts = [...char.normalize('NFD')];
      if (parts.length > 1) {
        const pieces = parts.map((p) => this.waysToType(p)[0]);
        if (pieces.every(Boolean)) {
          const ps = pieces as Way[];
          ways = [
            {
              strokes: ps.flatMap((w) => w.strokes),
              method: ps.reduce<Method>((m, w) => worst(m, w.method), 'decomposed'),
              cost: ps.reduce((c, w) => c + w.cost, 0) + SEQUENCE_COST,
            },
          ];
        }
      }
    }
    if (!ways.length && this.fallback) {
      const other = this.fallback.analyze(char).best;
      if (other) ways = [{ strokes: other.strokes, method: 'switch', cost: other.cost + SWITCH_COST, via: this.fallback }];
    }
    const best = ways[0];
    const res: CharResult = {
      char,
      ways,
      best,
      method: best ? best.method : 'unavailable',
      cost: best ? best.cost : Infinity,
    };
    this.cache.set(char, res);
    return res;
  }

  analyzeAll(chars: string[]): TextSummary {
    return summarize(chars.map((c) => this.analyze(c)));
  }
}

export interface TextSummary {
  results: CharResult[];
  /** Number of characters that can be typed at all. */
  typeable: number;
  /** Sum of the best costs of typeable characters. */
  totalCost: number;
  /** Mean cost over typeable characters. */
  meanCost: number;
  /** Hardest method needed for any typeable character. */
  hardest: Method;
  /** Count of characters per method. */
  byMethod: Record<Method, number>;
}

export function summarize(results: CharResult[]): TextSummary {
  const byMethod = Object.fromEntries(METHOD_ORDER.map((m) => [m, 0])) as Record<Method, number>;
  let typeable = 0;
  let total = 0;
  let hardest: Method = 'direct';
  for (const r of results) {
    byMethod[r.method]++;
    if (r.method !== 'unavailable') {
      typeable++;
      total += r.cost;
      hardest = worst(hardest, r.method);
    }
  }
  return {
    results,
    typeable,
    totalCost: total,
    meanCost: typeable ? total / typeable : 0,
    hardest: typeable ? hardest : 'unavailable',
    byMethod,
  };
}

/** Rough grade for a single character's cost. */
export function grade(cost: number): 'easy' | 'moderate' | 'hard' | 'very-hard' | 'impossible' {
  if (!Number.isFinite(cost)) return 'impossible';
  if (cost < 2) return 'easy';
  if (cost < 3.2) return 'moderate';
  if (cost < 4.6) return 'hard';
  return 'very-hard';
}

/** Short human text for a modifier level on a platform, e.g. `Shift+AltGr`. */
export function levelKeys(level: Level, platform: Platform): string[] {
  const alt = platform === 'macos' ? '⌥ Option' : 'AltGr';
  return [[], ['Shift'], [alt], [alt, 'Shift']][level] as string[];
}

/** "AltGr + Q" style description of a stroke (using US key names for the physical key). */
export function describeStroke(s: Stroke, platform: Platform): string {
  return [...levelKeys(s.level, platform), physicalName(s.code)].join(' + ');
}

/** US-QWERTY name of a physical key, as a familiar reference point. */
export function physicalName(code: KeyCode): string {
  const map: Partial<Record<KeyCode, string>> = {
    Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\',
    Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Space: 'Space',
    IntlBackslash: 'ISO key (left of Z)', IntlRo: 'Ro key (ABNT/JIS)', IntlYen: 'Yen key (JIS)',
  };
  if (map[code]) return map[code]!;
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  return code;
}

function push<K, V>(m: Map<K, V[]>, k: K, v: V) {
  const l = m.get(k);
  if (l) l.push(v);
  else m.set(k, [v]);
}
