/**
 * Physical keyboard geometry: where each key sits, which finger presses it,
 * and how much effort a press takes.
 *
 * Units are "key units" (1u = the width of a letter key).
 */
import type { KeyCode, PhysicalForm, Platform } from './types';

export type Finger = 'LP' | 'LR' | 'LM' | 'LI' | 'RI' | 'RM' | 'RR' | 'RP' | 'T';

export const FINGER_LABEL: Record<Finger, string> = {
  LP: 'left pinky',
  LR: 'left ring',
  LM: 'left middle',
  LI: 'left index',
  RI: 'right index',
  RM: 'right middle',
  RR: 'right ring',
  RP: 'right pinky',
  T: 'thumb',
};

/** Modifier keys we draw and highlight. `alt` is AltGr on Windows/Linux and Option on macOS. */
export type ModifierRole = 'shift' | 'alt';

export interface KeyGeom {
  /** Text key: W3C code. Absent for modifier / function keys. */
  code?: KeyCode;
  /** Label for non-text keys. */
  label?: string;
  /** If this key is a modifier that selects a level. */
  role?: ModifierRole;
  x: number;
  y: number;
  w: number;
  h: number;
  /** SVG path (in key units) for odd shapes such as the ISO Enter key. */
  path?: string;
  finger?: Finger;
  /** Relative effort of pressing this key (home-row index ≈ 1). */
  effort?: number;
}

export interface Geometry {
  form: PhysicalForm;
  width: number;
  height: number;
  keys: KeyGeom[];
}

type Slot = [KeyCode, Finger, number];

// Effort numbers loosely follow the carpalx / Colemak effort grids:
// home row lowest, then top / bottom rows, then the number row, with extra
// cost for pinkies and for the stretch to the centre columns.
const NUMBER_ROW: Slot[] = [
  ['Digit1', 'LP', 2.4], ['Digit2', 'LR', 2.1], ['Digit3', 'LM', 2.0], ['Digit4', 'LI', 2.0],
  ['Digit5', 'LI', 2.3], ['Digit6', 'RI', 2.6], ['Digit7', 'RI', 2.1], ['Digit8', 'RM', 2.0],
  ['Digit9', 'RR', 2.1], ['Digit0', 'RP', 2.3], ['Minus', 'RP', 2.6], ['Equal', 'RP', 2.9],
];
const TOP_ROW: Slot[] = [
  ['KeyQ', 'LP', 1.7], ['KeyW', 'LR', 1.4], ['KeyE', 'LM', 1.25], ['KeyR', 'LI', 1.3],
  ['KeyT', 'LI', 1.6], ['KeyY', 'RI', 1.8], ['KeyU', 'RI', 1.3], ['KeyI', 'RM', 1.25],
  ['KeyO', 'RR', 1.4], ['KeyP', 'RP', 1.7], ['BracketLeft', 'RP', 2.0], ['BracketRight', 'RP', 2.4],
];
const HOME_ROW: Slot[] = [
  ['KeyA', 'LP', 1.2], ['KeyS', 'LR', 1.1], ['KeyD', 'LM', 1.0], ['KeyF', 'LI', 1.0],
  ['KeyG', 'LI', 1.4], ['KeyH', 'RI', 1.4], ['KeyJ', 'RI', 1.0], ['KeyK', 'RM', 1.0],
  ['KeyL', 'RR', 1.1], ['Semicolon', 'RP', 1.2], ['Quote', 'RP', 1.6],
];
const BOTTOM_ROW: Slot[] = [
  ['KeyZ', 'LP', 1.8], ['KeyX', 'LR', 1.6], ['KeyC', 'LM', 1.5], ['KeyV', 'LI', 1.5],
  ['KeyB', 'LI', 1.9], ['KeyN', 'RI', 1.6], ['KeyM', 'RI', 1.5], ['Comma', 'RM', 1.5],
  ['Period', 'RR', 1.6], ['Slash', 'RP', 1.8],
];

function row(slots: Slot[], x0: number, y: number): KeyGeom[] {
  return slots.map(([code, finger, effort], i) => ({ code, finger, effort, x: x0 + i, y, w: 1, h: 1 }));
}

function mod(label: string, x: number, y: number, w: number, role?: ModifierRole): KeyGeom {
  return { label, x, y, w, h: 1, role };
}

/** ISO-style Enter key spanning rows 1–2 (top part 1.5u wide, bottom 1.25u), inset like other keys. */
function isoEnter(x: number): KeyGeom {
  const top = 1;
  const i = 0.05;
  const p = `M ${x + i} ${top + i} H ${x + 1.5 - i} V ${top + 2 - i} H ${x + 0.25 + i} V ${top + 1 - i} H ${x + i} Z`;
  return { label: 'Enter', x, y: top, w: 1.5, h: 2, path: p };
}

