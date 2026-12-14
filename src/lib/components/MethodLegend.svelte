<script lang="ts">
  import { app } from '../state.svelte';
  import { METHOD_ORDER, methodLabel } from '../engine/analyze';
  import { METHOD_HELP, methodColor } from '../ui/methods';
</script>

<ul class="legend small" aria-label="Difficulty legend">
  {#each METHOD_ORDER.filter((m) => m !== 'decomposed' && (m !== 'switch' || app.usePairs)) as m}
    <li title={METHOD_HELP[m]}>
      <span class="sw" style:background={methodColor(m)}>{m === 'unavailable' ? '✕' : ''}</span>
      {m === 'alt' ? 'AltGr / Option' : m === 'alt-shift' ? 'AltGr/Option + Shift' : methodLabel(m, 'windows')}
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
