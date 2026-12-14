<script lang="ts">
  import { METHOD_ORDER, methodLabel, type Method } from '../engine/analyze';
  import { methodColor } from '../ui/methods';

  let {
    counts,
    total,
    height = 10,
  }: { counts: Record<Method, number>; total: number; height?: number } = $props();

  const segs = $derived(
    METHOD_ORDER.filter((m) => counts[m] > 0).map((m) => ({ m, n: counts[m], pct: (counts[m] / Math.max(total, 1)) * 100 })),
  );
</script>

<div class="bar" style:height="{height}px" role="img" aria-label={segs.map((s) => `${methodLabel(s.m, 'windows')}: ${s.n}`).join(', ')}>
  {#each segs as s}
    <span
      class="seg"
      style:width="{s.pct}%"
      style:background={methodColor(s.m)}
      title={`${s.m === 'alt' ? 'AltGr / Option' : s.m === 'alt-shift' ? 'AltGr/Option + Shift' : methodLabel(s.m, 'windows')}: ${s.n} (${s.pct.toFixed(0)}%)`}
    ></span>
  {/each}
</div>

<style>
  .bar {
    display: flex;
    gap: 2px;
    width: 100%;
    border-radius: 4px;
    overflow: hidden;
    background: var(--surface-2);
  }
  .seg {
    min-width: 2px;
  }
</style>
