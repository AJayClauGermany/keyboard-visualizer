<script lang="ts">
  import { app } from '../state.svelte';
  import { codePoints } from '../engine/analyze';
  import { tierCounts, tierOf, tiersFor } from '../ui/tiers';

  const PRESETS: { name: string; text: string }[] = [
    { name: 'ASCII symbols', text: '{}[]()<>|\\~`@#$%^&*_=+-/;:\'"' },
    { name: 'Operators', text: '!?=+-*/%^~&|<>' },
    { name: 'Math & arrows', text: '→←↑↓⇒≠≤≥±×÷∞≈∑λ' },
    { name: 'Accented Latin', text: 'éèêëàâçñöüßøåæœ' },
    { name: 'Currency', text: '$€£¥₹₽¢' },
    { name: 'Quotes & dashes', text: '“”‘’«»—–…' },
  ];

  const summary = $derived(app.selectedSummary);
  const counts = $derived(summary ? tierCounts(summary, app.rateBy) : {});
</script>

<section class="panel">
  <div class="head">
    <h2>Characters to check</h2>
    <div class="presets small">
      {#each PRESETS as p}
        <button onclick={() => (app.text = p.text)} title={p.text}>{p.name}</button>
      {/each}
    </div>
  </div>
  <textarea
    bind:value={app.text}
    rows="2"
    spellcheck="false"
    aria-label="Characters or text to analyse"
    placeholder="Type or paste characters, symbols, or a code snippet…"
  ></textarea>
  <div class="chips">
    {#each summary?.results ?? [] as r (r.char)}
      {@const tier = tierOf(r, app.rateBy)}
      <button
        class="chip mono"
        class:focused={app.focusChar === r.char}
        style:background={tier.color}
        style:color={tier.ink}
        title={`${codePoints(r.char)} · ${tier.label}${r.best ? ` · effort ${r.cost.toFixed(1)}` : ''} — click to locate on the keyboard`}
        onclick={() => {
          app.focusChar = app.focusChar === r.char ? null : r.char;
          if (app.tab !== 'keyboard' && app.focusChar) app.tab = 'keyboard';
        }}>{r.char === ' ' ? '␠' : r.char}</button
      >
    {/each}
  </div>
  {#if summary && app.selected}
    <p class="small muted stat">
      On <strong>{app.selected.name}</strong>: {summary.typeable} of {summary.results.length} typeable
      {#each tiersFor(app.rateBy, app.selected.platform).filter((t) => counts[t.id]) as t}
        {' '}· {counts[t.id]} {t.label.toLowerCase() === 'not on layout' ? 'missing' : app.rateBy === 'effort' ? t.label.toLowerCase() : t.label}
      {/each}
      · click a character to see where it lives.
    </p>
  {/if}
</section>

<style>
  .head {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: baseline;
    gap: 0.5rem;
  }
  .presets {
    display: flex;
    flex-wrap: wrap;
    gap: 0.3rem;
  }
  textarea {
    width: 100%;
    font-family: ui-monospace, Menlo, Consolas, monospace;
    font-size: 1.1rem;
    resize: vertical;
    margin-top: 0.4rem;
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 0.3rem;
    margin-top: 0.5rem;
  }
  .chip {
    min-width: 2.1rem;
    height: 2.1rem;
    border: 2px solid transparent;
    font-size: 1.05rem;
    padding: 0 0.4rem;
  }
  .chip.focused {
    border-color: var(--focus);
    box-shadow: 0 0 0 2px var(--surface) inset;
  }
  .stat {
    margin: 0.5rem 0 0;
  }
</style>
