<!--
@component The Translation pop-up of the mobile UI: a bottom sheet, no taller than
half the screen (POP-18). It stands in the grid of the screen.
-->
<script lang="ts">
  import type { Commands } from "../../core/commands.ts";
  import type { DictionariesView } from "../../core/dictionaries/dictionaries.ts";
  import type { PopUp } from "../../core/translation/pop-up.ts";
  import TranslationPanel from "../shared/translation/TranslationPanel.svelte";
  import { BUTTONS } from "./bindings.ts";
  import { swipeDownAway } from "./swipe.ts";
  import { closeOnSystemBack } from "./system-back.ts";

  let {
    popUp,
    dictionaries,
    commands,
    size = $bindable(),
  }: {
    popUp: PopUp;
    dictionaries: DictionariesView;
    commands: Commands;
    /** The size of the sheet, once it is measured. */
    size?: ResizeObserverSize[] | undefined;
  } = $props();

  /** Closes the pop-up, whichever Word it is open for by then. */
  const close = () => commands.run(BUTTONS.closePopUp);

  // Once for the sheet, not for each Word that is put into it (UI-12).
  $effect(() => closeOnSystemBack(close));

  /**
   * The swipe of the sheet for the Word it shows. Another Word gets a new one,
   * which takes back the leaving of the sheet with the Word before (POP-8).
   */
  const swipe = $derived.by(() => {
    // Read, so that it follows: every click on a Word makes a new pop-up.
    void popUp;
    return swipeDownAway(close);
  });
</script>

<div class="sheet" bind:borderBoxSize={size} {@attach swipe}>
  <TranslationPanel {popUp} {dictionaries} {commands} layout="sheet" />
</div>

<style>
  .sheet {
    position: relative;
    /* Over the menus of the control panel too (POP-25). */
    z-index: 2;
    grid-area: 1 / 1 / -1 / -1;
    align-self: end;
    display: flex;
    flex-direction: column;
    /* Of the screen, which the grid fills (POP-18). */
    max-height: 50%;
  }
</style>
