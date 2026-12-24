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

  let { speed, commands }: { speed: Speed; commands: Commands } = $props();
  let open = $state(false);
  /** What holds the button and its menu. */
  let root: HTMLElement;
  /** The button, which gets the focus back from the menu. */
  let button: HTMLElement;

  /** How far down the list each key of the open menu moves the focus. */
  const MOVES: Readonly<Record<string, number>> = {
    ArrowUp: -1,
    ArrowDown: 1,
  };

  /** A speed as the menu and its button write it. */
  const textOf = (value: Speed) => t("speed.value", { speed: String(value) });

  /** Puts the focus on the current speed within `element`. */
  function focusCurrent(element: HTMLElement) {
    element.querySelector<HTMLElement>('[aria-checked="true"]')?.focus();
  }

  /**
   * Moves the focus `steps` items down, or up for a negative number, and stays
   * at the ends. From the button or the menu itself it goes to the current item.
   */
  function move(steps: number) {
    const items = [
      ...root.querySelectorAll<HTMLElement>('[role="menuitemradio"]'),
    ];
    const at = items.findIndex((item) => item === document.activeElement);
    if (at === -1) return focusCurrent(root);
    items[Math.max(0, Math.min(at + steps, items.length - 1))]?.focus();
  }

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

  /**
   * Takes the keys that the open menu has a use for (PLAY-25). The window must
   * not get them: there Up and Down change the volume. All others go on to it.
   */
  function onkeydown(event: KeyboardEvent) {
    const steps = MOVES[event.code];
    if (!open || (steps === undefined && event.code !== "Escape")) return;
    event.preventDefault();
    event.stopPropagation();
    if (steps === undefined) close();
    else move(steps);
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
    <div
      role="menu"
      tabindex="-1"
      aria-label={t("panel.speed-menu")}
      {@attach focusCurrent}
    >
      {#each SPEEDS as value (value)}
        <button
          type="button"
          role="menuitemradio"
          tabindex="-1"
          aria-checked={value === speed}
          onclick={() => choose(value)}
        >
          {textOf(value)}
        </button>
      {/each}
    </div>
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
  [role="menu"] {
    position: absolute;
    bottom: calc(100% + 0.5rem);
    left: 50%;
    z-index: 1;
    display: grid;
    gap: 0.125rem;
    box-sizing: border-box;
    min-width: 100%;
    /* A low window scrolls the list instead of cutting it off. */
    max-height: calc(100dvh - 5rem);
    /* Room for the focus ring of an item, which the scrolling would cut off. */
    padding: 0.375rem;
    overflow-y: auto;
    border: 1px solid var(--line);
    border-radius: 0.5rem;
    background: var(--panel);
    transform: translateX(-50%);
  }

  [role="menuitemradio"] {
    padding: 0.25rem 0.75rem;
    border: 0;
    border-radius: 0.25rem;
    background: var(--panel);
    color: var(--text);
    font: inherit;
    font-variant-numeric: tabular-nums;
    cursor: pointer;
  }

  [role="menuitemradio"]:hover {
    background: var(--line);
  }

  /* The current speed, marked for sight. */
  [role="menuitemradio"][aria-checked="true"] {
    background: var(--accent);
    color: var(--screen);
    font-weight: 600;
  }
</style>
