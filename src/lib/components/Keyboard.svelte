<script lang="ts">
  import { app } from '../state.svelte';
  import { FINGER_LABEL, getGeometry, ROWS, type KeyGeom } from '../model/geometry';
  import { isDead, LEVELS, PHYSICAL_FORM_LABEL, PLATFORM_LABEL, type KeyCode, type Level } from '../model/types';
  import { physicalName, pressesByRow } from '../engine/analyze';
  import { describeParts, keyEffort, keyParts, mergeParts, modifierCosts, ROW_LABEL, sumByKind } from '../engine/effort';
  import { tierOf, type Tier } from '../ui/tiers';

  const U = 58; // px per key unit
  const PAD = 3;

  const compiled = $derived(app.selectedCompiled);
  const layout = $derived(app.selected);
  const geometry = $derived(compiled && layout ? getGeometry(compiled.form, layout.platform) : null);

  /** (code, level) → tier of the character it types, for every character's best way. */
  const usage = $derived.by(() => {
    const m = new Map<string, Tier>();
    const summary = app.selectedSummary;
    if (!summary) return m;
    const results = app.focusChar ? summary.results.filter((r) => r.char === app.focusChar) : summary.results;
    for (const r of results) {
      // Strokes typed after switching layouts belong to the other layout's legends.
      if (r.best?.via) continue;
      for (const s of r.best?.strokes ?? []) {
        const k = `${s.code}:${s.level}`;
        if (!m.has(k)) m.set(k, tierOf(r, app.rateBy));
      }
    }
    return m;
  });

  /** Steps of the focused character: code → step numbers, plus which modifiers are needed. */
  const focus = $derived.by(() => {
    const steps = new Map<KeyCode, number[]>();
    const mods = { shift: false, alt: false };
    const r = app.focusChar ? app.selectedSummary?.results.find((x) => x.char === app.focusChar) : null;
    if (!r?.best?.via) r?.best?.strokes.forEach((s, i) => {
      steps.set(s.code, [...(steps.get(s.code) ?? []), i + 1]);
      if (s.level === 1 || s.level === 3) mods.shift = true;
      if (s.level === 2 || s.level === 3) mods.alt = true;
    });
    return { steps, mods, result: r };
  });

  /** Extra effort at which the key shading is darkest. */
  const SHADE_MAX = 2.5;
  const SHADE_STRONGEST = 55; // % of the shading colour
  const modCosts = $derived(layout ? modifierCosts(layout.platform, app.weights) : null);

  /** Extra effort of a key compared to a home-row key; for Shift / AltGr / Option, of holding it. */
  function extraEffort(k: KeyGeom): number {
    if (k.reach) return Math.max(0, keyEffort(k, app.weights) - 1);
    return k.role && modCosts ? modCosts[k.role === 'shift' ? 1 : 2] : 0;
  }

  function shade(k: KeyGeom): string | null {
    if (!app.shadeKeys) return null;
    return `${((Math.min(extraEffort(k), SHADE_MAX) / SHADE_MAX) * SHADE_STRONGEST).toFixed(1)}%`;
  }

  /** Where the presses for all characters land, and what the average effort is made of. */
  const totals = $derived.by(() => {
    const s = app.selectedSummary;
    if (!compiled || !s?.typeable) return null;
    const presses = pressesByRow(compiled, s.results);
    const kinds = sumByKind(s.results.flatMap((r) => (r.best ? compiled.explain(r.best) : [])));
    const n = s.typeable;
    return {
      rows: ROWS.filter((r) => presses[r]).map((r) => `${ROW_LABEL[r]} ${presses[r]}`),
      mean: s.meanCost,
      key: (kinds.press + kinds.reach) / n,
      modifier: kinds.modifier / n,
      step: kinds.step / n,
    };
  });

  // Legend positions within a key: [x, y] as fractions, and text anchor.
  const POS: Record<Level, { x: number; y: number; anchor: 'start' | 'end' }> = {
    0: { x: 0.12, y: 0.8, anchor: 'start' },
    1: { x: 0.12, y: 0.36, anchor: 'start' },
    2: { x: 0.88, y: 0.8, anchor: 'end' },
    3: { x: 0.88, y: 0.36, anchor: 'end' },
  };

  function legend(code: KeyCode, level: Level): { text: string; dead: boolean } | null {
    const o = layout?.keys[code]?.[level];
    if (o === null || o === undefined) return null;
    if (isDead(o)) return { text: compiled?.dead[o.d]?.label ?? '◌', dead: true };
    if (o === ' ') return code === 'Space' ? null : { text: '␠', dead: false };
    // Draw combining marks on a dotted circle so they are visible.
    const text = /^\p{M}/u.test(o) ? '◌' + o : o;
    return { text, dead: false };
  }

  function keyTitle(k: KeyGeom): string {
    if (!k.code) return k.label ?? '';
    const parts = [`${physicalName(k.code)} key (${k.code})`];
    if (k.finger) parts.push(`${FINGER_LABEL[k.finger]}, effort ${keyEffort(k, app.weights).toFixed(2)} = ${describeParts(mergeParts(keyParts(k, app.weights)))}`);
    const names = ['base', 'Shift', layout?.platform === 'macos' ? 'Option' : 'AltGr', `${layout?.platform === 'macos' ? 'Option' : 'AltGr'}+Shift`];
    for (const l of LEVELS) {
      const lg = legend(k.code, l);
      if (lg) parts.push(`${names[l]}: ${lg.text}${lg.dead ? ' (dead key)' : ''}`);
    }
    return parts.join('\n');
  }

  function modActive(k: KeyGeom): boolean {
    return !!k.role && focus.mods[k.role];
  }

  function onKeydown(e: KeyboardEvent) {
    const t = e.target as HTMLElement | null;
    if (t && (t.closest('input, textarea, select') || t.isContentEditable)) return;
    if (e.metaKey || e.ctrlKey) return;
    const k = geometry?.keys.find((g) => g.code === e.code);
    if (k?.code) {
      app.focusKey = k.code;
      e.preventDefault();
    }
  }
