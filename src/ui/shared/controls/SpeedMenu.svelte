<!--
@component The button that shows the speed of the video, and the Speed menu that
it opens (PLAY-4, PLAY-12, PLAY-25).
-->
<script lang="ts">
  import type { Commands } from "../../../core/commands.ts";
  import { SPEEDS, type Speed } from "../../../core/speed.ts";
  import { speedCommand } from "../control-commands.ts";
  import { t } from "../messages.ts";
  import PanelMenu from "./PanelMenu.svelte";
  import RadioItem from "./RadioItem.svelte";

  let {
    speed,
    commands,
    abovePanel,
    coveredTop,
    open = $bindable(false),
  }: {
    speed: Speed;
    commands: Commands;
    /** As in PanelMenu. */
    abovePanel?: boolean;
    /** As in PanelMenu. */
    coveredTop?: number;
    /** As in PanelMenu. */
    open?: boolean;
  } = $props();

  /** A speed as the menu and its button write it. */
  const textOf = (value: Speed) => t("speed.value", { speed: String(value) });

  /** Runs the command of an item and closes the menu. */
  function choose(value: Speed, close: () => void) {
    commands.run(speedCommand(value));
    close();
  }
</script>

<div class="speed">
  <PanelMenu
    text={textOf(speed)}
    buttonLabel={t("panel.speed", { speed: textOf(speed) })}
    label={t("panel.speed-menu")}
    {abovePanel}
    {coveredTop}
    bind:open
  >
    {#snippet children(close)}
      {#each SPEEDS as value (value)}
        <RadioItem
          checked={value === speed}
          onclick={() => choose(value, close)}
        >
          {textOf(value)}
        </RadioItem>
      {/each}
    {/snippet}
  </PanelMenu>
</div>

<style>
  /* The panel lays out the menu itself. */
  .speed {
    display: contents;
    font-variant-numeric: tabular-nums;
  }

  /* The speeds keep one width, so the slider beside them does not move. */
  .speed :global([aria-haspopup="menu"]) {
    min-width: 4.5rem;
  }

  .speed :global([role="menu"]) {
    text-align: center;
  }
</style>
