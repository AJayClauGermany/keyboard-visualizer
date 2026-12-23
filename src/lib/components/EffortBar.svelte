<script lang="ts">
  import { describeParts, sumByKind, type EffortPart, type PartKind } from '../engine/effort';

  let { parts, scale }: { parts: EffortPart[]; /** Effort that fills the whole bar. */ scale: number } = $props();

  const KINDS: PartKind[] = ['press', 'reach', 'modifier', 'step'];
  const sums = $derived(sumByKind(parts));
</script>

<div class="track" title={describeParts(parts)} role="img" aria-label={describeParts(parts)}>
  {#each KINDS.filter((k) => sums[k] > 0) as k (k)}
    <span style:width="{(100 * sums[k]) / scale}%" style:background="var(--e-{k})"></span>
  {/each}
</div>

<style>
  .track {
    display: flex;
    gap: 2px;
    width: 7rem;
    height: 8px;
  }
  span {
    min-width: 2px;
  }
  span:last-child {
    border-radius: 0 4px 4px 0;
  }
</style>
