<!--
@component The Encoding item of a loaded Subtitle track: a button that tells the
encoding the file is read in, and the list of encodings that it opens in the
Subtitles menu (SUB-5, SUB-39).
-->
<script lang="ts">
  import { onDestroy } from "svelte";
  import {
    ENCODING_GROUPS,
    type Encoding,
  } from "../../core/subtitles/encodings.ts";
  import type { SubtitleTrack } from "../../core/subtitles/subtitle-track.ts";
  import type { TrackNumber } from "../../core/subtitles/track-number.ts";
  import type { Commands } from "../../core/commands.ts";
  import { t } from "../shared/messages.ts";
  import { encodingCommand } from "./bindings.ts";
  import Button from "./Button.svelte";
  import type { SubtitlesMenuState } from "./subtitles-menu.svelte.ts";

  let {
    number,
    track,
    menu,
    commands,
  }: {
    number: TrackNumber;
    track: SubtitleTrack;
    menu: SubtitlesMenuState;
    commands: Commands;
  } = $props();
  /** What holds the button and its list. */
  let root: HTMLElement;
  /** The button of the item, which gets the focus back from the list. */
  let button: HTMLElement;

  /** How far down the list each key of the open list moves the focus. */
  const MOVES: Readonly<Record<string, number>> = {
    ArrowUp: -1,
    ArrowDown: 1,
  };
  const id = $props.id();
  const open = $derived(menu.encodingOf === number);
  const encoding = $derived(track.encoding);
  const automatic = $derived($encoding.chosenBy !== "manual");
  /** "Auto" with what it chose, while the choice is automatic. */
  const autoChosen = $derived(
    t("subtitles.auto-chosen", { encoding: $encoding.encoding }),
  );

  /** Puts the focus on the checked item within `element`, scrolled into view. */
  function focusChecked(element: HTMLElement) {
    element.querySelector<HTMLElement>('[aria-checked="true"]')?.focus();
  }

  /**
   * Moves the focus `steps` items down, or up for a negative number, and stays
   * at the ends. From the button or the list itself it goes to the checked item.
   */
  function move(steps: number) {
    const items = [
      ...root.querySelectorAll<HTMLElement>('[role="menuitemradio"]'),
    ];
    const at = items.findIndex((each) => each === document.activeElement);
    if (at === -1) return focusChecked(root);
    items[Math.max(0, Math.min(at + steps, items.length - 1))]?.focus();
  }

  /**
   * Takes the keys that the open list has a use for (PLAY-27). The window must
   * not get them: there Up and Down change the volume. All others go on.
   */
  function onkeydown(event: KeyboardEvent) {
    const steps = MOVES[event.code];
    if (!open || (steps === undefined && event.code !== "Escape")) return;
    event.preventDefault();
    event.stopPropagation();
    if (steps === undefined) close();
    else move(steps);
  }

  /** Whether a button of the pointer is down. */
  let pressed = false;

  /**
   * Closes the list once the focus has left both it and its button. When only
   * the window loses the focus, the element stays the active one and the list
   * stays open. A press of the pointer leaves the list to its click: closing it
   * at once would move what is pressed away from under the pointer.
   */
  function onfocusout({ target, relatedTarget }: FocusEvent) {
    if (relatedTarget instanceof Node && root.contains(relatedTarget)) return;
    if (pressed || document.activeElement === target) return;
    menu.closeEncodingOf(number);
  }

  /** Closes the list for a click beside it, before the click does its own. */
  function onclickoutside({ target }: Event) {
    if (target instanceof Node && root.contains(target)) return;
    menu.closeEncodingOf(number);
  }

  // A list that a request for another one takes away has the focus with it: the
  // focus would drop to the page, which closes the menu. It must move before the
  // list goes.
  $effect.pre(() => {
    if (!open && root?.contains(document.activeElement)) button.focus();
  });

  // The list goes with its track, and does not come back with the next one.
  onDestroy(() => menu.closeEncodingOf(number));

  /** Opens the list, or closes it when it is open. */
  function toggle() {
    if (open) menu.closeEncodingOf(number);
    else menu.openEncodingOf(number);
  }

  /** Closes the list, with the focus where it came from. */
  function close() {
    button.focus();
    menu.closeEncodingOf(number);
  }

  /** Reads the track in the encoding of an item; the menu stays open. */
  function choose(value: Encoding | "auto") {
    commands.run(encodingCommand(number, value));
    close();
  }
