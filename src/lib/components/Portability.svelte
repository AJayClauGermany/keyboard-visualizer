<script lang="ts">
  import { app } from '../state.svelte';
  import { codePoints, describeStroke, METHOD_ORDER, type CharResult, type Method } from '../engine/analyze';
  import { PLATFORMS, PLATFORM_LABEL, type LayoutData, type Platform } from '../model/types';
  import StackedBar from './StackedBar.svelte';
  import MethodLegend from './MethodLegend.svelte';

  type Counts = Record<Method, number>;
  const empty = (): Counts => Object.fromEntries(METHOD_ORDER.map((m) => [m, 0])) as Counts;

  let sort = $state<'input' | 'worst'>('input');

  const weighted = $derived(app.weighting === 'usage' && app.usage !== null);

  const rows = $derived.by(() => {
    const layouts = app.filtered;
    return app.chars.map((char, i) => {
      const all = empty();
      const per: Record<Platform, { counts: Counts; total: number }> = {
        windows: { counts: empty(), total: 0 },
        macos: { counts: empty(), total: 0 },
        linux: { counts: empty(), total: 0 },
      };
      const hardest: { layout: LayoutData; r: CharResult; w: number }[] = [];
      let total = 0;
      for (const s of layouts) {
        const r = s.compiled.analyze(char);
        const w = app.weightOf(s.layout);
        total += w;
        all[r.method] += w;
        per[s.layout.platform].counts[r.method] += w;
        per[s.layout.platform].total += w;
        hardest.push({ layout: s.layout, r, w });
      }
      if (weighted) {
        // Under usage weighting, list the layouts that leave the most people with a hard (dead key or worse) method.
        const hard = METHOD_ORDER.indexOf('dead');
        const affected = hardest.filter((h) => h.w > 0 && METHOD_ORDER.indexOf(h.r.method) >= hard);
        affected.sort((a, b) => b.w - a.w);
        hardest.splice(0, hardest.length, ...affected);
      } else {
        hardest.sort((a, b) => b.r.cost - a.r.cost);
      }
      const n = total || 1;
      const easy = (all.direct + all.shift) / n;
      const missing = all.unavailable / n;
      const hard = (all.dead + all.decomposed + all.switch + all.unavailable) / n;
      return { char, i, all, per, total, easy, missing, hard, hardest: hardest.slice(0, 3) };
    });
  });

  const sorted = $derived(
    sort === 'input' ? rows : [...rows].sort((a, b) => a.easy - b.easy || b.missing - a.missing),
  );

  const n = $derived(app.filtered.length);
  const totalWeight = $derived(rows[0]?.total ?? app.filtered.reduce((s, x) => s + app.weightOf(x.layout), 0));
  const universal = $derived(rows.filter((r) => r.easy === 1).length);
  const activePlatforms = $derived(PLATFORMS.filter((p) => app.platforms[p]));
  const fmtUsers = (u: number) => (u >= 1e9 ? `${(u / 1e9).toFixed(2)} billion` : `${(u / 1e6).toFixed(0)} million`);
  /** Percentages; under usage weighting small shares matter, so keep a decimal below 10 %. */
  const pct = (x: number) => {
    if (!weighted) return `${Math.round(x * 100)}%`;
    const p = x * 100;
    return p === 0 ? '0%' : p < 0.1 ? '<0.1%' : p < 10 ? `${p.toFixed(1)}%` : `${Math.round(p)}%`;
  };
</script>

<div class="head">
  <div>
    <h2>Portability across {n} layouts{#if weighted}, weighted by users{/if}</h2>
    <p class="small muted">
      {#if weighted}
        How each character is reached, counting each layout by its estimated users (≈ {fmtUsers(totalWeight)} desktop/laptop
        users across these layouts; <a href="https://github.com/AJayClauGermany/keyboard-visualizer/blob/main/docs/usage-weighting.md"
          target="_blank" rel="noreferrer">how this is estimated</a>). Layouts no country defaults to count for very little.
      {:else}
        How each character is reached on every layout in the current filter, each layout counted once.
      {/if}
      {universal} of {rows.length} characters need at most Shift for {weighted ? 'all of these users' : 'every one of them'}.
    </p>
  </div>
  <label class="small">
    Order
    <select bind:value={sort}>
      <option value="input">As typed</option>
      <option value="worst">Least portable first</option>
    </select>
  </label>
</div>
<MethodLegend />

<div class="scroll">
  <table>
    <thead>
      <tr>
        <th>Char</th>
        <th class="barcol">All layouts</th>
        <th title={`Share of ${weighted ? 'users' : 'layouts'} for whom the character needs no modifier or only Shift`}>≤ Shift</th>
        <th title={`Share of ${weighted ? 'users' : 'layouts'} who need a dead key, combining marks, a layout switch, or cannot type it at all`}>Hard</th>
        <th title={`Share of ${weighted ? 'users' : 'layouts'} who cannot type it at all`}>Missing</th>
        {#each activePlatforms as p}<th class="barcol-s">{PLATFORM_LABEL[p]}</th>{/each}
        <th>{weighted ? 'Most users affected' : 'Hardest on'}</th>
      </tr>
    </thead>
    <tbody>
      {#each sorted as r (r.char)}
        <tr
          onclick={() => {
            app.focusChar = r.char;
          }}
          class:focused={app.focusChar === r.char}
        >
          <td class="mono big" title={codePoints(r.char)}>{r.char === ' ' ? '␠' : r.char}</td>
          <td><StackedBar counts={r.all} total={r.total} height={14} {weighted} /></td>
          <td class="num">{pct(r.easy)}</td>
          <td class="num">{pct(r.hard)}</td>
          <td class="num">{pct(r.missing)}</td>
          {#each activePlatforms as p}
            <td><StackedBar counts={r.per[p].counts} total={r.per[p].total} height={10} {weighted} /></td>
          {/each}
          <td class="small">
            {#each r.hardest as h, i}
              {#if i > 0}<span class="muted">; </span>{/if}
              <button
                class="link"
                onclick={(e) => {
                  e.stopPropagation();
                  app.selectedId = h.layout.id;
                  app.focusChar = r.char;
                  app.tab = 'keyboard';
                }}>{h.layout.name}</button
              >
              <span class="muted"
                >({#if weighted}{pct(h.w / (r.total || 1))}{', '}{/if}{h.r.best
                  ? (h.r.best.via ? `switch to ${h.r.best.via.layout.name}: ` : '') +
                    h.r.best.strokes.map((s) => describeStroke(s, h.layout.platform)).join(' → ')
                  : 'missing'})</span
              >
            {:else}
              {#if weighted}<span class="muted">—</span>{/if}
            {/each}
          </td>
        </tr>
      {/each}
    </tbody>
  </table>
</div>

<style>
  .head {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: start;
    gap: 0.5rem;
  }
  .head p {
    margin: 0 0 0.5rem;
  }
  .scroll {
    overflow-x: auto;
    margin-top: 0.6rem;
  }
  .barcol {
    min-width: 12rem;
  }
  .barcol-s {
    min-width: 6rem;
  }
  .big {
    font-size: 1.25rem;
  }
  .num {
    font-variant-numeric: tabular-nums;
  }
  tr {
    cursor: pointer;
  }
  tr:hover td,
  tr.focused td {
    background: var(--surface-2);
  }
  .link {
    border: none;
    background: none;
    padding: 0;
    color: var(--accent);
    text-decoration: underline;
  }
</style>
