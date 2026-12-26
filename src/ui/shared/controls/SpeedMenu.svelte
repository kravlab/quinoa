<!--
@component The button that shows the speed of the video, and the Speed menu that
it opens (PLAY-4, PLAY-12, PLAY-25).
-->
<script lang="ts">
  import type { Commands } from "../../../core/commands.ts";
  import { SPEEDS, type Speed } from "../../../core/speed.ts";
  import { speedCommand } from "../control-commands.ts";
  import { heightAbovePanel } from "../menu-height.ts";
  import { t } from "../messages.ts";
  import ListButton from "./ListButton.svelte";
  import RadioItem from "./RadioItem.svelte";

  let {
    speed,
    commands,
    abovePanel = false,
    coveredTop = 0,
    open = $bindable(false),
  }: {
    speed: Speed;
    commands: Commands;
    /**
     * Whether the menu stands above the whole panel, which its nearest positioned
     * ancestor holds, and not right above its button: for a panel of several rows.
     */
    abovePanel?: boolean;
    /** The height of the stack of Notices, which a menu above the panel leaves free. */
    coveredTop?: number;
    /** Whether the menu is open. An owner that binds it can close the menu. */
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

<!-- The menu closes once the focus has left it and its button, as it does with a
     click outside. -->
<div
  class={["speed", { "above-panel": abovePanel }]}
  style:--height-above-panel={heightAbovePanel(coveredTop)}
>
  <ListButton
    {open}
    text={textOf(speed)}
    buttonLabel={t("panel.speed", { speed: textOf(speed) })}
    label={t("panel.speed-menu")}
    onopenchange={(next) => (open = next)}
    onfocusleave={() => (open = false)}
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
  </ListButton>
</div>

<style>
  .speed {
    position: relative;
    flex: none;
  }

  /* The speeds keep one width, so the slider beside them does not move. */
  .speed :global([aria-haspopup="menu"]) {
    min-width: 4.5rem;
    font-variant-numeric: tabular-nums;
  }

  /* Lies over the video, above its button, and takes no room in the panel. */
  .speed :global([role="menu"]) {
    position: absolute;
    bottom: calc(100% + 0.5rem);
    left: 50%;
    z-index: 1;
    min-width: 100%;
    /* A low window scrolls the list instead of cutting it off. */
    max-height: calc(100dvh - 5rem);
    background: var(--panel);
    font-variant-numeric: tabular-nums;
    text-align: center;
    transform: translateX(-50%);
  }

  /* Leaves the menu to be placed by the panel area. */
  .above-panel {
    position: static;
  }

  .above-panel :global([aria-haspopup="menu"]) {
    anchor-name: --speed-button;
  }

  .above-panel :global([role="menu"]) {
    /* Centred on its button, but shifted to stay between these edges. */
    position-anchor: --speed-button;
    right: 0.5rem;
    bottom: 100%;
    left: 0.5rem;
    justify-self: anchor-center;
    min-width: 4.5rem;
    max-height: var(--height-above-panel);
    transform: none;
  }
</style>
