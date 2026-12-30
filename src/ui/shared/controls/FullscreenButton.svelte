<!--
@component The button that enters or leaves fullscreen, and says which; nothing in
a browser without fullscreen (PLAY-5).
-->
<script lang="ts">
  import type { App } from "../../../core/app.ts";
  import type { Commands } from "../../../core/commands.ts";
  import { SHARED_BUTTONS } from "../control-commands.ts";
  import { t } from "../messages.ts";
  import Button from "./Button.svelte";
  import Icon from "./Icon.svelte";

  let {
    fullscreen,
    commands,
  }: { fullscreen: App["fullscreen"]; commands: Commands } = $props();
  const active = $derived(fullscreen.active);
</script>

{#if fullscreen.available}
  <Button
    label={$active ? t("panel.leave-fullscreen") : t("panel.enter-fullscreen")}
    onclick={() => commands.run(SHARED_BUTTONS.fullscreen)}
  >
    <Icon name={$active ? "leave-fullscreen" : "fullscreen"} />
  </Button>
{/if}
