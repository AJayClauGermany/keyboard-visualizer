<script lang="ts">
  import { app } from '../state.svelte';
  import { codePoints, describeStroke, METHOD_ORDER, type CharResult, type Method } from '../engine/analyze';
  import { PLATFORMS, PLATFORM_LABEL, type LayoutData, type Platform } from '../model/types';
  import StackedBar from './StackedBar.svelte';
  import MethodLegend from './MethodLegend.svelte';

  type Counts = Record<Method, number>;
  const empty = (): Counts => Object.fromEntries(METHOD_ORDER.map((m) => [m, 0])) as Counts;

  let sort = $state<'input' | 'worst'>('input');

  const rows = $derived.by(() => {
    const layouts = app.filtered;
    return app.chars.map((char, i) => {
      const all = empty();
      const per: Record<Platform, { counts: Counts; total: number }> = {
        windows: { counts: empty(), total: 0 },
        macos: { counts: empty(), total: 0 },
        linux: { counts: empty(), total: 0 },
      };
      const hardest: { layout: LayoutData; r: CharResult }[] = [];
      for (const s of layouts) {
        const r = s.compiled.analyze(char);
        all[r.method]++;
        per[s.layout.platform].counts[r.method]++;
        per[s.layout.platform].total++;
        hardest.push({ layout: s.layout, r });
      }
      hardest.sort((a, b) => b.r.cost - a.r.cost);
      const n = layouts.length || 1;
      const easy = (all.direct + all.shift) / n;
      const missing = all.unavailable / n;
      return { char, i, all, per, easy, missing, hardest: hardest.slice(0, 3) };
    });
  });

  const sorted = $derived(
    sort === 'input' ? rows : [...rows].sort((a, b) => a.easy - b.easy || b.missing - a.missing),
  );

  const n = $derived(app.filtered.length);
  const universal = $derived(rows.filter((r) => r.easy === 1).length);
  const activePlatforms = $derived(PLATFORMS.filter((p) => app.platforms[p]));
  const pct = (x: number) => `${Math.round(x * 100)}%`;
</script>

<div class="head">
  <div>
    <h2>Portability across {n} layouts</h2>
    <p class="small muted">
      How each character is reached on every layout in the current filter. {universal} of {rows.length} characters need at most
      Shift on every one of them.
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
        <th title="Share of layouts where the character needs no modifier or only Shift">≤ Shift</th>
        <th title="Share of layouts that cannot type it at all">Missing</th>
        {#each activePlatforms as p}<th class="barcol-s">{PLATFORM_LABEL[p]}</th>{/each}
        <th>Hardest on</th>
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
          <td><StackedBar counts={r.all} total={n} height={14} /></td>
          <td class="num">{pct(r.easy)}</td>
          <td class="num">{pct(r.all.unavailable / (n || 1))}</td>
          {#each activePlatforms as p}
            <td><StackedBar counts={r.per[p].counts} total={r.per[p].total} height={10} /></td>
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
                >({h.r.best ? h.r.best.strokes.map((s) => describeStroke(s, h.layout.platform)).join(' → ') : 'missing'})</span
              >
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
