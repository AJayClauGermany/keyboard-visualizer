<script lang="ts">
  import { methodLabel, type Method } from '../engine/analyze';
  import type { Platform } from '../model/types';
  import { METHOD_HELP, methodColor, methodInk } from '../ui/methods';

  let { method, platform = 'windows', plain = false }: { method: Method; platform?: Platform; /** No tier colour, for when colours stand for effort. */ plain?: boolean } = $props();
  const colored = $derived(!plain || method === 'unavailable');
</script>

<span
  class="pill"
  style:background={colored ? methodColor(method) : 'var(--key-mod)'}
  style:color={colored ? methodInk(method) : 'var(--text)'}
  title={METHOD_HELP[method]}
>
  {#if method === 'unavailable'}✕ {/if}{methodLabel(method, platform)}
</span>
