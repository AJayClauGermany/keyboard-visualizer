import type { Method } from '../engine/analyze';

/** CSS custom property that holds a method's tier colour (see app.css). */
export function methodColor(m: Method): string {
  return `var(--m-${m === 'decomposed' ? 'dead' : m})`;
}

/** Text colour that reads on top of the tier colour. */
export function methodInk(m: Method): string {
  return `var(--m-${m === 'decomposed' ? 'dead' : m}-ink)`;
}

/** One-line explanation of each method, used in the legend. */
export const METHOD_HELP: Record<Method, string> = {
  direct: 'One key, no modifiers',
  shift: 'Shift + key',
  alt: 'AltGr (Windows/Linux) or Option (macOS) + key',
  'alt-shift': 'AltGr/Option + Shift + key',
  dead: 'Two presses: a dead (accent) key, then a base key',
  decomposed: 'Typed as a base letter plus combining marks',
  switch: 'Not on this layout, but on the Latin layout installed next to it (e.g. US next to Russian): switch layouts, type it, switch back',
  unavailable: 'Not on this layout: needs a Unicode input method, a Compose key, or copy/paste',
};
