<!--
@component An item of a Subtitle track that opens a list in the Subtitles menu:
a button, and the list of radio items that it opens. One such list is open in the
whole menu at a time, only while the focus is at it (PLAY-27).
-->
<script lang="ts">
  import { onDestroy, type Snippet } from "svelte";
  import type { TrackNumber } from "../../core/subtitles/track-number.ts";
  import Button from "./Button.svelte";
  import { handFocusOn } from "./focus.ts";
  import { takeListKey } from "./radio-list.ts";
  import RadioList from "./RadioList.svelte";
  import type {
    ListItem,
    SubtitlesMenuState,
  } from "./subtitles-menu.svelte.ts";

  let {
    number,
    item,
    menu,
    text,
    label,
    children,
  }: {
    number: TrackNumber;
    item: ListItem;
    menu: SubtitlesMenuState;
    /** What the button says. */
    text: string;
    /** The name of the list. */
    label: string;
    /** The RadioItems of the list; the one chosen calls `close`. */
    children: Snippet<[close: () => void]>;
  } = $props();
  /** What holds the button and its list. */
  let root: HTMLElement;
  /** The button of the item, which gets the focus back from the list. */
  let button: HTMLElement;

  const open = $derived(menu.isListOpen(number, item));

  /** Hands the keys of the open list to it (PLAY-27). */
  function onkeydown(event: KeyboardEvent) {
    if (open) takeListKey(event, root, close);
  }

  /** Whether the primary button of the pointer is down. */
  let pressed = false;

  /**
   * Closes the list once the focus has left both it and its button. When only
   * the window loses the focus, the element stays the active one and the list
   * stays open. A press of the primary button leaves the list to its click, or
   * to its release when none follows: closing it at once would move what is
   * pressed away from under the pointer. No other button makes a click.
   */
  function onfocusout({ target, relatedTarget }: FocusEvent) {
    if (relatedTarget instanceof Node && root.contains(relatedTarget)) return;
    if (pressed || document.activeElement === target) return;
    menu.closeList(number, item);
  }

  /**
   * Closes a list that a press took the focus from, when no click does: after a
   * drag, or once the browser has taken the pointer. A click comes in the same
   * task as the release, so the next task knows. A list that this click opened
   * has the focus by then and stays.
   */
  function onrelease() {
    pressed = false;
    setTimeout(() => {
      if (root?.contains(document.activeElement)) return;
      menu.closeList(number, item);
    });
  }

  /** Closes the list for a click beside it, before the click does its own. */
  function onclickoutside({ target }: Event) {
    if (target instanceof Node && root.contains(target)) return;
    menu.closeList(number, item);
  }

  // A list that a request for another one takes away has the focus with it.
  $effect.pre(() => {
    if (!open) handFocusOn(root, () => button.focus());
  });

  // The list goes with its track, and does not come back with the next one.
  onDestroy(() => menu.closeList(number, item));

  /** Opens the list, or closes it when it is open. */
  function toggle() {
    if (open) menu.closeList(number, item);
    else menu.openList(number, item);
  }

  /** Closes the list, with the focus where it came from. */
  function close() {
    button.focus();
    menu.closeList(number, item);
  }
</script>

<svelte:window
  onpointerdowncapture={(event) => (pressed = event.button === 0)}
  onpointerupcapture={onrelease}
  onpointercancelcapture={onrelease}
  onclickcapture={onclickoutside}
/>

<!-- Only catches what happens on the button and the list inside it. -->
<div
  class="menu-list"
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
    {text}
  </Button>
  {#if open}
    <RadioList {label}>
      {@render children(close)}
    </RadioList>
  {/if}
</div>

<style>
  /* A row of its own among the items, so that the list has the whole width. */
  .menu-list {
    display: grid;
    flex-basis: 100%;
    grid-template-columns: minmax(0, 1fr);
    justify-items: start;
    gap: 0.5rem;
  }

  /* In the flow of the menu, which keeps its width. */
  .menu-list > :global([role="menu"]) {
    justify-self: stretch;
    /* Scrolls inside: the rest of the menu stays within reach. */
    max-height: min(16rem, 40dvh);
    text-align: start;
  }
</style>
