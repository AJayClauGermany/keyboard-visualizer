<script lang="ts">
  import { app } from '../state.svelte';
  import { GRADE_LIMIT } from '../engine/effort';
  import { tiersFor } from '../ui/tiers';

  const tiers = $derived(tiersFor(app.rateBy).filter((t) => t.id !== 'decomposed' && (t.id !== 'switch' || app.usePairs)));
  const LIMITS: Record<string, string> = {
    easy: `< ${GRADE_LIMIT.easy}`,
    moderate: `< ${GRADE_LIMIT.moderate}`,
    hard: `< ${GRADE_LIMIT.hard}`,
    'very-hard': `≥ ${GRADE_LIMIT.hard}`,
  };
</script>

<ul class="legend small" aria-label="Difficulty legend">
  <li class="muted">{app.rateBy === 'effort' ? 'Total effort:' : 'Needs:'}</li>
  {#each tiers as t (t.id)}
    <li title={t.help}>
      <span class="sw" style:background={t.color}>{t.id === 'unavailable' || t.id === 'impossible' ? '✕' : ''}</span>
      {t.label}{#if LIMITS[t.id]}<span class="muted">{LIMITS[t.id]}</span>{/if}
    </li>
  {/each}
  <li class="muted">easier → harder</li>
</ul>

<style>
  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem 1rem;
    list-style: none;
    margin: 0;
    padding: 0;
  }
  li {
    display: flex;
    align-items: center;
    gap: 0.35rem;
  }
  .sw {
    width: 0.95rem;
    height: 0.95rem;
    border-radius: 3px;
    display: inline-grid;
    place-items: center;
    font-size: 0.65rem;
    color: #fff;
  }
</style>
