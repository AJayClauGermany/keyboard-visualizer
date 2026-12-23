<script lang="ts">
  import { app } from '../state.svelte';
  import { methodLabel, type Method } from '../engine/analyze';
  import { PHYSICAL_FORM_LABEL, PHYSICAL_FORMS, PLATFORMS, PLATFORM_LABEL } from '../model/types';
  import { tierCounts } from '../ui/tiers';
  import StackedBar from './StackedBar.svelte';

  const LIMIT_OPTIONS: { value: Method; label: string }[] = [
    { value: 'unavailable', label: 'Any (show all layouts)' },
    { value: 'switch', label: 'Typeable, maybe after a layout switch' },
    { value: 'decomposed', label: 'Typeable somehow (no layout switch)' },
    { value: 'alt-shift', label: 'No dead keys' },
    { value: 'alt', label: 'At most AltGr / Option' },
    { value: 'shift', label: 'At most Shift' },
    { value: 'direct', label: 'All direct (no modifiers)' },
  ];

  let shown = $state(150);
  const list = $derived(app.filtered.slice(0, shown));

  const filteredUsers = $derived(app.filtered.reduce((s, x) => s + app.usersOf(x.layout), 0));
  const showUsage = $derived(app.usage !== null && (app.weighting === 'usage' || app.sortBy === 'usage'));

  /** Share of the users of all candidate layouts, as a short percentage. */
  function share(users: number): string {
    const total = app.candidateUsers;
    if (!total) return '—';
    const p = (100 * users) / total;
    return p >= 10 ? `${p.toFixed(0)}%` : p >= 0.1 ? `${p.toFixed(1)}%` : p > 0 ? '<0.1%' : '0%';
  }
</script>

