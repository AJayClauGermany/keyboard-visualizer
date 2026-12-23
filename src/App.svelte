<script lang="ts">
  import { onMount } from 'svelte';
  import { app, type Tab } from './lib/state.svelte';
  import CharInput from './lib/components/CharInput.svelte';
  import LayoutPanel from './lib/components/LayoutPanel.svelte';
  import Keyboard from './lib/components/Keyboard.svelte';
  import KeyInspector from './lib/components/KeyInspector.svelte';
  import CharBreakdown from './lib/components/CharBreakdown.svelte';
  import Portability from './lib/components/Portability.svelte';
  import Matrix from './lib/components/Matrix.svelte';
  import DifficultyLegend from './lib/components/DifficultyLegend.svelte';
  import EffortModel from './lib/components/EffortModel.svelte';

  const TABS: { id: Tab; label: string }[] = [
    { id: 'keyboard', label: 'Keyboard' },
    { id: 'portability', label: 'Portability' },
    { id: 'matrix', label: 'Matrix' },
  ];

  let ready = $state(false);

  onMount(() => {
    app.fromHash(location.hash);
    ready = true;
    app.load();
    const onHash = () => app.fromHash(location.hash);
    addEventListener('hashchange', onHash);
    return () => removeEventListener('hashchange', onHash);
  });

  // Keep the URL in sync so any view can be shared as a link.
  $effect(() => {
    if (!ready) return;
    const h = app.toHash();
    if (h !== location.hash) history.replaceState(null, '', h);
  });
</script>

<header>
  <h1>Keyboard Visualizer</h1>
  <p class="muted">
    Where does a character live on someone else's keyboard, and how hard is it to type? Physical key → logical output, across
    Windows, macOS and Linux layouts.
  </p>
</header>

<main>
  <CharInput />

  {#if app.error}
    <p class="panel">Failed to load layout data: {app.error}</p>
  {:else if !app.catalog}
    <p class="panel muted">Loading layouts…</p>
  {:else}
    <div class="grid">
      <LayoutPanel />
      <section class="panel content">
        <nav class="tabs" aria-label="Views">
          {#each TABS as t}
            <button class:active={app.tab === t.id} onclick={() => (app.tab = t.id)}>{t.label}</button>
          {/each}
        </nav>
        <EffortModel />
        {#if app.tab === 'keyboard'}
          <Keyboard />
          <div class="legend-row"><DifficultyLegend /></div>
          <KeyInspector />
          <div class="breakdown"><CharBreakdown /></div>
        {:else if app.tab === 'portability'}
          <Portability />
        {:else}
          <Matrix />
        {/if}
      </section>
    </div>
  {/if}
</main>

<footer class="small muted">
  Layout data: Unicode CLDR (Windows, macOS) and xkeyboard-config via libxkbcommon (Linux). Effort scores are heuristics, not
  measurements.
</footer>

<style>
  header,
  main,
  footer {
    max-width: 1500px;
    margin: 0 auto;
    padding: 0 1.25rem;
  }
  header {
    padding-top: 1.25rem;
  }
  h1 {
    margin: 0;
    font-size: 1.5rem;
  }
  header p {
    margin: 0.2rem 0 1rem;
  }
  main {
    display: grid;
    gap: 1rem;
  }
  .grid {
    display: grid;
    grid-template-columns: minmax(260px, 330px) 1fr;
    gap: 1rem;
    align-items: start;
  }
  .grid > :global(aside) {
    position: sticky;
    top: 0.75rem;
    max-height: calc(100vh - 1.5rem);
  }
  .content {
    min-width: 0;
  }
  .tabs {
    display: flex;
    gap: 0.3rem;
    margin-bottom: 0.8rem;
  }
  .legend-row {
    margin-top: 0.4rem;
  }
  .breakdown {
    margin-top: 1.2rem;
    overflow-x: auto;
  }
  footer {
    padding-top: 1.5rem;
    padding-bottom: 2rem;
  }
  @media (max-width: 900px) {
    .grid {
      grid-template-columns: 1fr;
    }
    .grid > :global(aside) {
      position: static;
      max-height: 28rem;
    }
  }
</style>
