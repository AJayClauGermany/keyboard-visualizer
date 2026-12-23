<script lang="ts">
  import { app } from '../state.svelte';
  import { codePoints } from '../engine/analyze';
  import { GRADE_LABEL, tierOf } from '../ui/tiers';
  import { grade } from '../engine/effort';
  import EffortBar from './EffortBar.svelte';
  import MethodPill from './MethodPill.svelte';
  import WayView from './WayView.svelte';

  const compiled = $derived(app.selectedCompiled);
  const summary = $derived(app.selectedSummary);
  /** Bars share one scale so rows can be compared. */
  const scale = $derived(Math.max(5, summary?.costliest?.cost ?? 0));
  let expanded = $state<string | null>(null);
</script>

{#if compiled && summary}
  <h3>How to type each character on {compiled.layout.name}</h3>
  <table>
    <thead>
      <tr><th>Char</th><th>Code point</th><th>Needs</th><th colspan="2">Effort</th><th>Keys (as printed on this layout)</th></tr>
    </thead>
    <tbody>
      {#each summary.results as r (r.char)}
        <tr
          class:focused={app.focusChar === r.char}
          onclick={() => (app.focusChar = app.focusChar === r.char ? null : r.char)}
        >
          <td class="mono big">{r.char === ' ' ? '␠' : r.char}</td>
          <td class="mono small muted">{codePoints(r.char)}</td>
          <td><MethodPill method={r.method} platform={compiled.platform} plain={app.rateBy === 'effort'} /></td>
          {#if r.best}
            {@const tier = tierOf(r, 'effort')}
            <td class="num">
              <span
                class:pill={app.rateBy === 'effort'}
                style:background={app.rateBy === 'effort' ? tier.color : null}
                style:color={app.rateBy === 'effort' ? tier.ink : null}
                title="{GRADE_LABEL[grade(r.cost)]}: {tier.help}"
                >{r.cost.toFixed(1)}</span
              >
            </td>
            <td><EffortBar parts={compiled.explain(r.best)} {scale} /></td>
          {:else}
            <td class="num" colspan="2">—</td>
          {/if}
          <td>
            {#if r.best}
              <WayView way={r.best} {compiled} />
              {#if r.ways.length > 1}
                <button
                  class="alt small"
                  onclick={(e) => {
                    e.stopPropagation();
                    expanded = expanded === r.char ? null : r.char;
                  }}>{expanded === r.char ? 'hide' : `+${r.ways.length - 1} more`}</button
                >
                {#if expanded === r.char}
                  <ul class="others">
                    {#each r.ways.slice(1) as w}
                      <li><WayView way={w} {compiled} /> <span class="muted small">({w.cost.toFixed(1)})</span></li>
                    {/each}
                  </ul>
                {/if}
              {/if}
            {:else}
              <span class="muted small">
                {compiled.platform === 'windows'
                  ? 'Needs another layout, an Alt code, or a tool like WinCompose'
                  : compiled.platform === 'macos'
                    ? 'Needs the Unicode Hex Input source, Character Viewer, or another layout'
                    : 'Needs the Compose key, Ctrl+Shift+U (GTK/IBus), or another layout'}
              </span>
            {/if}
          </td>
        </tr>
      {/each}
    </tbody>
  </table>
  <p class="small muted parts">
    Effort =
    <span><i style:background="var(--e-press)"></i> key press (1 on the home row)</span>
    <span><i style:background="var(--e-reach)"></i> + distance from the home row</span>
    <span><i style:background="var(--e-modifier)"></i> + modifiers</span>
    <span><i style:background="var(--e-step)"></i> + dead-key sequence or layout switch.</span>
    Hover a bar for the numbers; change them under “Adjust effort”.
  </p>
{/if}

<style>
  tr {
    cursor: pointer;
  }
  tr:hover td {
    background: var(--surface-2);
  }
  tr.focused td {
    background: var(--surface-2);
    box-shadow: inset 0 -2px 0 var(--focus);
  }
  .big {
    font-size: 1.25rem;
  }
  .num {
    font-variant-numeric: tabular-nums;
  }
  .parts {
    display: flex;
    flex-wrap: wrap;
    gap: 0.1rem 0.7rem;
  }
  .parts i {
    display: inline-block;
    width: 0.7rem;
    height: 0.7rem;
    border-radius: 2px;
  }
  .alt {
    margin-left: 0.4rem;
    padding: 0 0.4rem;
  }
  .others {
    margin: 0.3rem 0 0;
    padding-left: 1rem;
    display: grid;
    gap: 0.2rem;
  }
</style>