<aside class="panel layouts">
  <h2>Layouts</h2>
  <div class="filters">
    <fieldset class="platforms">
      <legend class="small muted">Platform</legend>
      {#each PLATFORMS as p}
        <label><input type="checkbox" bind:checked={app.platforms[p]} /> {PLATFORM_LABEL[p]}</label>
      {/each}
    </fieldset>
    <label class="field">
      <span class="small muted">Language</span>
      <select bind:value={app.language}>
        <option value="">All languages ({app.languages.length})</option>
        {#each app.languages as l}
          <option value={l.tag}>{l.name} ({l.count})</option>
        {/each}
      </select>
    </label>
    <label class="field">
      <span class="small muted">Search</span>
      <input type="search" placeholder="e.g. Dvorak, Swiss, intl" bind:value={app.search} />
    </label>
    <label class="field">
      <span class="small muted">Every character reachable with</span>
      <select bind:value={app.maxMethod}>
        {#each LIMIT_OPTIONS as o}<option value={o.value}>{o.label}</option>{/each}
      </select>
    </label>
    <label class="field">
      <span class="small muted">Count each layout</span>
      <select bind:value={app.weighting}>
        <option value="equal">Equally (one layout, one vote)</option>
        <option value="usage">By estimated users</option>
      </select>
    </label>
    <label class="check small" title="Non-Latin layouts (Russian, Greek, Hindi, Arabic, …) are installed together with a Latin one, usually US. A character missing from the layout but on its partner counts as 'Layout switch' instead of 'Not on layout'.">
      <input type="checkbox" bind:checked={app.usePairs} /> Non-Latin layouts may switch to the Latin layout installed with them
    </label>
    <div class="row">
      <label class="field">
        <span class="small muted">Physical board</span>
        <select bind:value={app.form}>
          <option value="auto">Layout default</option>
          {#each PHYSICAL_FORMS as f}<option value={f}>{PHYSICAL_FORM_LABEL[f]}</option>{/each}
        </select>
      </label>
      <label class="field">
        <span class="small muted">Sort</span>
        <select bind:value={app.sortBy}>
          <option value="ease">{app.rateBy === 'effort' ? 'Least effort first' : 'Fewest modifiers first'}</option>
          <option value="usage">Most used first</option>
          <option value="name">Name</option>
        </select>
      </label>
    </div>
  </div>

  <p class="small muted count">
    {app.filtered.length} of {app.candidates.length} layouts
    {#if app.filtered.length < app.candidates.length}(difficulty filter hides {app.candidates.length - app.filtered.length}){/if}
    {#if showUsage}
      <br /><span title="Estimated desktop/laptop users of the layouts shown, as a share of the users of all layouts that match platform, language and search"
        >≈ {share(filteredUsers)} of estimated users</span
      >
      · <a href="https://github.com/AJayClauGermany/keyboard-visualizer/blob/main/docs/usage-weighting.md" target="_blank" rel="noreferrer">how estimated</a>
    {/if}
  </p>

  <ul class="list">
    {#each list as s (s.layout.id)}
      {@const sum = s.summary}
      <li>
        <button
          class="item"
          class:selected={s.layout.id === app.selectedId}
          onclick={() => (app.selectedId = s.layout.id)}
        >
          <span class="name">{s.layout.name}</span>
          <span class="meta small muted">
            {PLATFORM_LABEL[s.layout.platform]} · {s.layout.locale} · {s.compiled.form.toUpperCase()}
            {#if showUsage}
              <span title="Estimated share of the users of all layouts matching platform, language and search">· {share(app.usersOf(s.layout))} users</span>
            {/if}
            <span class="score" title="Characters typeable / total; mean effort of typeable characters">
              {sum.typeable}/{sum.results.length}{#if sum.typeable} · {sum.meanCost.toFixed(1)}{/if}
            </span>
          </span>
          <StackedBar counts={tierCounts(sum, app.rateBy)} total={sum.results.length} height={6} />
          {#if app.rateBy === 'effort'}
            {#if sum.costliest}
              <span class="small muted"
                >hardest: <span class="mono">{sum.costliest.char === ' ' ? '␠' : sum.costliest.char}</span>
                {sum.costliest.cost.toFixed(1)}</span
              >
            {/if}
          {:else if sum.typeable && sum.hardest !== 'direct'}
            <span class="small muted">hardest: {methodLabel(sum.hardest, s.layout.platform)}</span>
          {/if}
        </button>
      </li>
    {/each}
  </ul>
  {#if app.filtered.length > shown}
    <button class="more" onclick={() => (shown += 300)}>Show more ({app.filtered.length - shown} left)</button>
  {/if}
</aside>

<style>
  .layouts {
    display: flex;
    flex-direction: column;
    min-height: 0;
  }
  .filters {
    display: grid;
    gap: 0.5rem;
  }
  fieldset {
    border: none;
    padding: 0;
    margin: 0;
    display: flex;
    flex-wrap: wrap;
    gap: 0.2rem 0.8rem;
  }
  fieldset legend {
    width: 100%;
    padding: 0;
  }
  .field {
    display: grid;
    gap: 0.15rem;
  }
  .check {
    display: flex;
    gap: 0.4rem;
    align-items: start;
  }
  .row {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.5rem;
  }
  .count {
    margin: 0.6rem 0 0.3rem;
  }
  .list {
    list-style: none;
    padding: 0;
    margin: 0;
    overflow-y: auto;
    flex: 1;
    min-height: 200px;
    display: grid;
    gap: 0.25rem;
    align-content: start;
  }
  .item {
    width: 100%;
    text-align: left;
    display: grid;
    gap: 0.2rem;
    padding: 0.4rem 0.55rem;
    border-color: transparent;
    background: transparent;
  }
  .item:hover {
    background: var(--surface-2);
  }
  .item.selected {
    border-color: var(--accent);
    background: var(--surface-2);
  }
  .name {
    font-weight: 600;
  }
  .meta {
    display: flex;
    justify-content: space-between;
    gap: 0.5rem;
  }
  .score {
    font-variant-numeric: tabular-nums;
  }
  .more {
    margin-top: 0.5rem;
  }
</style>
