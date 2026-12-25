<!--
@component The button that shows the speed of the video, and the Speed menu that
it opens (PLAY-4, PLAY-12, PLAY-25).
-->
<script lang="ts">
  import type { Commands } from "../../core/commands.ts";
  import { SPEEDS, type Speed } from "../../core/speed.ts";
  import { t } from "../shared/messages.ts";
  import { speedCommand } from "./bindings.ts";
  import ListButton from "./ListButton.svelte";
  import RadioItem from "./RadioItem.svelte";

  let { speed, commands }: { speed: Speed; commands: Commands } = $props();
  let open = $state(false);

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
<div class="speed">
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
</style>
