<!--
@component The Notices on the screen, the newest on top (ERR-5), each drawn with the
Notice component of the UI. The element around the stack belongs to the UI, which
places it (ERR-8).
-->
<script lang="ts">
  import type { Component } from "svelte";

  import type { Commands } from "../../../core/commands.ts";
  import type {
    Notice as VisibleNotice,
    Notices,
  } from "../../../core/notices.ts";

  let {
    notices,
    commands,
    Notice,
  }: {
    notices: Pick<Notices, "visible" | "close">;
    commands: Commands;
    /** Draws one Notice, as the input of the UI needs it. */
    Notice: Component<{
      notice: VisibleNotice;
      commands: Commands;
      onclose: () => void;
    }>;
  } = $props();
  const visible = $derived(notices.visible);
</script>

<div class="stack">
  <!-- The list is a new one each time, so the key keeps every Notice and its
       timer. -->
  {#each $visible as notice (notice.id)}
    <Notice {notice} {commands} onclose={() => notices.close(notice.id)} />
  {/each}
</div>

<style>
  .stack {
    display: grid;
    gap: 0.5rem;
  }
</style>
