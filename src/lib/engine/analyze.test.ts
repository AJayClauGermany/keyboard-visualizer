import { describe, expect, it } from 'vitest';
import windows from '../../data/windows.json';
import macos from '../../data/macos.json';
import linux from '../../data/linux.json';
import { buildCatalog } from '../data/load';
import type { PhysicalForm, PlatformBundle } from '../model/types';
import { CompiledLayout, describeStroke, pressesByRow, splitChars } from './analyze';
import { DEFAULT_WEIGHTS, EFFORT_PRESETS } from './effort';

const catalog = buildCatalog([windows, macos, linux] as unknown as PlatformBundle[]);
function compile(id: string, form?: PhysicalForm) {
  const l = catalog.byId.get(id);
  if (!l) throw new Error(`no layout ${id}`);
  return new CompiledLayout(l, catalog.deadTables, form);
}

describe('splitChars', () => {
  it('splits graphemes, normalises and dedupes', () => {
    expect(splitChars('éé@@')).toEqual(['é', '@']);
    expect(splitChars('a\nb', false)).toEqual(['a', 'b']);
  });
});

describe('Windows German', () => {
  const de = compile('windows/de');
  it('types @ with AltGr+Q', () => {
    const r = de.analyze('@');
    expect(r.method).toBe('alt');
    expect(describeStroke(r.best!.strokes[0]!, 'windows')).toBe('AltGr + Q');
  });
  it('types { with AltGr+7', () => {
    expect(de.analyze('{').best!.strokes[0]).toMatchObject({ code: 'Digit7', level: 2 });
  });
  it('types é with the acute dead key then e', () => {
    const r = de.analyze('é');
    expect(r.method).toBe('dead');
    expect(r.best!.strokes.map((s) => s.code)).toEqual(['Equal', 'KeyE']);
  });
  it('has z and y swapped relative to US', () => {
    expect(de.analyze('z').best!.strokes[0]!.code).toBe('KeyY');
  });
  it('loses | on an ANSI board (it lives on the ISO key)', () => {
    expect(compile('windows/de', 'iso').analyze('|').method).toBe('alt');
    expect(compile('windows/de', 'ansi').analyze('|').method).toBe('unavailable');
  });
});

describe('Windows US', () => {
  const us = compile('windows/en');
  it('cannot type é', () => {
    expect(us.analyze('é').method).toBe('unavailable');
  });
  it('types ~ with Shift', () => {
    expect(us.analyze('~').method).toBe('shift');
  });
  it('rates home row easier than number row', () => {
    expect(us.analyze('f').cost).toBeLessThan(us.analyze('1').cost);
  });
});

describe('macOS', () => {
  it('US types é with Option+E then E', () => {
    const r = compile('macos/en').analyze('é');
    expect(r.method).toBe('dead');
    expect(r.best!.strokes.map((s) => [s.code, s.level])).toEqual([
      ['KeyE', 2],
      ['KeyE', 0],
    ]);
  });
  it('German types @ with Option+L', () => {
    expect(compile('macos/de').analyze('@').best!.strokes[0]).toMatchObject({ code: 'KeyL', level: 2 });
  });
});

describe('Linux', () => {
  it('US intl prefers AltGr+e over dead key for é', () => {
    const r = compile('linux/us-intl').analyze('é');
    expect(r.method).toBe('alt');
    expect(r.ways.some((w) => w.method === 'dead')).toBe(true);
  });
  it('French types é directly on the 2 key', () => {
    expect(compile('linux/fr').analyze('é').best!.strokes[0]).toMatchObject({ code: 'Digit2', level: 0 });
  });
  it('falls back to combining sequences only when needed', () => {
    const r = compile('linux/fr').analyze('ê');
    expect(r.method).toBe('dead');
  });
});

describe('summaries', () => {
  it('counts typeable characters', () => {
    const s = compile('windows/en').analyzeAll(splitChars('ab→'));
    expect(s.typeable).toBe(2);
    expect(s.byMethod.unavailable).toBe(1);
    expect(s.hardest).toBe('direct');
  });
});