</script>

<svelte:window onkeydown={onKeydown} />

{#if layout && compiled && geometry}
  <div class="kb-head">
    <div>
      <h2>{layout.name}</h2>
      <p class="small muted">
        {PLATFORM_LABEL[layout.platform]} · {layout.locale} · {PHYSICAL_FORM_LABEL[compiled.form]} board
        {#if app.form === 'auto' && compiled.form === layout.form}(layout default){/if}
      </p>
    </div>
    <p class="small muted hint">
      Legends: <span class="mono">Shift</span> top-left, base bottom-left,
      <span class="mono">{layout.platform === 'macos' ? '⌥' : 'AltGr'}</span> bottom-right, both top-right. Dashed = dead key.
      Click a key or press one on your own keyboard to compare it across layouts.
    </p>
  </div>

  <svg
    viewBox="0 0 {geometry.width * U} {geometry.height * U}"
    class="kb"
    role="img"
    aria-label="Keyboard layout {layout.name}"
  >
    {#each geometry.keys as k, i (i)}
      {@const x = k.x * U + PAD}
      {@const y = k.y * U + PAD}
      {@const w = k.w * U - PAD * 2}
      {@const h = k.h * U - PAD * 2}
      {@const steps = k.code ? focus.steps.get(k.code) : undefined}
      {@const selected = k.code && app.focusKey === k.code}
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <g
        class="key"
        class:text={!!k.code}
        class:mod={!k.code}
        class:active={modActive(k)}
        class:step={!!steps}
        class:selected
        style:--shade={shade(k)}
        role={k.code ? 'button' : undefined}
        tabindex={k.code ? -1 : undefined}
        onclick={() => k.code && (app.focusKey = app.focusKey === k.code ? null : k.code)}
        onkeydown={() => {}}
      >
        <title>{keyTitle(k)}</title>
        {#if k.path}
          <path d={k.path} transform="scale({U})" vector-effect="non-scaling-stroke" class="cap" />
        {:else}
          <rect {x} {y} width={w} height={h} rx="6" class="cap" />
        {/if}
        {#if k.code}
          {#each LEVELS as l}
            {@const lg = legend(k.code, l)}
            {#if lg}
              {@const p = POS[l]}
              {@const tier = usage.get(`${k.code}:${l}`)}
              {@const tx = x + w * p.x}
              {@const ty = y + h * p.y}
              {#if tier}
                <rect
                  x={p.anchor === 'start' ? tx - 4 : tx - 24}
                  y={ty - 15}
                  width="28"
                  height="20"
                  rx="4"
                  fill={tier.color}
                />
              {/if}
              {#if lg.dead}
                <rect
                  x={p.anchor === 'start' ? tx - 3 : tx - 21}
                  y={ty - 14}
                  width="24"
                  height="18"
                  rx="3"
                  class="deadbox"
                />
              {/if}
              <text
                x={lg.dead && p.anchor === 'start' ? tx + 2 : lg.dead ? tx - 2 : tx}
                y={lg.dead ? ty + 5 : ty}
                text-anchor={p.anchor}
                class="lg l{l}"
                class:dead={lg.dead}
                style:fill={tier ? tier.ink : null}>{lg.text}</text
              >
            {/if}
          {/each}
          {#if steps}
            <circle cx={x + w - 2} cy={y + 2} r="9" class="badge" />
            <text x={x + w - 2} y={y + 6} text-anchor="middle" class="badge-t">{steps.join(',')}</text>
          {/if}
        {:else}
          <text x={x + w / 2} y={y + h / 2 + 4} text-anchor="middle" class="modlabel">{k.label}</text>
        {/if}
      </g>
    {/each}
  </svg>

  {#if focus.result}
    <p class="small focusline">
      {#if focus.result.best?.via}
        <strong class="mono">{focus.result.char}</strong> is not on this layout: switch to
        <strong>{focus.result.best.via.layout.name}</strong> to type it (see the table below).
      {:else if focus.result.best}
        <strong class="mono">{focus.result.char}</strong>: numbered keys show the order of presses; highlighted modifiers must be held.
      {:else}
        <strong class="mono">{focus.result.char}</strong> is not on this layout.
      {/if}
      {#if focus.result.best}
        <br />Effort <strong>{focus.result.cost.toFixed(1)}</strong> = {describeParts(compiled.explain(focus.result.best))}
      {/if}
    </p>
  {/if}

  <div class="kb-foot small muted">
    <label><input type="checkbox" bind:checked={app.shadeKeys} /> Shade keys by extra effort over a home-row key</label>
    {#if app.shadeKeys}
      <span class="scale">0 <i style:--strongest="{SHADE_STRONGEST}%"></i> +{SHADE_MAX} or more</span>
    {/if}
  </div>
  {#if totals}
    <p class="small totals">
      <span class="muted">Key presses for these characters:</span>
      {totals.rows.join(' · ')}
      <br />
      <span class="muted">Average effort:</span>
      <strong>{totals.mean.toFixed(1)}</strong> = {totals.key.toFixed(1)} reaching keys + {totals.modifier.toFixed(1)} modifiers{#if totals.step >= 0.05}{' '}+ {totals.step.toFixed(1)}
        extra steps{/if}
    </p>
  {/if}
{/if}

<style>
  .kb-head {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 0.5rem 1.5rem;
  }
  .kb-head h2 {
    margin: 0;
  }
  .kb-head p {
    margin: 0.1rem 0 0;
  }
  .hint {
    max-width: 30rem;
  }
  .kb {
    width: 100%;
    height: auto;
    margin-top: 0.6rem;
    user-select: none;
  }
  .cap {
    fill: color-mix(in srgb, var(--e-reach) var(--shade, 0%), var(--key));
    stroke: var(--key-stroke);
    stroke-width: 1;
  }
  .mod .cap {
    fill: color-mix(in srgb, var(--e-reach) var(--shade, 0%), var(--key-mod));
  }
  .key.text {
    cursor: pointer;
  }
  .key.text:hover .cap {
    stroke: var(--accent);
  }
  .key.active .cap {
    fill: var(--m-alt);
    stroke: var(--m-alt);
  }
  .key.active .modlabel {
    fill: var(--m-alt-ink);
    font-weight: 700;
  }
  .key.step .cap {
    stroke: var(--focus);
    stroke-width: 2.5;
  }
  .key.selected .cap {
    stroke: var(--accent);
    stroke-width: 3;
  }
  .lg {
    font-size: 15px;
    fill: var(--text);
  }
  .lg.l0 {
    font-size: 17px;
  }
  .lg.l2,
  .lg.l3 {
    fill: var(--text-2);
  }
  .lg.dead {
    font-size: 22px;
  }
  .deadbox {
    fill: none;
    stroke: var(--text-2);
    stroke-dasharray: 3 2;
  }
  .modlabel {
    font-size: 12px;
    fill: var(--text-2);
  }
  .badge {
    fill: var(--focus);
  }
  .badge-t {
    fill: #fff;
    font-size: 11px;
    font-weight: 700;
  }
  .kb-foot {
    display: flex;
    flex-wrap: wrap;
    gap: 0.2rem 1rem;
    margin-top: 0.4rem;
  }
  .scale {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
  }
  .scale i {
    width: 6rem;
    height: 0.7rem;
    border: 1px solid var(--key-stroke);
    border-radius: 3px;
    background: linear-gradient(to right, var(--key), color-mix(in srgb, var(--e-reach) var(--strongest), var(--key)));
  }
  .totals {
    margin: 0.3rem 0 0;
  }
  .focusline {
    margin: 0.3rem 0 0;
  }
</style>
