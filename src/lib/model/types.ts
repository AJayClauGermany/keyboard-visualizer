/**
 * Core data model.
 *
 * Physical keys are identified by their W3C UI Events `KeyboardEvent.code`
 * value (e.g. `KeyQ`, `Digit1`, `IntlBackslash`). Those names describe a
 * *position* on a US-ANSI-shaped board, not the character printed on it, which
 * is exactly the "physical" side of the physical → logical mapping. Using them
 * also means a real key press in the browser can be matched to a key here.
 */

export type Platform = 'windows' | 'macos' | 'linux';

export const PLATFORMS: readonly Platform[] = ['windows', 'macos', 'linux'];

export const PLATFORM_LABEL: Record<Platform, string> = {
  windows: 'Windows',
  macos: 'macOS',
  linux: 'Linux',
};

/** The physical shape of the board (which keys exist, and where). */
export type PhysicalForm = 'ansi' | 'iso' | 'abnt' | 'jis';

export const PHYSICAL_FORMS: readonly PhysicalForm[] = ['ansi', 'iso', 'abnt', 'jis'];

export const PHYSICAL_FORM_LABEL: Record<PhysicalForm, string> = {
  ansi: 'ANSI (US)',
  iso: 'ISO (Europe)',
  abnt: 'ABNT2 (Brazil)',
  jis: 'JIS (Japan)',
};

/** The writing-system keys we model. Function keys / modifiers are drawn but never produce text. */
export type KeyCode =
  | 'Backquote' | 'Digit1' | 'Digit2' | 'Digit3' | 'Digit4' | 'Digit5' | 'Digit6' | 'Digit7'
  | 'Digit8' | 'Digit9' | 'Digit0' | 'Minus' | 'Equal' | 'IntlYen'
  | 'KeyQ' | 'KeyW' | 'KeyE' | 'KeyR' | 'KeyT' | 'KeyY' | 'KeyU' | 'KeyI' | 'KeyO' | 'KeyP'
  | 'BracketLeft' | 'BracketRight' | 'Backslash'
  | 'KeyA' | 'KeyS' | 'KeyD' | 'KeyF' | 'KeyG' | 'KeyH' | 'KeyJ' | 'KeyK' | 'KeyL'
  | 'Semicolon' | 'Quote'
  | 'IntlBackslash' | 'KeyZ' | 'KeyX' | 'KeyC' | 'KeyV' | 'KeyB' | 'KeyN' | 'KeyM'
  | 'Comma' | 'Period' | 'Slash' | 'IntlRo'
  | 'Space';

/**
 * Shift levels. Index into a key's output array.
 * 0 = no modifier, 1 = Shift, 2 = AltGr (Windows/Linux) or Option (macOS),
 * 3 = AltGr/Option + Shift.
 */
export type Level = 0 | 1 | 2 | 3;

export const LEVELS: readonly Level[] = [0, 1, 2, 3];

/** A dead key: produces nothing itself, but changes the next key press. */
export interface DeadOutput {
  /** Identifier into the layout's dead-key table. */
  d: string;
}

/** What one key produces at one level: text, a dead key, or nothing. */
export type KeyOutput = string | DeadOutput | null;

export interface DeadKeyDef {
  /** Printable stand-in for the dead key (e.g. `´` for an acute accent). */
  label: string;
  /** Base character typed after the dead key → resulting text. */
  map: Record<string, string>;
}

export type DeadKeyTable = Record<string, DeadKeyDef>;

export interface LayoutData {
  /** Unique id, e.g. `windows/de`, `macos/fr-CA`, `linux/us-intl`. */
  id: string;
  platform: Platform;
  /** Human readable name as the OS presents it. */
  name: string;
  /** BCP 47 locale the layout is primarily for (may be just a language). */
  locale: string;
  /** BCP 47 language subtags this layout is meant to type (e.g. `de`, `fr`). */
  languages: string[];
  /** Physical board this layout is normally sold with. */
  form: PhysicalForm;
  /** Outputs per key, indexed by {@link Level}. Missing keys produce nothing. */
  keys: Partial<Record<KeyCode, KeyOutput[]>>;
  /** Id of the dead-key table in the platform bundle, if the layout has dead keys. */
  deadTable?: string;
  /** Where this data came from. */
  source: string;
}

/** One generated data file per platform. */
export interface PlatformBundle {
  platform: Platform;
  generatedFrom: string;
  deadTables: Record<string, DeadKeyTable>;
  layouts: LayoutData[];
}

export function isDead(o: KeyOutput | undefined): o is DeadOutput {
  return typeof o === 'object' && o !== null;
}
