/**
 * The effort model: what one key press costs, split into the parts that make
 * it up, with adjustable weights.
 *
 *   key effort = 1 (a press on the home row)
 *              + how far the key's row is from the home row
 *              + sideways stretch out of the finger's home column
 *              + a surcharge for weak fingers
 *
 * Modifiers, dead-key sequences and layout switches are added on top. Rows are
 * physical, so the same weights apply to every layout and every board.
 */
import type { KeyGeom, Row } from '../model/geometry';
import type { Level, Platform } from '../model/types';

export interface EffortWeights {
  /** Extra effort for leaving the home row, per row. */
  number: number;
  top: number;
  bottom: number;
  /** Multiplier on the sideways stretch (centre columns, keys beyond the pinky). */
  stretch: number;
  /** Multiplier on the ring / pinky surcharge. */
  finger: number;
  /** Extra effort for holding a modifier. */
  shift: number;
  altgr: number;
  option: number;
  /** Extra effort for a two-press sequence (dead key, then base). */
  sequence: number;
  /** Extra effort for switching to the paired layout and back. */
  switch: number;
}

export const DEFAULT_WEIGHTS: Readonly<EffortWeights> = {
  number: 1,
  top: 0.25,
  bottom: 0.5,
  stretch: 1,
  finger: 1,
  shift: 1,
  // AltGr is a single right-thumb key; Option is on both sides of the space
  // bar, so it is slightly easier to chord.
  altgr: 1.5,
  option: 1.3,
  sequence: 0.75,
  switch: 2.5,
};

export const WEIGHT_KEYS = Object.keys(DEFAULT_WEIGHTS) as (keyof EffortWeights)[];

/** Largest value the UI offers and a shared link may set. */
export const MAX_WEIGHT = 5;

/** On top of both modifiers' own cost, for holding two at once. */
const CHORD_COST = 0.1;

/** Named starting points for the sliders. */
export const EFFORT_PRESETS: { id: string; name: string; help: string; weights: EffortWeights }[] = [
  { id: 'balanced', name: 'Balanced', help: 'Key reach and modifiers both count', weights: { ...DEFAULT_WEIGHTS } },
  {
    id: 'number-row',
    name: 'Avoid the number row',
    help: 'Reaching for the number row costs three times as much',
    weights: { ...DEFAULT_WEIGHTS, number: 3 },
  },
  {
    id: 'reach',
    name: 'Key reach only',
    help: 'Ignore modifiers: how far from the home row is the key itself?',
    weights: { ...DEFAULT_WEIGHTS, shift: 0, altgr: 0, option: 0 },
  },
  {
    id: 'modifiers',
    name: 'Modifiers only',
    help: 'Ignore reach: every key costs the same, only modifiers and extra steps count',
    weights: { ...DEFAULT_WEIGHTS, number: 0, top: 0, bottom: 0, stretch: 0, finger: 0 },
  },
];

export function sameWeights(a: EffortWeights, b: EffortWeights): boolean {
  return WEIGHT_KEYS.every((k) => a[k] === b[k]);
}

/** Compact form for URLs: only the weights that differ from the defaults, e.g. `number:3,shift:0.5`. */
export function encodeWeights(w: EffortWeights): string {
  return WEIGHT_KEYS.filter((k) => w[k] !== DEFAULT_WEIGHTS[k])
    .map((k) => `${k}:${w[k]}`)
    .join(',');
}

/** Inverse of {@link encodeWeights}; unknown names and invalid numbers are ignored, values are clamped. */
export function decodeWeights(s: string | null): EffortWeights {
  const w: EffortWeights = { ...DEFAULT_WEIGHTS };
  for (const part of (s ?? '').split(',')) {
    const [k, v] = part.split(':');
    const n = v ? Number(v) : NaN;
    if (Number.isFinite(n) && (WEIGHT_KEYS as string[]).includes(k!)) {
      w[k as keyof EffortWeights] = Math.min(MAX_WEIGHT, Math.max(0, n));
    }
  }
  return w;
}

