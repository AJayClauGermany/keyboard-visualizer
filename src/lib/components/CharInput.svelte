<script lang="ts">
  import { app } from '../state.svelte';
  import { codePoints, METHOD_ORDER, methodLabel } from '../engine/analyze';
  import { methodColor, methodInk } from '../ui/methods';

  const PRESETS: { name: string; text: string }[] = [
    { name: 'ASCII symbols', text: '{}[]()<>|\\~`@#$%^&*_=+-/;:\'"' },
    { name: 'Operators', text: '!?=+-*/%^~&|<>' },
    { name: 'Math & arrows', text: '→←↑↓⇒≠≤≥±×÷∞≈∑λ' },
    { name: 'Accented Latin', text: 'éèêëàâçñöüßøåæœ' },
    { name: 'Currency', text: '$€£¥₹₽¢' },
    { name: 'Quotes & dashes', text: '“”‘’«»—–…' },
  ];

  const summary = $derived(app.selectedSummary);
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
      <button
        class="chip mono"
        class:focused={app.focusChar === r.char}
        style:background={methodColor(r.method)}
        style:color={methodInk(r.method)}
        title={`${codePoints(r.char)} — click to locate on the keyboard`}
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
      {#each METHOD_ORDER.filter((m) => summary.byMethod[m]) as m}
        · {summary.byMethod[m]} {m === 'unavailable' ? 'missing' : methodLabel(m, app.selected.platform)}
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