function bottomRow(platform: Platform, y: number, width: number): KeyGeom[] {
  if (platform === 'macos') {
    // Option works on either side of the space bar on macOS.
    return [
      mod('control', 0, y, 1.25),
      mod('option', 1.25, y, 1.25, 'alt'),
      mod('command', 2.5, y, 1.5),
      { code: 'Space', finger: 'T', effort: 0.8, x: 4, y, w: 6, h: 1 },
      mod('command', 10, y, 1.5),
      mod('option', 11.5, y, 1.25, 'alt'),
      mod('', 12.75, y, width - 12.75),
    ];
  }
  const sup = platform === 'windows' ? 'Win' : 'Super';
  return [
    mod('Ctrl', 0, y, 1.25),
    mod(sup, 1.25, y, 1.25),
    mod('Alt', 2.5, y, 1.25),
    { code: 'Space', finger: 'T', effort: 0.8, x: 3.75, y, w: 6.25, h: 1 },
    mod('AltGr', 10, y, 1.25, 'alt'),
    mod(sup, 11.25, y, 1.25),
    mod('Menu', 12.5, y, 1.25),
    mod('Ctrl', 13.75, y, width - 13.75),
  ];
}

/**
 * Build the geometry for a physical form. On Apple ISO keyboards the key left
 * of `1` sends the `IntlBackslash` code and the key left of `Z` sends
 * `Backquote` (the reverse of PC keyboards), so they are swapped for macOS.
 */
export function getGeometry(form: PhysicalForm, platform: Platform): Geometry {
  const W = 15;
  const keys: KeyGeom[] = [];
  const appleSwap = platform === 'macos' && form !== 'ansi';
  const topLeft: KeyCode = appleSwap ? 'IntlBackslash' : 'Backquote';
  const leftOfZ: KeyCode = appleSwap ? 'Backquote' : 'IntlBackslash';

  // Row 0
  keys.push({ code: topLeft, finger: 'LP', effort: 2.9, x: 0, y: 0, w: 1, h: 1 });
  keys.push(...row(NUMBER_ROW, 1, 0));
  if (form === 'jis') {
    keys.push({ code: 'IntlYen', finger: 'RP', effort: 3.2, x: 13, y: 0, w: 1, h: 1 });
    keys.push(mod('⌫', 14, 0, 1));
  } else {
    keys.push(mod('Backspace', 13, 0, 2));
  }

  // Row 1
  keys.push(mod('Tab', 0, 1, 1.5));
  keys.push(...row(TOP_ROW, 1.5, 1));
  if (form === 'ansi') keys.push({ code: 'Backslash', finger: 'RP', effort: 2.6, x: 13.5, y: 1, w: 1.5, h: 1 });

  // Row 2
  keys.push(mod('Caps', 0, 2, 1.75));
  keys.push(...row(HOME_ROW, 1.75, 2));
  if (form === 'ansi') {
    keys.push(mod('Enter', 12.75, 2, 2.25));
  } else {
    keys.push({ code: 'Backslash', finger: 'RP', effort: 2.0, x: 12.75, y: 2, w: 1, h: 1 });
    keys.push(isoEnter(13.5));
  }

  // Row 3
  if (form === 'ansi' || form === 'jis') {
    keys.push(mod('Shift', 0, 3, 2.25, 'shift'));
  } else {
    keys.push(mod('Shift', 0, 3, 1.25, 'shift'));
    keys.push({ code: leftOfZ, finger: 'LP', effort: 2.2, x: 1.25, y: 3, w: 1, h: 1 });
  }
  keys.push(...row(BOTTOM_ROW, 2.25, 3));
  if (form === 'abnt' || form === 'jis') {
    keys.push({ code: 'IntlRo', finger: 'RP', effort: 2.4, x: 12.25, y: 3, w: 1, h: 1 });
    keys.push(mod('Shift', 13.25, 3, 1.75, 'shift'));
  } else {
    keys.push(mod('Shift', 12.25, 3, 2.75, 'shift'));
  }

  // Row 4
  keys.push(...bottomRow(platform, 4, W));

  // macOS ANSI boards still have the top-left key send Backquote; the
  // IntlBackslash key simply does not exist there.
  return { form, width: W, height: 5, keys };
}

/** Text keys present on a physical form. */
export function codesFor(form: PhysicalForm, platform: Platform = 'windows'): Set<KeyCode> {
  return new Set(getGeometry(form, platform).keys.flatMap((k) => (k.code ? [k.code] : [])));
}

export function geometryByCode(g: Geometry): Map<KeyCode, KeyGeom> {
  return new Map(g.keys.flatMap((k) => (k.code ? [[k.code, k] as const] : [])));
}
