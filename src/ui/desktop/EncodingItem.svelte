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
  import { handFocusOn } from "./focus.ts";
  import { takeListKey } from "./radio-list.ts";
  import RadioItem from "./RadioItem.svelte";
  import RadioList from "./RadioList.svelte";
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

  const id = $props.id();
  const open = $derived(menu.encodingOf === number);
  const encoding = $derived(track.encoding);
  const automatic = $derived($encoding.chosenBy !== "manual");
  /** "Auto" with what it chose, while the choice is automatic. */
  const autoChosen = $derived(
    t("subtitles.auto-chosen", { encoding: $encoding.encoding }),
  );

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
    menu.closeEncodingOf(number);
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
      menu.closeEncodingOf(number);
    });
  }

  /** Closes the list for a click beside it, before the click does its own. */
  function onclickoutside({ target }: Event) {
    if (target instanceof Node && root.contains(target)) return;
    menu.closeEncodingOf(number);
  }

  // A list that a request for another one takes away has the focus with it.
  $effect.pre(() => {
    if (!open) handFocusOn(root, () => button.focus());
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
  onpointerdowncapture={(event) => (pressed = event.button === 0)}
  onpointerupcapture={onrelease}
  onpointercancelcapture={onrelease}
  onclickcapture={onclickoutside}
/>

<!-- The current encoding is marked also while the checked item is "Auto". -->
{#snippet item(value: Encoding | "auto", text: string)}
  <RadioItem
    checked={value === (automatic ? "auto" : $encoding.encoding)}
    aria-current={value === $encoding.encoding ? "true" : undefined}
    onclick={() => choose(value)}
  >
    {text}
  </RadioItem>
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
    <RadioList label={t("subtitles.encoding-list")}>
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
    </RadioList>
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
  .encoding > :global([role="menu"]) {
    justify-self: stretch;
    /* Scrolls inside: the rest of the menu stays within reach. */
    max-height: min(16rem, 40dvh);
    text-align: start;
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

  /* The encoding the file is read in, which Auto may have chosen. The look of
     the checked item wins. */
  .encoding :global([aria-current="true"]:not([aria-checked="true"])) {
    box-shadow: inset 0.25rem 0 0 var(--accent);
    color: var(--accent);
    font-weight: 600;
  }
</style>
