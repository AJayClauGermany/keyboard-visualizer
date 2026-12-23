<script lang="ts">
  import { app } from '../state.svelte';
  import { describeStroke, methodLabel } from '../engine/analyze';
  import { PLATFORM_LABEL } from '../model/types';
  import { tierOf } from '../ui/tiers';
  import DifficultyLegend from './DifficultyLegend.svelte';

  let limit = $state(100);
  const rows = $derived(app.filtered.slice(0, limit));
</script>

<h2>Layout × character matrix</h2>
<p class="small muted">
  Each cell shows how {app.rateBy === 'effort' ? 'much effort one character takes on one layout' : 'one layout reaches one character'}. Rows follow the layout list's order. Click a cell to open it on the keyboard.
</p>
<DifficultyLegend />

<div class="scroll">
  <table class="matrix">
    <thead>
      <tr>
        <th class="lname">Layout</th>
        {#each app.chars as c}
          <th class="mono ch" class:focused={app.focusChar === c}>
            <button class="hdr" onclick={() => (app.focusChar = app.focusChar === c ? null : c)}>{c === ' ' ? '␠' : c}</button>
          </th>
        {/each}
      </tr>
    </thead>
    <tbody>
      {#each rows as s (s.layout.id)}
        <tr class:sel={s.layout.id === app.selectedId}>
          <td class="lname small">
            {s.layout.name} <span class="muted">· {PLATFORM_LABEL[s.layout.platform]}{#if app.weighting === 'usage' && app.candidateUsers}
                · {((100 * app.usersOf(s.layout)) / app.candidateUsers).toFixed(1)}% users{/if}</span
            >
          </td>
          {#each s.summary.results as r (r.char)}
            {@const tier = tierOf(r, app.rateBy)}
            <td class="cell">
              <button
                style:background={tier.color}
                style:color={tier.ink}
                title={`${r.char} on ${s.layout.name}: ${methodLabel(r.method, s.layout.platform)}${
                  r.best ? `, effort ${r.cost.toFixed(1)} — ` + r.best.strokes.map((st) => describeStroke(st, s.layout.platform)).join(' → ') : ''
                }`}
                onclick={() => {
                  app.selectedId = s.layout.id;
                  app.focusChar = r.char;
                  app.tab = 'keyboard';
                }}>{r.method === 'unavailable' ? '✕' : app.rateBy === 'effort' ? r.cost.toFixed(1) : ''}</button
              >
            </td>
          {/each}
        </tr>
      {/each}
    </tbody>
  </table>
</div>
{#if app.filtered.length > limit}
  <button class="small more" onclick={() => (limit += 300)}>Show more ({app.filtered.length - limit} left)</button>
{/if}

<style>
  .scroll {
    overflow: auto;
    max-height: 70vh;
    margin-top: 0.6rem;
  }
  .matrix {
    width: auto;
  }
  .matrix th,
  .matrix td {
    padding: 0;
    border: none;
  }
  .lname {
    position: sticky;
    left: 0;
    background: var(--surface);
    padding: 0 0.6rem 0 0 !important;
    white-space: nowrap;
    max-width: 18rem;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  thead th {
    position: sticky;
    top: 0;
    background: var(--surface);
    z-index: 1;
  }
  .ch {
    text-align: center;
  }
  .hdr {
    border: none;
    background: none;
    padding: 0.2rem 0;
    width: 1.6rem;
    font-size: 1rem;
  }
  .ch.focused .hdr {
    color: var(--focus);
    font-weight: 700;
  }
  .cell button {
    display: block;
    width: 1.45rem;
    height: 1.25rem;
    margin: 1px;
    border: none;
    border-radius: 3px;
    padding: 0;
    font-size: 0.7rem;
  }
  tr.sel .lname {
    font-weight: 700;
  }
  .more {
    margin-top: 0.5rem;
  }
</style>