/** What each part of an effort score is about; used to group and colour the parts. */
export type PartKind = 'press' | 'reach' | 'modifier' | 'step';

export interface EffortPart {
  kind: PartKind;
  label: string;
  value: number;
}

export const ROW_LABEL: Record<Row, string> = {
  number: 'number row',
  top: 'top row',
  home: 'home row',
  bottom: 'bottom row',
  thumb: 'space bar',
};

function rowCost(row: Row, w: EffortWeights): number {
  return row === 'home' || row === 'thumb' ? 0 : w[row];
}

/** Effort of pressing a key on its own, without modifiers. */
export function keyEffort(k: KeyGeom, w: EffortWeights): number {
  const r = k.reach;
  if (!r) return 0;
  return r.press + rowCost(r.row, w) + r.stretch * w.stretch + r.finger * w.finger;
}

export function keyParts(k: KeyGeom, w: EffortWeights): EffortPart[] {
  const r = k.reach;
  if (!r) return [];
  return [
    { kind: 'press', label: 'key press', value: r.press },
    { kind: 'reach', label: ROW_LABEL[r.row], value: rowCost(r.row, w) },
    { kind: 'reach', label: 'sideways stretch', value: r.stretch * w.stretch },
    { kind: 'reach', label: 'weak finger', value: r.finger * w.finger },
  ];
}

export function modifierParts(level: Level, platform: Platform, w: EffortWeights): EffortPart[] {
  const parts: EffortPart[] = [];
  if (level === 1 || level === 3) parts.push({ kind: 'modifier', label: 'Shift', value: w.shift });
  if (level >= 2) {
    parts.push(
      platform === 'macos'
        ? { kind: 'modifier', label: 'Option', value: w.option }
        : { kind: 'modifier', label: 'AltGr', value: w.altgr },
    );
  }
  if (level === 3) parts.push({ kind: 'modifier', label: 'two modifiers', value: CHORD_COST });
  return parts;
}

/** Extra effort of the modifiers for each level. */
export function modifierCosts(platform: Platform, w: EffortWeights): Record<Level, number> {
  const sum = (l: Level) => modifierParts(l, platform, w).reduce((s, p) => s + p.value, 0);
  return { 0: sum(0), 1: sum(1), 2: sum(2), 3: sum(3) };
}

/** Add up parts with the same label and drop those that cost nothing. */
export function mergeParts(parts: EffortPart[]): EffortPart[] {
  const m = new Map<string, EffortPart>();
  for (const p of parts) {
    const e = m.get(p.label);
    if (e) e.value += p.value;
    else m.set(p.label, { ...p });
  }
  return [...m.values()].filter((p) => p.value > 1e-9);
}

/** Effort per kind of part. */
export function sumByKind(parts: EffortPart[]): Record<PartKind, number> {
  const t: Record<PartKind, number> = { press: 0, reach: 0, modifier: 0, step: 0 };
  for (const p of parts) t[p.kind] += p.value;
  return t;
}

/** `1.0 key press + 1.0 number row + 1.5 AltGr` */
export function describeParts(parts: EffortPart[]): string {
  return parts.map((p) => `${+p.value.toFixed(2)} ${p.label}`).join(' + ');
}

/** Rough grade for a character's total effort. */
export type Grade = 'easy' | 'moderate' | 'hard' | 'very-hard' | 'impossible';

export const GRADE_ORDER: Grade[] = ['easy', 'moderate', 'hard', 'very-hard', 'impossible'];

/** Upper bounds (exclusive) of each grade. */
export const GRADE_LIMIT: Record<Grade, number> = {
  easy: 2,
  moderate: 3.2,
  hard: 4.6,
  'very-hard': Infinity,
  impossible: Infinity,
};

export function grade(cost: number): Grade {
  if (!Number.isFinite(cost)) return 'impossible';
  // Sums like 1 + 1.6 + 0.6 can land a hair below the limit they should reach.
  const c = cost + 1e-9;
  return GRADE_ORDER.find((g) => c < GRADE_LIMIT[g]) ?? 'very-hard';
}
