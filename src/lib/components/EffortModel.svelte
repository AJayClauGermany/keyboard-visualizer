<script lang="ts">
  import { app } from '../state.svelte';
  import { DEFAULT_WEIGHTS, EFFORT_PRESETS, MAX_WEIGHT, sameWeights, type EffortWeights } from '../engine/effort';

  type Key = keyof EffortWeights;
  const GROUPS: { title: string; sliders: { key: Key; label: string; help: string; factor?: boolean }[] }[] = [
    {
      title: 'Distance from the home row',
      sliders: [
        { key: 'number', label: 'Number row', help: 'Extra effort for reaching two rows up' },
        { key: 'top', label: 'Top row', help: 'Extra effort for the row above the home row (Q W E …)' },
        { key: 'bottom', label: 'Bottom row', help: 'Extra effort for the row below the home row (Z X C …)' },
        { key: 'stretch', label: 'Sideways stretch', help: 'Multiplies the cost of the centre columns and of keys beyond the pinky', factor: true },
        { key: 'finger', label: 'Weak fingers', help: 'Multiplies the surcharge for ring finger and pinky', factor: true },
      ],
    },
    {
      title: 'Modifiers and extra steps',
      sliders: [
        { key: 'shift', label: 'Shift', help: 'Extra effort for holding Shift' },
        { key: 'altgr', label: 'AltGr', help: 'Extra effort for holding AltGr (Windows, Linux)' },
        { key: 'option', label: 'Option', help: 'Extra effort for holding Option (macOS)' },
        { key: 'sequence', label: 'Dead-key sequence', help: 'Extra effort for a two-press sequence, on top of both presses' },
        { key: 'switch', label: 'Layout switch', help: 'Extra effort for switching to the paired layout and back' },
      ],
    },
  ];

  const active = $derived(EFFORT_PRESETS.find((p) => sameWeights(p.weights, app.weights)));

  function set(key: Key, value: number) {
    app.weights = { ...app.weights, [key]: value };
  }
</script>

<div class="rate small">
  <span class="muted" id="rate-label">Rate difficulty by</span>
  <div class="seg" role="group" aria-labelledby="rate-label">
    <button
      class:active={app.rateBy === 'effort'}
      aria-pressed={app.rateBy === 'effort'}
      title="Distance from the home row plus modifiers and extra steps"
      onclick={() => (app.rateBy = 'effort')}>Total effort</button
    >
    <button
      class:active={app.rateBy === 'method'}
      aria-pressed={app.rateBy === 'method'}
      title="Only which modifiers or steps are needed, wherever the key is"
      onclick={() => (app.rateBy = 'method')}>Modifiers needed</button
    >
  </div>
</div>

<details class="model">
  <summary class="small">Adjust effort <span class="muted">· {active?.name ?? 'Custom'}</span></summary>
  <div class="presets small">
    {#each EFFORT_PRESETS as p (p.id)}
      <button class:active={active === p} aria-pressed={active === p} title={p.help} onclick={() => (app.weights = { ...p.weights })}>{p.name}</button>
    {/each}
  </div>
  <div class="groups">
    {#each GROUPS as g (g.title)}
      <fieldset>
        <legend class="small">{g.title}</legend>
        {#each g.sliders as s (s.key)}
          <label class="small" title={s.help}>
            <span>{s.label}</span>
            <input
              type="range"
              min="0"
              max={MAX_WEIGHT}
              step="0.05"
              value={app.weights[s.key]}
              oninput={(e) => set(s.key, e.currentTarget.valueAsNumber)}
            />
            <output class:changed={app.weights[s.key] !== DEFAULT_WEIGHTS[s.key]}
              >{s.factor ? '×' : '+'}{+app.weights[s.key].toFixed(2)}</output
            >
          </label>
        {/each}
      </fieldset>
    {/each}
  </div>
  <p class="small muted">
    A press on a home-row key costs 1; everything here is added to that. The rows are physical, so the same weights apply to
    every layout and board. Your settings are part of the page's link.
  </p>
</details>

<style>
  .rate {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.3rem 0.6rem;
  }
  .seg {
    display: flex;
  }
  .seg button:first-child {
    border-radius: 6px 0 0 6px;
  }
  .seg button:last-child {
    border-radius: 0 6px 6px 0;
    margin-left: -1px;
  }
  .model {
    margin: 0.5rem 0 1rem;
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 0.4rem 0.7rem;
  }
  summary {
    cursor: pointer;
  }
  .presets {
    display: flex;
    flex-wrap: wrap;
    gap: 0.3rem;
    margin: 0.6rem 0;
  }
  .groups {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(17rem, 1fr));
    gap: 0.6rem 2rem;
  }
  fieldset {
    border: none;
    margin: 0;
    padding: 0;
    min-width: 0;
  }
  legend {
    padding: 0;
    font-weight: 600;
  }
  label {
    display: grid;
    grid-template-columns: 8.5rem 1fr 3rem;
    align-items: center;
    gap: 0.6rem;
  }
  input {
    width: 100%;
    padding: 0;
    accent-color: var(--accent);
  }
  output {
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  output.changed {
    font-weight: 700;
  }
  .model p {
    margin: 0.5rem 0 0.2rem;
  }
</style>
