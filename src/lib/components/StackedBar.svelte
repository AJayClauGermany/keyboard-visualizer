<script lang="ts">
  import { METHOD_ORDER, methodLabel, type Method } from '../engine/analyze';
  import { methodColor } from '../ui/methods';

  let {
    counts,
    total,
    height = 10,
    weighted = false,
  }: { counts: Record<Method, number>; total: number; height?: number; weighted?: boolean } = $props();

  /** Counts are layouts, or estimated users when weighted. */
  const amount = (n: number) => (weighted ? `≈ ${n >= 1e6 ? `${(n / 1e6).toFixed(1)} M` : `${Math.round(n / 1e3)} k`} users` : String(n));

  const segs = $derived(
    METHOD_ORDER.filter((m) => counts[m] > 0).map((m) => ({ m, n: counts[m], pct: total > 0 ? (counts[m] / total) * 100 : 0 })),
  );
</script>

<div class="bar" style:height="{height}px" role="img" aria-label={segs.map((s) => `${methodLabel(s.m, 'windows')}: ${amount(s.n)}`).join(', ')}>
  {#each segs as s}
    <span
      class="seg"
      style:width="{s.pct}%"
      style:background={methodColor(s.m)}
      title={`${s.m === 'alt' ? 'AltGr / Option' : s.m === 'alt-shift' ? 'AltGr/Option + Shift' : methodLabel(s.m, 'windows')}: ${amount(s.n)} (${s.pct < 1 && s.pct > 0 ? s.pct.toFixed(1) : s.pct.toFixed(0)}%)`}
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
