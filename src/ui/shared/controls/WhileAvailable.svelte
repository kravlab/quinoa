<!--
@component Shows its children only while the command `id` can do anything now,
for a control that only runs that command (BUILD-19).
-->
<script lang="ts">
  import type { Snippet } from "svelte";

  import type { CommandId, Commands } from "../../../core/commands.ts";

  let {
    commands,
    id,
    children,
  }: { commands: Commands; id: CommandId; children: Snippet } = $props();
  const available = $derived(commands.available(id));
</script>

{#if $available}
  {@render children()}
{/if}
