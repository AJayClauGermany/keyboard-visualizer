import { loadCatalog, type Catalog } from './data/load';
import { loadUsage, type UsageData } from './data/usage';
import { CompiledLayout, METHOD_ORDER, splitChars, type Method, type TextSummary } from './engine/analyze';
import { PLATFORMS, type KeyCode, type LayoutData, type PhysicalForm, type Platform } from './model/types';

export type Tab = 'keyboard' | 'portability' | 'matrix';
export type SortBy = 'ease' | 'usage' | 'name';
/** How layouts count in aggregates: one vote each, or by estimated number of users. */
export type Weighting = 'equal' | 'usage';

export interface ScoredLayout {
  layout: LayoutData;
  compiled: CompiledLayout;
  summary: TextSummary;
}

const languageNames = (() => {
  try {
    return new Intl.DisplayNames(['en'], { type: 'language' });
  } catch {
    return null;
  }
})();

export function languageName(tag: string): string {
  if (tag === 'und') return 'Unspecified';
  try {
    const n = languageNames?.of(tag);
    return n && n !== tag ? n : tag;
  } catch {
    return tag;
  }
}

export const DEFAULT_TEXT = '{}[]()<>|\\~`@#$%^&*_=+-/;:\'"';

export class AppState {
  catalog = $state.raw<Catalog | null>(null);
  usage = $state.raw<UsageData | null>(null);
  error = $state<string | null>(null);

  text = $state(DEFAULT_TEXT);
  platforms = $state<Record<Platform, boolean>>({ windows: true, macos: true, linux: true });
  language = $state('');
  search = $state('');
  form = $state<PhysicalForm | 'auto'>('auto');
  /** Keep only layouts on which every character needs at most this method. */
  maxMethod = $state<Method>('unavailable');
  sortBy = $state<SortBy>('ease');
  weighting = $state<Weighting>('equal');
  /** Let non-Latin layouts fall back to the Latin layout installed next to them. */
  usePairs = $state(false);
  selectedId = $state('windows/en');
  focusChar = $state<string | null>(null);
  focusKey = $state<KeyCode | null>(null);
  tab = $state<Tab>('keyboard');

  private compiledCache = new Map<string, CompiledLayout>();

  chars = $derived(splitChars(this.text));

  compile(layout: LayoutData, withPair = this.usePairs): CompiledLayout {
    const form = this.form === 'auto' ? layout.form : this.form;
    const pairId = withPair ? this.usage?.layouts[layout.id]?.pair : undefined;
    const pair = pairId ? this.catalog!.byId.get(pairId) : undefined;
    const key = `${layout.id}|${form}|${pair?.id ?? ''}`;
    let c = this.compiledCache.get(key);
    if (!c) {
      c = new CompiledLayout(layout, this.catalog!.deadTables, form, pair ? this.compile(pair, false) : undefined);
      this.compiledCache.set(key, c);
    }
    return c;
  }

  /** Estimated users of a layout (0 when unknown). */
  usersOf(layout: LayoutData): number {
    return this.usage?.layouts[layout.id]?.users ?? 0;
  }

  /** A layout's weight in aggregates under the current weighting. */
  weightOf(layout: LayoutData): number {
    return this.weighting === 'usage' ? this.usersOf(layout) : 1;
  }

  /** Estimated users of all layouts that pass the platform / language / search filter. */
  candidateUsers = $derived.by(() => {
    void this.usage;
    return this.candidates.reduce((s, l) => s + this.usersOf(l), 0);
  });

  /** Layouts matching platform / language / search, before the difficulty filter. */
  candidates = $derived.by(() => {
    const cat = this.catalog;
    if (!cat) return [] as LayoutData[];
    const q = this.search.trim().toLowerCase();
    return cat.layouts.filter(
      (l) =>
        this.platforms[l.platform] &&
        (!this.language || l.languages.includes(this.language)) &&
        (!q || l.name.toLowerCase().includes(q) || l.id.toLowerCase().includes(q)),
    );
  });

  /** Candidates scored against the current characters. */
  scored = $derived.by((): ScoredLayout[] => {
    const chars = this.chars;
    // Touch `form` and `usePairs` so a change re-scores.
    void this.form;
    void this.usePairs;
    void this.usage;
    return this.candidates.map((layout) => {
      const compiled = this.compile(layout);
      return { layout, compiled, summary: compiled.analyzeAll(chars) };
    });
  });

