import type { KeyCode, KeyOutput, LayoutData, PhysicalForm, Platform } from '../../src/lib/model/types.ts';

/** ISO 9995 position (as used by CLDR and XKB) → W3C `KeyboardEvent.code`. */
export const ISO_TO_CODE: Record<string, KeyCode> = {
  E00: 'Backquote', E01: 'Digit1', E02: 'Digit2', E03: 'Digit3', E04: 'Digit4', E05: 'Digit5',
  E06: 'Digit6', E07: 'Digit7', E08: 'Digit8', E09: 'Digit9', E10: 'Digit0', E11: 'Minus',
  E12: 'Equal', E13: 'IntlYen',
  D01: 'KeyQ', D02: 'KeyW', D03: 'KeyE', D04: 'KeyR', D05: 'KeyT', D06: 'KeyY', D07: 'KeyU',
  D08: 'KeyI', D09: 'KeyO', D10: 'KeyP', D11: 'BracketLeft', D12: 'BracketRight',
  // D13 (above Enter on ANSI) and C12 (left of Enter on ISO) are the same scancode.
  D13: 'Backslash', C12: 'Backslash',
  C01: 'KeyA', C02: 'KeyS', C03: 'KeyD', C04: 'KeyF', C05: 'KeyG', C06: 'KeyH', C07: 'KeyJ',
  C08: 'KeyK', C09: 'KeyL', C10: 'Semicolon', C11: 'Quote',
  B00: 'IntlBackslash', B01: 'KeyZ', B02: 'KeyX', B03: 'KeyC', B04: 'KeyV', B05: 'KeyB',
  B06: 'KeyN', B07: 'KeyM', B08: 'Comma', B09: 'Period', B10: 'Slash', B11: 'IntlRo',
  A03: 'Space',
};

/** True for strings that are worth showing as typed text (no control characters). */
export function isPrintable(s: string): boolean {
  if (!s) return false;
  for (const ch of s) {
    const cp = ch.codePointAt(0)!;
    if (cp < 0x20 || (cp >= 0x7f && cp < 0xa0)) return false;
  }
  return true;
}

function baseText(o: KeyOutput[] | undefined): string | null {
  const v = o?.[0];
  return typeof v === 'string' ? v : null;
}

const ANSI_LANGS = new Set(['ko', 'zh', 'yue', 'th', 'vi', 'id', 'ms', 'fil', 'tl']);
const ISO_EN_REGIONS = new Set(['GB', 'IE', 'NZ', 'MT']);

/**
 * Guess the physical board a layout usually ships with. This is only a default:
 * the UI lets the user pick any form.
 */
export function guessForm(platform: Platform, locale: string, keys: LayoutData['keys']): PhysicalForm {
  const [lang = '', ...rest] = locale.split('-');
  const region = rest.find((p) => /^[A-Z]{2}$/.test(p));
  if (keys.IntlRo || keys.IntlYen) {
    if (lang === 'ja') return 'jis';
    if (lang === 'pt') return 'abnt';
  }
  if (lang === 'pt' && region === 'BR') return 'abnt';
  if (lang === 'ja') return 'jis';
  if (!keys.IntlBackslash) return 'ansi';
  if (platform === 'macos') {
    // macOS layouts always define the ISO key, so decide from the locale.
    if (lang === 'en') return region && ISO_EN_REGIONS.has(region) ? 'iso' : 'ansi';
    return ANSI_LANGS.has(lang) ? 'ansi' : 'iso';
  }
  if (baseText(keys.IntlBackslash) === baseText(keys.Backslash)) return 'ansi';
  if (lang === 'en' && !(region && ISO_EN_REGIONS.has(region))) return 'ansi';
  return 'iso';
}

/** Deterministic, stable-ordered JSON stringify for objects (keeps diffs of generated data small). */
export function stableStringify(value: unknown): string {
  return JSON.stringify(value, (_k, v) => {
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      return Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
    }
    return v;
  });
}
