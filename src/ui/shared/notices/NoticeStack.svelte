<!--
@component The Notices on the screen, the newest on top (ERR-5). `item` draws one
with the Notice of the UI, and gets what closes it. The element around the stack
belongs to the UI, which places it (ERR-8).
-->
<script lang="ts">
  import type { Snippet } from "svelte";

  import type { Notice, Notices } from "../../../core/notices.ts";

  let {
    notices,
    item,
  }: {
    notices: Pick<Notices, "visible" | "close">;
    item: Snippet<[notice: Notice, onclose: () => void]>;
  } = $props();
  const visible = $derived(notices.visible);
</script>

<div class="stack">
  <!-- The list is a new one each time, so the key keeps every Notice and its
       timer. -->
  {#each $visible as notice (notice.id)}
    {@render item(notice, () => notices.close(notice.id))}
  {/each}
</div>

<style>
  .stack {
    display: grid;
    gap: 0.5rem;
  }
</style>