  /** Scored layouts after the difficulty filter, sorted. */
  filtered = $derived.by((): ScoredLayout[] => {
    const limit = METHOD_ORDER.indexOf(this.maxMethod);
    const list = this.scored.filter((s) =>
      s.summary.results.every((r) => METHOD_ORDER.indexOf(r.method) <= limit),
    );
    if (this.sortBy === 'name') return list.sort((a, b) => a.layout.name.localeCompare(b.layout.name));
    if (this.sortBy === 'usage')
      return list.sort((a, b) => this.usersOf(b.layout) - this.usersOf(a.layout) || a.layout.name.localeCompare(b.layout.name));
    return list.sort(
      (a, b) =>
        b.summary.typeable - a.summary.typeable ||
        METHOD_ORDER.indexOf(a.summary.hardest) - METHOD_ORDER.indexOf(b.summary.hardest) ||
        a.summary.totalCost - b.summary.totalCost ||
        a.layout.name.localeCompare(b.layout.name),
    );
  });

  /** Languages available under the current platform filter, with layout counts. */
  languages = $derived.by(() => {
    const counts = new Map<string, number>();
    for (const l of this.catalog?.layouts ?? []) {
      if (!this.platforms[l.platform]) continue;
      for (const lang of l.languages) counts.set(lang, (counts.get(lang) ?? 0) + 1);
    }
    return [...counts]
      .map(([tag, count]) => ({ tag, name: languageName(tag), count }))
      .sort((a, b) => a.name.localeCompare(b.name));
  });

  selected = $derived(this.catalog?.byId.get(this.selectedId) ?? null);

  selectedCompiled = $derived.by(() => {
    void this.form;
    void this.usePairs;
    void this.usage;
    return this.selected && this.catalog ? this.compile(this.selected) : null;
  });

  selectedSummary = $derived(this.selectedCompiled?.analyzeAll(this.chars) ?? null);

  async load() {
    try {
      [this.catalog, this.usage] = await Promise.all([loadCatalog([...PLATFORMS]), loadUsage()]);
      if (!this.catalog.byId.has(this.selectedId)) this.selectedId = this.catalog.layouts[0]?.id ?? '';
    } catch (e) {
      this.error = String(e);
    }
  }

  // ---- URL hash persistence, so a view can be shared as a link ----

  toHash(): string {
    const p = new URLSearchParams();
    p.set('t', this.text);
    p.set('l', this.selectedId);
    const plats = PLATFORMS.filter((x) => this.platforms[x]);
    if (plats.length !== PLATFORMS.length) p.set('p', plats.join(','));
    if (this.language) p.set('lang', this.language);
    if (this.form !== 'auto') p.set('form', this.form);
    if (this.maxMethod !== 'unavailable') p.set('max', this.maxMethod);
    if (this.weighting !== 'equal') p.set('w', this.weighting);
    if (this.usePairs) p.set('pair', '1');
    if (this.sortBy !== 'ease') p.set('sort', this.sortBy);
    if (this.tab !== 'keyboard') p.set('tab', this.tab);
    if (this.focusChar) p.set('c', this.focusChar);
    return '#' + p.toString();
  }

  fromHash(hash: string) {
    const p = new URLSearchParams(hash.replace(/^#/, ''));
    const t = p.get('t');
    if (t !== null) this.text = t;
    const l = p.get('l');
    if (l) this.selectedId = l;
    const plats = p.get('p');
    if (plats) {
      const set = new Set(plats.split(','));
      for (const x of PLATFORMS) this.platforms[x] = set.has(x);
    }
    this.language = p.get('lang') ?? '';
    const form = p.get('form');
    if (form === 'ansi' || form === 'iso' || form === 'abnt' || form === 'jis') this.form = form;
    const max = p.get('max') as Method | null;
    if (max && METHOD_ORDER.includes(max)) this.maxMethod = max;
    this.weighting = p.get('w') === 'usage' ? 'usage' : 'equal';
    this.usePairs = p.get('pair') === '1';
    const sort = p.get('sort');
    this.sortBy = sort === 'usage' || sort === 'name' ? sort : 'ease';
    const tab = p.get('tab');
    if (tab === 'portability' || tab === 'matrix') this.tab = tab;
    this.focusChar = p.get('c');
  }
}

export const app = new AppState();