describe('layout switch fallback', () => {
  const ru = catalog.byId.get('windows/ru')!;
  const us = compile('windows/en');
  it('reports characters missing from Russian as missing without a partner', () => {
    expect(compile('windows/ru').analyze('{').method).toBe('unavailable');
  });
  it('switches to the paired US layout when one is given', () => {
    const r = new CompiledLayout(ru, catalog.deadTables, undefined, us).analyze('{');
    expect(r.method).toBe('switch');
    expect(r.best!.via).toBe(us);
    expect(r.best!.strokes[0]).toMatchObject({ code: 'BracketLeft', level: 1 });
    expect(r.cost).toBeGreaterThan(us.analyze('{').cost);
  });
  it('still prefers the layout itself when it has the character', () => {
    const r = new CompiledLayout(ru, catalog.deadTables, undefined, us).analyze('ж');
    expect(r.method).toBe('direct');
    expect(r.best!.via).toBeUndefined();
  });
});

describe('effort weights', () => {
  const de = compile('windows/de');
  const total = (c: CompiledLayout, ch: string) => c.explain(c.analyze(ch).best!).reduce((s, p) => s + p.value, 0);
  const preset = (id: string) => EFFORT_PRESETS.find((p) => p.id === id)!.weights;

  it('scores reach, modifiers and sequences with the default weights', () => {
    expect(de.analyze('f').cost).toBeCloseTo(1);
    expect(de.analyze('{').cost).toBeCloseTo(3.6); // 7 key 2.1 + AltGr 1.5
    expect(de.analyze('é').cost).toBeCloseTo(2.9 + 1.25 + 0.75); // ´ then e
    expect(compile('macos/en').analyze('é').cost).toBeCloseTo(1.25 + 1.3 + 1.25 + 0.75);
  });

  it('breaks ties in favour of the easier method', () => {
    // Ergo-L has @ on Shift+0 and on AltGr+Y, both 3.3.
    const r = compile('linux/fr-ergol').analyze('@');
    expect(r.ways[1]!.cost).toBeCloseTo(r.ways[0]!.cost);
    expect(r.method).toBe('shift');
  });

  it('explains every score completely', () => {
    const ru = new CompiledLayout(catalog.byId.get('windows/ru')!, catalog.deadTables, undefined, compile('windows/en'));
    for (const ch of ['a', '{', '€', 'é']) expect(total(de, ch)).toBeCloseTo(de.analyze(ch).cost);
    expect(total(ru, '{')).toBeCloseTo(ru.analyze('{').cost);
    expect(ru.explain(ru.analyze('{').best!).at(-1)).toMatchObject({ kind: 'step', label: 'layout switch' });
  });

  it('applies custom weights without touching the original', () => {
    const before = de.analyze('{').cost;
    const far = de.withWeights({ ...DEFAULT_WEIGHTS, number: 3 });
    expect(far.analyze('{').cost).toBeCloseTo(before + 2);
    expect(far.analyze('@').cost).toBeCloseTo(de.analyze('@').cost);
    expect(de.analyze('{').cost).toBe(before);
  });

  it('can change which way is the best', () => {
    // US International has é on AltGr+E and as dead ' then e.
    const intl = compile('linux/us-intl');
    expect(intl.analyze('é').method).toBe('alt');
    expect(intl.withWeights({ ...DEFAULT_WEIGHTS, altgr: 5 }).analyze('é').method).toBe('dead');
  });

  it('re-scores the paired layout too', () => {
    const ru = new CompiledLayout(catalog.byId.get('windows/ru')!, catalog.deadTables, undefined, compile('windows/en'));
    const w = { ...DEFAULT_WEIGHTS, shift: 3, switch: 1 };
    expect(ru.withWeights(w).analyze('{').cost).toBeCloseTo(compile('windows/en').withWeights(w).analyze('{').cost + 1);
  });

  it('has presets that isolate reach and modifiers', () => {
    const mods = de.withWeights(preset('modifiers'));
    expect(mods.analyze('1').cost).toBeCloseTo(mods.analyze('f').cost);
    const reach = de.withWeights(preset('reach'));
    expect(reach.analyze('!').cost).toBeCloseTo(reach.analyze('1').cost);
  });

  it('counts presses per physical row', () => {
    const { results } = de.analyzeAll(splitChars('af{é→'));
    expect(pressesByRow(de, results)).toEqual({ number: 2, top: 1, home: 2, bottom: 0, thumb: 0 });
  });
});
