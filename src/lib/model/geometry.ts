/**
 * Physical keyboard geometry: where each key sits, which finger presses it,
 * and how far that finger has to travel from the home row.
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

/** Rows by distance from the resting position; `thumb` is the space bar. */
export type Row = 'number' | 'top' | 'home' | 'bottom' | 'thumb';

/** Physical rows, top to bottom. */
export const ROWS: readonly Row[] = ['number', 'top', 'home', 'bottom', 'thumb'];

/** What makes a key hard to reach. `engine/effort.ts` weighs these into one number. */
export interface Reach {
  row: Row;
  /** The press itself: 1 for a home-row key, a little less for the thumb. */
  press: number;
  /** Extra effort for moving sideways out of the finger's home column. */
  stretch: number;
  /** Extra effort because the finger is weaker than the index and middle fingers. */
  finger: number;
}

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
  /** Set on text keys. */
  reach?: Reach;
}

export interface Geometry {
  form: PhysicalForm;
  width: number;
  height: number;
  keys: KeyGeom[];
}

type Slot = [KeyCode, Finger, number];

/** Surcharge for the weaker fingers. */
const FINGER_COST: Record<Finger, number> = { LP: 0.2, LR: 0.1, LM: 0, LI: 0, RI: 0, RM: 0, RR: 0.1, RP: 0.2, T: 0 };

// The third number is the sideways stretch: 0 straight above or below the
// finger's home key, more for the centre columns and beyond the right pinky.
// Combined with the default weights the totals loosely follow the carpalx /
// Colemak effort grids (home row lowest, then top, bottom, number row).
const NUMBER_ROW: Slot[] = [
  ['Digit1', 'LP', 0.2], ['Digit2', 'LR', 0], ['Digit3', 'LM', 0], ['Digit4', 'LI', 0],
  ['Digit5', 'LI', 0.3], ['Digit6', 'RI', 0.6], ['Digit7', 'RI', 0.1], ['Digit8', 'RM', 0],
  ['Digit9', 'RR', 0], ['Digit0', 'RP', 0.1], ['Minus', 'RP', 0.4], ['Equal', 'RP', 0.7],
];
const TOP_ROW: Slot[] = [
  ['KeyQ', 'LP', 0.25], ['KeyW', 'LR', 0.05], ['KeyE', 'LM', 0], ['KeyR', 'LI', 0.05],
  ['KeyT', 'LI', 0.35], ['KeyY', 'RI', 0.55], ['KeyU', 'RI', 0.05], ['KeyI', 'RM', 0],
  ['KeyO', 'RR', 0.05], ['KeyP', 'RP', 0.25], ['BracketLeft', 'RP', 0.55], ['BracketRight', 'RP', 0.95],
];
const HOME_ROW: Slot[] = [
  ['KeyA', 'LP', 0], ['KeyS', 'LR', 0], ['KeyD', 'LM', 0], ['KeyF', 'LI', 0],
  ['KeyG', 'LI', 0.4], ['KeyH', 'RI', 0.4], ['KeyJ', 'RI', 0], ['KeyK', 'RM', 0],
  ['KeyL', 'RR', 0], ['Semicolon', 'RP', 0], ['Quote', 'RP', 0.4],
];
const BOTTOM_ROW: Slot[] = [
  ['KeyZ', 'LP', 0.1], ['KeyX', 'LR', 0], ['KeyC', 'LM', 0], ['KeyV', 'LI', 0],
  ['KeyB', 'LI', 0.4], ['KeyN', 'RI', 0.1], ['KeyM', 'RI', 0], ['Comma', 'RM', 0],
  ['Period', 'RR', 0], ['Slash', 'RP', 0.1],
];

function textKey(code: KeyCode, finger: Finger, row: Row, stretch: number, x: number, y: number, w = 1): KeyGeom {
  const press = row === 'thumb' ? 0.8 : 1;
  return { code, finger, reach: { row, press, stretch, finger: FINGER_COST[finger] }, x, y, w, h: 1 };
}

function row(slots: Slot[], name: Row, x0: number, y: number): KeyGeom[] {
  return slots.map(([code, finger, stretch], i) => textKey(code, finger, name, stretch, x0 + i, y));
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
      textKey('Space', 'T', 'thumb', 0, 4, y, 6),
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
    textKey('Space', 'T', 'thumb', 0, 3.75, y, 6.25),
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
  keys.push(textKey(topLeft, 'LP', 'number', 0.7, 0, 0));
  keys.push(...row(NUMBER_ROW, 'number', 1, 0));
  if (form === 'jis') {
    keys.push(textKey('IntlYen', 'RP', 'number', 1, 13, 0));
    keys.push(mod('⌫', 14, 0, 1));
  } else {
    keys.push(mod('Backspace', 13, 0, 2));
  }

  // Row 1
  keys.push(mod('Tab', 0, 1, 1.5));
  keys.push(...row(TOP_ROW, 'top', 1.5, 1));
  if (form === 'ansi') keys.push(textKey('Backslash', 'RP', 'top', 1.15, 13.5, 1, 1.5));

  // Row 2
  keys.push(mod('Caps', 0, 2, 1.75));
  keys.push(...row(HOME_ROW, 'home', 1.75, 2));
  if (form === 'ansi') {
    keys.push(mod('Enter', 12.75, 2, 2.25));
  } else {
    keys.push(textKey('Backslash', 'RP', 'home', 0.8, 12.75, 2));
    keys.push(isoEnter(13.5));
  }

  // Row 3
  if (form === 'ansi' || form === 'jis') {
    keys.push(mod('Shift', 0, 3, 2.25, 'shift'));
  } else {
    keys.push(mod('Shift', 0, 3, 1.25, 'shift'));
    keys.push(textKey(leftOfZ, 'LP', 'bottom', 0.5, 1.25, 3));
  }
  keys.push(...row(BOTTOM_ROW, 'bottom', 2.25, 3));
  if (form === 'abnt' || form === 'jis') {
    keys.push(textKey('IntlRo', 'RP', 'bottom', 0.7, 12.25, 3));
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
