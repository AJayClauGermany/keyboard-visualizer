<script lang="ts">
  import { app } from '../state.svelte';
  import { codePoints } from '../engine/analyze';
  import MethodPill from './MethodPill.svelte';
  import WayView from './WayView.svelte';

  const compiled = $derived(app.selectedCompiled);
  const summary = $derived(app.selectedSummary);
  let expanded = $state<string | null>(null);
</script>

{#if compiled && summary}
  <h3>How to type each character on {compiled.layout.name}</h3>
  <table>
    <thead>
      <tr><th>Char</th><th>Code point</th><th>Difficulty</th><th>Effort</th><th>Keys (as printed on this layout)</th></tr>
    </thead>
    <tbody>
      {#each summary.results as r (r.char)}
        <tr
          class:focused={app.focusChar === r.char}
          onclick={() => (app.focusChar = app.focusChar === r.char ? null : r.char)}
        >
          <td class="mono big">{r.char === ' ' ? '␠' : r.char}</td>
          <td class="mono small muted">{codePoints(r.char)}</td>
          <td><MethodPill method={r.method} platform={compiled.platform} /></td>
          <td class="num">{Number.isFinite(r.cost) ? r.cost.toFixed(1) : '—'}</td>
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
  <p class="small muted">
    Effort = key reach (home row ≈ 1, number row ≈ 2–3, pinky stretches higher) + modifiers (Shift +1, AltGr/Option ≈ +1.5,
    both ≈ +2.5) + 0.75 for a two-step dead-key sequence.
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
