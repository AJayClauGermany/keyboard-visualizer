<script lang="ts">
  import { methodLabel, type Method } from '../engine/analyze';
  import type { Platform } from '../model/types';
  import { METHOD_HELP, methodColor, methodInk } from '../ui/methods';

  let { method, platform = 'windows' }: { method: Method; platform?: Platform } = $props();
</script>

<span
  class="pill"
  style:background={methodColor(method)}
  style:color={methodInk(method)}
  title={METHOD_HELP[method]}
>
  {#if method === 'unavailable'}✕ {/if}{methodLabel(method, platform)}
</span>
