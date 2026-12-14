<script lang="ts">
  import { levelKeys, physicalName, type Way } from '../engine/analyze';
  import type { CompiledLayout } from '../engine/analyze';
  import { isDead } from '../model/types';

  let { way, compiled }: { way: Way; compiled: CompiledLayout } = $props();

  /** The layout the strokes are typed on: this one, or the paired one after a switch. */
  const on = $derived(way.via ?? compiled);

  /** What is printed on the key cap on that layout (its unshifted output). */
  function capLabel(code: Parameters<typeof physicalName>[0]): string {
    const o = on.layout.keys[code]?.[0];
    if (!o) return physicalName(code);
    if (isDead(o)) return on.dead[o.d]?.label ?? '◌';
    if (o === ' ') return 'Space';
    const up = o.toUpperCase();
    return [...up].length === 1 ? up : o;
  }
</script>

<span class="way">
  {#if way.via}<span class="small">switch to <strong>{way.via.layout.name}</strong>, then</span>{/if}
  {#each way.strokes as s, i}
    {#if i > 0}<span class="then muted small">then</span>{/if}
    <span class="stroke" title={`Physical key: ${physicalName(s.code)} (${s.code})`}>
      {#each levelKeys(s.level, on.platform) as m}<kbd class="mod">{m}</kbd><span class="plus">+</span>{/each}<kbd
        >{capLabel(s.code)}</kbd
      >
      {#if s.dead}<span class="muted small">(dead {s.output})</span>{/if}
    </span>
  {/each}
</span>

<style>
  .way {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.3rem;
  }
  .stroke {
    display: inline-flex;
    align-items: center;
    gap: 0.15rem;
  }
  .plus {
    color: var(--text-2);
    font-size: 0.8rem;
  }
  .mod {
    background: var(--key-mod);
  }
</style>
