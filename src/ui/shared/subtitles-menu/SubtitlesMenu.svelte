<!--
@component The button of the control panel that opens the Subtitles menu, and
the menu, a popup over the video (PLAY-13, PLAY-27).
-->
<script lang="ts">
  import { onDestroy } from "svelte";
  import type { Commands } from "../../../core/commands.ts";
  import type { PlaybackSession } from "../../../core/player.ts";
  import Button from "../controls/Button.svelte";
  import { handFocusOn } from "../focus.ts";
  import { heightAbovePanel } from "../menu-height.ts";
  import { t } from "../messages.ts";
  import type { SubtitlesMenuState } from "./subtitles-menu.svelte.ts";
  import TrackRow from "./TrackRow.svelte";

  let {
    menu,
    playbackSession,
    commands,
    coveredTop,
  }: {
    menu: SubtitlesMenuState;
    playbackSession: PlaybackSession;
    commands: Commands;
    /** The height of the stack of Notices; 0 without one. */
    coveredTop: number;
  } = $props();

  // The menu goes with the panel and does not come back with it (PLAY-27). Its
  // lost focus does not close it then: a browser whose window is not focused, as
  // behind the file dialog, sends no event.
  onDestroy(() => {
    menu.open = false;
  });

  /** What holds the button and its menu. */
  let root: HTMLElement;
  /** The button, which gets the focus back from the menu. */
  let button: HTMLElement;

  // A menu that its owner closes from outside may have the focus with it.
  $effect.pre(() => {
    if (!menu.open) handFocusOn(root, () => button.focus());
  });

  /**
   * Puts the focus on the first control within `element`, unless it is in there
   * already: a menu that opens with an Encoding list has it on an item of that.
   */
  function focusFirst(element: HTMLElement) {
    if (element.contains(document.activeElement)) return;
    element.querySelector("button")?.focus();
  }

  /**
   * Takes Esc while the menu is open (PLAY-27), which the window must not get:
   * there it leaves fullscreen. A held Esc does not close the menu: its press may
   * have closed a field or a list in here, and its repeats come from what has the
   * focus then. All other keys go on to the window.
   */
  function onkeydown(event: KeyboardEvent) {
    if (!menu.open || event.code !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    if (event.repeat) return;
    button.focus();
    menu.open = false;
  }

  /**
   * Closes the menu once the focus has left both it and its button, as it does
   * with a click outside. A press on the button leaves the menu to its click:
   * closing here as well would make that click open it again. When only the
   * window loses the focus, as it does to the file dialog, the element stays
   * the active one and the menu stays open.
   */
  function onfocusout({ target, relatedTarget }: FocusEvent) {
    if (relatedTarget instanceof Node && root.contains(relatedTarget)) return;
    if (document.activeElement === target) return;
    menu.open = false;
  }

  /** Whether an event is on the menu beside an open field for typing a value. */
  const besideField = ({ target }: Event) =>
    menu.openField !== null && !menu.openField.contains(target as Node);

  /**
   * Keeps the focus in an open field while something else in the menu is pressed:
   * the field would close at once and what is pressed move away from under the
   * pointer, so that no click came.
   */
  function onmousedowncapture(event: MouseEvent) {
    if (besideField(event)) event.preventDefault();
  }

  /**
   * Gives the focus to what was clicked instead of the press. The open field, if
   * any, thereby applies its text before the click does its own.
   */
  function onclickcapture(event: MouseEvent) {
    if (!besideField(event)) return;
    (event.target as Element)
      .closest<HTMLElement>("button, [tabindex]")
      ?.focus({ preventScroll: true });
  }
</script>

<!-- Only catches what happens on the button and the menu inside it. -->
<div
  class="subtitles-menu"
  role="presentation"
  bind:this={root}
  {onkeydown}
  {onfocusout}
>
  <Button
    aria-haspopup="dialog"
    aria-expanded={menu.open}
    onclick={() => (menu.open = !menu.open)}
    {@attach (element: HTMLElement) => {
      button = element;
    }}
  >
    {t("panel.subtitles")}
  </Button>
  {#if menu.open}
    <!-- It takes the focus itself on a click beside its controls, which would
         otherwise close it. -->
    <div
      role="dialog"
      tabindex="-1"
      aria-label={t("panel.subtitles")}
      style:max-height={heightAbovePanel(coveredTop)}
      {onmousedowncapture}
      {onclickcapture}
      {@attach focusFirst}
    >
      <TrackRow number={1} {playbackSession} {menu} {commands} />
      <TrackRow number={2} {playbackSession} {menu} {commands} />
    </div>
  {/if}
</div>

<style>
  /* Not positioned: the menu is placed by the panel area around it. */
  .subtitles-menu {
    flex: none;
  }

  /* Lies over the video, above the right end of the panel. */
  [role="dialog"] {
    position: absolute;
    right: 0.5rem;
    bottom: 100%;
    z-index: 1;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 1rem;
    box-sizing: border-box;
    width: min(22rem, 100% - 1rem);
    padding: 0.75rem;
    overflow-y: auto;
    border: 1px solid var(--line);
    border-radius: 0.5rem;
    background: var(--panel);
    /* What the panel sets is for its own buttons, not for those in here. */
    --text-button-padding: initial;
  }
</style>