</script>

<svelte:window
  onpointerdowncapture={() => (pressed = true)}
  onpointerupcapture={() => (pressed = false)}
  onpointercancelcapture={() => (pressed = false)}
  onclickcapture={onclickoutside}
/>

<!-- The current encoding is marked also while the checked item is "Auto". -->
{#snippet item(value: Encoding | "auto", text: string)}
  <button
    type="button"
    role="menuitemradio"
    tabindex="-1"
    aria-checked={value === (automatic ? "auto" : $encoding.encoding)}
    aria-current={value === $encoding.encoding ? "true" : undefined}
    onclick={() => choose(value)}
  >
    {text}
  </button>
{/snippet}

<!-- Only catches what happens on the button and the list inside it. -->
<div
  class="encoding"
  role="presentation"
  bind:this={root}
  {onkeydown}
  {onfocusout}
>
  <Button
    aria-haspopup="menu"
    aria-expanded={open}
    onclick={toggle}
    {@attach (element: HTMLElement) => {
      button = element;
    }}
  >
    {t("subtitles.encoding", {
      encoding: automatic ? autoChosen : $encoding.encoding,
    })}
  </Button>
  {#if open}
    <div
      role="menu"
      tabindex="-1"
      aria-label={t("subtitles.encoding-list")}
      {@attach focusChecked}
    >
      {@render item("auto", automatic ? autoChosen : t("subtitles.auto"))}
      {#each ENCODING_GROUPS as { script, encodings } (script)}
        <div role="group" aria-labelledby="{id}-{script}">
          <span id="{id}-{script}" class="script">
            {t(`encoding-group.${script}`)}
          </span>
          {#each encodings as name (name)}
            {@render item(name, name)}
          {/each}
        </div>
      {/each}
    </div>
  {/if}
</div>

<style>
  /* A row of its own among the items, so that the list has the whole width. */
  .encoding {
    display: grid;
    flex-basis: 100%;
    grid-template-columns: minmax(0, 1fr);
    justify-items: start;
    gap: 0.5rem;
  }

  /* In the flow of the menu, which keeps its width. */
  [role="menu"] {
    display: grid;
    justify-self: stretch;
    gap: 0.125rem;
    box-sizing: border-box;
    /* Scrolls inside: the rest of the menu stays within reach. */
    max-height: min(16rem, 40dvh);
    /* Room for the focus ring of an item, which the scrolling would cut off. */
    padding: 0.375rem;
    overflow-y: auto;
    border: 1px solid var(--line);
    border-radius: 0.5rem;
  }

  [role="group"] {
    display: grid;
    gap: 0.125rem;
  }

  .script {
    padding: 0.375rem 0.25rem 0;
    font-size: 0.875rem;
    font-weight: 600;
  }

  [role="menuitemradio"] {
    padding: 0.25rem 0.75rem;
    border: 0;
    border-radius: 0.25rem;
    background: var(--panel);
    color: var(--text);
    font: inherit;
    text-align: start;
    cursor: pointer;
  }

  [role="menuitemradio"]:hover {
    background: var(--line);
  }

  /* The encoding the file is read in, which Auto may have chosen. */
  [role="menuitemradio"][aria-current="true"] {
    box-shadow: inset 0.25rem 0 0 var(--accent);
    color: var(--accent);
    font-weight: 600;
  }

  /* The choice. */
  [role="menuitemradio"][aria-checked="true"] {
    background: var(--accent);
    color: var(--screen);
    font-weight: 600;
  }
</style>
