import { METHOD_ORDER, methodLabel, type CharResult, type Method, type TextSummary } from '../engine/analyze';
import { grade, GRADE_LIMIT, GRADE_ORDER, type Grade } from '../engine/effort';
import type { Platform } from '../model/types';
import { METHOD_HELP, methodColor, methodInk } from './methods';

/** What the difficulty colours stand for: total effort, or the modifiers / steps needed. */
export type RateBy = 'effort' | 'method';

/** One step of a difficulty scale, easiest first. */
export interface Tier {
  id: Method | Grade;
  label: string;
  help: string;
  color: string;
  ink: string;
}

export const GRADE_LABEL: Record<Grade, string> = {
  easy: 'Easy',
  moderate: 'Moderate',
  hard: 'Hard',
  'very-hard': 'Very hard',
  impossible: 'Not on layout',
};

function gradeRange(g: Grade): string {
  if (g === 'impossible') return METHOD_HELP.unavailable;
  const from = GRADE_LIMIT[GRADE_ORDER[GRADE_ORDER.indexOf(g) - 1] ?? 'very-hard'];
  const to = GRADE_LIMIT[g];
  if (g === 'easy') return `Effort below ${to}`;
  return Number.isFinite(to) ? `Effort ${from} up to ${to}` : `Effort ${from} or more`;
}

const GRADE_TIERS: Tier[] = GRADE_ORDER.map((g) => ({
  id: g,
  label: GRADE_LABEL[g],
  help: gradeRange(g),
  color: g === 'impossible' ? methodColor('unavailable') : `var(--g-${g})`,
  ink: g === 'impossible' ? methodInk('unavailable') : `var(--g-${g}-ink)`,
}));

/** With no platform, AltGr and Option are named together. */
function methodTiers(platform?: Platform): Tier[] {
  return METHOD_ORDER.map((m) => ({
    id: m,
    label:
      !platform && m === 'alt'
        ? 'AltGr / Option'
        : !platform && m === 'alt-shift'
          ? 'AltGr/Option + Shift'
          : methodLabel(m, platform ?? 'windows'),
    help: METHOD_HELP[m],
    color: methodColor(m),
    ink: methodInk(m),
  }));
}

const METHOD_TIERS = methodTiers();

export function tiersFor(by: RateBy, platform?: Platform): Tier[] {
  if (by === 'effort') return GRADE_TIERS;
  return platform ? methodTiers(platform) : METHOD_TIERS;
}

export function tierId(r: CharResult, by: RateBy): Tier['id'] {
  return by === 'effort' ? grade(r.cost) : r.method;
}

export function tierOf(r: CharResult, by: RateBy): Tier {
  const id = tierId(r, by);
  return tiersFor(by).find((t) => t.id === id)!;
}

export type TierCounts = Partial<Record<Tier['id'], number>>;

export function tierCounts(s: TextSummary, by: RateBy): TierCounts {
  return by === 'effort' ? s.byGrade : s.byMethod;
}
