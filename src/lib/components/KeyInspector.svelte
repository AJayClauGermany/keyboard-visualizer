<script lang="ts">
  import { app } from '../state.svelte';
  import { physicalName } from '../engine/analyze';
  import { FINGER_LABEL } from '../model/geometry';
  import { keyEffort, ROW_LABEL } from '../engine/effort';
  import { isDead, LEVELS, PLATFORM_LABEL, type KeyOutput, type LayoutData } from '../model/types';

  const code = $derived(app.focusKey);
  /** The key on the selected layout's board; absent if that board lacks it. */
  const geom = $derived(code ? app.selectedCompiled?.geometry.get(code) : undefined);
  let limit = $state(60);

  function show(l: LayoutData, o: KeyOutput | undefined): { text: string; dead: boolean } {
    if (o === null || o === undefined) return { text: '', dead: false };
    if (isDead(o)) {
      const t = l.deadTable ? app.catalog?.deadTables[l.deadTable]?.[o.d]?.label : undefined;
      return { text: t ?? '◌', dead: true };
    }
    return { text: o === ' ' ? '␠' : o, dead: false };
  }

  /** Group layouts that produce the same thing on this key, most common first. */
  const rows = $derived.by(() => {
    if (!code) return [];
    return app.filtered
      .filter((s) => s.compiled.geometry.has(code))
      .map((s) => ({ layout: s.layout, outs: LEVELS.map((lv) => show(s.layout, s.layout.keys[code]?.[lv])) }));
  });

  const baseCounts = $derived.by(() => {
    const m = new Map<string, number>();
    for (const r of rows) {
      const t = r.outs[0]!.text || '∅';
      m.set(t, (m.get(t) ?? 0) + 1);
    }
    return [...m].sort((a, b) => b[1] - a[1]).slice(0, 16);
  });
</script>

{#if code}
  <section class="inspector">
    <div class="head">
      <h3>Physical key “{physicalName(code)}” <span class="muted small mono">{code}</span> across {rows.length} layouts</h3>
      <button class="small" onclick={() => (app.focusKey = null)}>Close</button>
    </div>
    {#if geom?.reach && geom.finger}
      <p class="small muted">
        {ROW_LABEL[geom.reach.row]}, {FINGER_LABEL[geom.finger]}: effort {keyEffort(geom, app.weights).toFixed(1)} without modifiers (a home-row
        key is 1)
      </p>
    {/if}
    <p class="small muted">
      Unshifted output, most common first:
      {#each baseCounts as [t, n]}<span class="tag mono">{t}</span><span class="n">×{n}</span>{/each}
    </p>
    <div class="scroll">
      <table>
        <thead><tr><th>Layout</th><th>Base</th><th>Shift</th><th>AltGr / ⌥</th><th>AltGr / ⌥ + Shift</th></tr></thead>
        <tbody>
          {#each rows.slice(0, limit) as r (r.layout.id)}
            <tr class:sel={r.layout.id === app.selectedId} onclick={() => (app.selectedId = r.layout.id)}>
              <td>{r.layout.name} <span class="muted small">{PLATFORM_LABEL[r.layout.platform]}</span></td>
              {#each r.outs as o}<td class="mono out" class:dead={o.dead}>{o.text}</td>{/each}
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
    {#if rows.length > limit}<button class="small" onclick={() => (limit += 200)}>Show more</button>{/if}
  </section>
{/if}

<style>
  .inspector {
    margin-top: 1rem;
    border-top: 1px solid var(--border);
    padding-top: 0.8rem;
  }
  .head {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
  }
  .tag {
    display: inline-block;
    margin-left: 0.4rem;
    padding: 0 0.35rem;
    border: 1px solid var(--border);
    border-radius: 4px;
    color: var(--text);
  }
  .n {
    margin-left: 0.15rem;
  }
  .scroll {
    max-height: 22rem;
    overflow: auto;
  }
  tr {
    cursor: pointer;
  }
  tr:hover td,
  tr.sel td {
    background: var(--surface-2);
  }
  .out {
    font-size: 1.05rem;
  }
  .out.dead {
    text-decoration: underline dashed;
    color: var(--text-2);
  }
</style>
