<!--
@component The button that shows the speed of the video, and the Speed menu that
it opens (PLAY-4, PLAY-12, PLAY-25).
-->
<script lang="ts">
  import type { Commands } from "../../core/commands.ts";
  import { SPEEDS, type Speed } from "../../core/speed.ts";
  import { t } from "../shared/messages.ts";
  import { speedCommand } from "./bindings.ts";
  import Button from "./Button.svelte";
  import { takeListKey } from "./radio-list.ts";
  import RadioItem from "./RadioItem.svelte";
  import RadioList from "./RadioList.svelte";

  let { speed, commands }: { speed: Speed; commands: Commands } = $props();
  let open = $state(false);
  /** What holds the button and its menu. */
  let root: HTMLElement;
  /** The button, which gets the focus back from the menu. */
  let button: HTMLElement;

  /** A speed as the menu and its button write it. */
  const textOf = (value: Speed) => t("speed.value", { speed: String(value) });

  /** Closes the menu, with the focus where it came from. */
  function close() {
    button.focus();
    open = false;
  }

  /** Runs the command of an item and closes the menu. */
  function choose(value: Speed) {
    commands.run(speedCommand(value));
    close();
  }

  /** Hands the keys of the open menu to it (PLAY-25). */
  function onkeydown(event: KeyboardEvent) {
    if (open) takeListKey(event, root, close);
  }

  /**
   * Closes the menu once the focus has left both it and its button, as it does
   * with a click outside. A press on the button leaves the menu to its click:
   * closing here as well would make that click open it again.
   */
  function onfocusout({ relatedTarget }: FocusEvent) {
    if (relatedTarget instanceof Node && root.contains(relatedTarget)) return;
    open = false;
  }
</script>

<!-- Only catches what happens on the button and the menu inside it. -->
<div
  class="speed"
  role="presentation"
  bind:this={root}
  {onkeydown}
  {onfocusout}
>
  <Button
    label={t("panel.speed", { speed: textOf(speed) })}
    aria-haspopup="menu"
    aria-expanded={open}
    onclick={() => (open = !open)}
    {@attach (element: HTMLElement) => {
      button = element;
    }}
  >
    {textOf(speed)}
  </Button>
  {#if open}
    <RadioList label={t("panel.speed-menu")}>
      {#each SPEEDS as value (value)}
        <RadioItem checked={value === speed} onclick={() => choose(value)}>
          {textOf(value)}
        </RadioItem>
      {/each}
    </RadioList>
  {/if}
</div>

<style>
  .speed {
    position: relative;
    flex: none;
  }

  /* The speeds keep one width, so the slider beside them does not move. */
  .speed > :global(button) {
    min-width: 4.5rem;
    font-variant-numeric: tabular-nums;
  }

  /* Lies over the video, above its button, and takes no room in the panel. */
  .speed > :global([role="menu"]) {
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
