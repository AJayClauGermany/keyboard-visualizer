<script lang="ts">
  import { app } from '../state.svelte';
  import { tiersFor, type TierCounts } from '../ui/tiers';

  let {
    counts,
    total,
    height = 10,
    weighted = false,
  }: { counts: TierCounts; total: number; height?: number; weighted?: boolean } = $props();

  /** Counts are layouts, or estimated users when weighted. */
  const amount = (n: number) => (weighted ? `≈ ${n >= 1e6 ? `${(n / 1e6).toFixed(1)} M` : `${Math.round(n / 1e3)} k`} users` : String(n));

  const segs = $derived(
    tiersFor(app.rateBy)
      .map((t) => ({ t, n: counts[t.id] ?? 0 }))
      .filter((s) => s.n > 0)
      .map((s) => ({ ...s, pct: total > 0 ? (s.n / total) * 100 : 0 })),
  );
</script>

<div class="bar" style:height="{height}px" role="img" aria-label={segs.map((s) => `${s.t.label}: ${amount(s.n)}`).join(', ')}>
  {#each segs as s}
    <span
      class="seg"
      style:width="{s.pct}%"
      style:background={s.t.color}
      title={`${s.t.label}: ${amount(s.n)} (${s.pct < 1 && s.pct > 0 ? s.pct.toFixed(1) : s.pct.toFixed(0)}%)`}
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
