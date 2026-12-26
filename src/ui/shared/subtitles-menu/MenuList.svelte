<!--
@component An item of a Subtitle track that opens a list in the Subtitles menu:
a button, and the list of radio items that it opens. One such list is open in the
whole menu at a time, only while the focus is at it (PLAY-27).
-->
<script lang="ts">
  import { onDestroy, type Snippet } from "svelte";
  import type { TrackNumber } from "../../../core/subtitles/track-number.ts";
  import ListButton from "../controls/ListButton.svelte";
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

  const open = $derived(menu.isListOpen(number, item));

  /**
   * Whether a press of the primary button is under way: from its `pointerdown`
   * to its release. A tap sends its mouse events only after that release, and
   * the focus moves with its `mousedown`, so the press is on again from there to
   * its `mouseup`.
   */
  let pressed = false;

  /**
   * Closes the list once the focus has left both it and its button. When only
   * the window loses the focus, the element stays the active one and the list
   * stays open. A press of the primary button leaves the list to its click, or
   * to its release when none follows: closing it at once would move what is
   * pressed away from under the pointer. No other button makes a click.
   */
  function onfocusleave(target: EventTarget | null) {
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

  // The list goes with its track, and does not come back with the next one.
  onDestroy(() => menu.closeList(number, item));

  /** Opens or closes the list, as its button and its items ask. */
  function onopenchange(next: boolean) {
    if (next) menu.openList(number, item);
    else menu.closeList(number, item);
  }
</script>

<svelte:window
  onpointerdowncapture={(event) => (pressed = event.button === 0)}
  onpointerupcapture={onrelease}
  onpointercancelcapture={onrelease}
  onmousedowncapture={(event) => (pressed ||= event.button === 0)}
  onmouseupcapture={(event) => event.button === 0 && onrelease()}
  onclickcapture={onclickoutside}
/>

<div class="menu-list" bind:this={root}>
  <ListButton {open} {text} {label} {onopenchange} {onfocusleave} {children} />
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
  .menu-list :global([role="menu"]) {
    justify-self: stretch;
    /* Scrolls inside: the rest of the menu stays within reach. */
    max-height: min(16rem, 40dvh);
    text-align: start;
  }
</style>
