import { loadCatalog, type Catalog } from './data/load';
import { loadUsage, type UsageData } from './data/usage';
import { CompiledLayout, METHOD_ORDER, splitChars, type Method, type TextSummary } from './engine/analyze';
import { decodeWeights, DEFAULT_WEIGHTS, encodeWeights, type EffortWeights } from './engine/effort';
import { PLATFORMS, type KeyCode, type LayoutData, type PhysicalForm, type Platform } from './model/types';
import type { RateBy } from './ui/tiers';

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
  /** What difficulty colours and the 'easiest first' order are based on. */
  rateBy = $state<RateBy>('effort');
  /** Weights of the effort model; replaced as a whole on every change. */
  weights = $state.raw<EffortWeights>({ ...DEFAULT_WEIGHTS });
  /** Shade key caps by how much harder they are than a home-row key. */
  shadeKeys = $state(true);
  /** Let non-Latin layouts fall back to the Latin layout installed next to them. */
  usePairs = $state(false);
  selectedId = $state('windows/en');
  focusChar = $state<string | null>(null);
  focusKey = $state<KeyCode | null>(null);
  tab = $state<Tab>('keyboard');

  /** Lookup tables per layout and board; independent of the weights. */
  private compiledCache = new Map<string, CompiledLayout>();
  /** The same layouts scored with `weightedFor`; rebuilt when the weights change. */
  private weightedCache = new Map<string, CompiledLayout>();
  private weightedFor: EffortWeights | null = null;

  chars = $derived(splitChars(this.text));

  compile(layout: LayoutData): CompiledLayout {
    if (this.weightedFor !== this.weights) {
      this.weightedCache.clear();
      this.weightedFor = this.weights;
    }
    const base = this.compileBase(layout, this.usePairs);
    const key = this.cacheKey(layout, base.fallback?.layout);
    let c = this.weightedCache.get(key);
    if (!c) {
      c = base.withWeights(this.weights);
      this.weightedCache.set(key, c);
    }
    return c;
  }

  private cacheKey(layout: LayoutData, pair?: LayoutData): string {
    return `${layout.id}|${this.form === 'auto' ? layout.form : this.form}|${pair?.id ?? ''}`;
  }

  private compileBase(layout: LayoutData, withPair: boolean): CompiledLayout {
    const form = this.form === 'auto' ? layout.form : this.form;
    const pairId = withPair ? this.usage?.layouts[layout.id]?.pair : undefined;
    const pair = pairId ? this.catalog!.byId.get(pairId) : undefined;
    const key = this.cacheKey(layout, pair);
    let c = this.compiledCache.get(key);
    if (!c) {
      c = new CompiledLayout(layout, this.catalog!.deadTables, form, pair ? this.compileBase(pair, false) : undefined);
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
    // Touch what `compile` depends on so a change re-scores.
    void this.weights;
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
        (this.rateBy === 'method' ? METHOD_ORDER.indexOf(a.summary.hardest) - METHOD_ORDER.indexOf(b.summary.hardest) : 0) ||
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
    void this.weights;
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
    if (this.rateBy !== 'effort') p.set('by', this.rateBy);
    const weights = encodeWeights(this.weights);
    if (weights) p.set('e', weights);
    if (!this.shadeKeys) p.set('shade', '0');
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
    this.rateBy = p.get('by') === 'method' ? 'method' : 'effort';
    this.weights = decodeWeights(p.get('e'));
    this.shadeKeys = p.get('shade') !== '0';
    this.usePairs = p.get('pair') === '1';
    const sort = p.get('sort');
    this.sortBy = sort === 'usage' || sort === 'name' ? sort : 'ease';
    const tab = p.get('tab');
    if (tab === 'portability' || tab === 'matrix') this.tab = tab;
    this.focusChar = p.get('c');
  }
}

export const app = new AppState();
